package com.askway.app.trip

import android.os.Bundle
import android.os.SystemClock
import android.content.Intent
import android.content.ActivityNotFoundException
import android.net.Uri
import android.util.Log
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import android.widget.TextView
import android.widget.ScrollView
import android.provider.Settings
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import com.askway.app.R
import com.askway.app.AskWayApp
import com.askway.app.data.AppPrefs
import com.askway.app.data.SessionContext
import com.askway.app.data.ApiClient
import com.askway.app.data.ApiResult
import com.askway.app.data.dto.RoutePointDto
import com.askway.app.data.dto.CoordinateDto
import com.askway.app.data.dto.TripLegDto
import com.askway.app.map.RouteGeometryRefresher
import com.askway.app.map.RouteGeometryQueryException
import com.askway.app.data.local.TripCacheRepository
import com.askway.app.data.local.ProgressRepository
import com.askway.app.databinding.FragmentTripDetailBinding
import com.askway.app.guide.AudioPlayer
import com.askway.app.guide.TriggerEngine
import com.askway.app.location.GeoUtils
import com.askway.app.location.LocationManager
import com.askway.app.location.LocationFix
import com.askway.app.location.LocationFixGate
import com.askway.app.location.PermissionHelper
import com.askway.app.map.AmapViewWrapper
import com.askway.app.map.SimpleMapView
import kotlinx.coroutines.launch
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Job

/**
 * TripDetailFragment —— 行程执行页（执行步骤 / 到达标记 / 到点讲解 / 本地进度）。
 *
 * 关键能力：
 *   - 执行步骤列表（到达标记、播放讲解）
 *   - 地图展示：优先高德（[AmapViewWrapper]），失败降级自绘（[SimpleMapView]）
 *   - 前台定位 + [TriggerEngine] 三重防误触自动触发讲解
 *   - [AudioPlayer] 双路径播放（预置音频 → 系统朗读）
 *   - 权限拒绝 / 定位失败兜底：手动选择讲解 + 手动确认到达（列表项按钮）
 *   - 进度写 [ProgressRepository]（断网/重启不丢）
 */
class TripDetailFragment : Fragment() {

    private var _binding: FragmentTripDetailBinding? = null
    private val binding get() = _binding!!

    private lateinit var prefs: AppPrefs
    private lateinit var progressRepository: ProgressRepository
    private lateinit var audioPlayer: AudioPlayer
    private lateinit var locationManager: LocationManager
    private lateinit var permissionLauncher: androidx.activity.result.ActivityResultLauncher<Array<String>>

    private val triggerEngine = TriggerEngine()
    private val fixGate = LocationFixGate()
    private lateinit var adapter: ActivityAdapter

    private var snapshot: TripSnapshot? = null
    private var currentSpot: Spot? = null
    private var tracking = false
    private var session: SessionContext? = null
    private var progressLoaded = false
    private val pendingPlayed = mutableSetOf<String>()
    private var primarySpot: Spot? = null
    private var lastMapLocation: Pair<Double,Double>? = null
    private var geometryJob: Job? = null
    private var geometryBase: TripSnapshot? = null
    private var geometryRefresher: RouteGeometryRefresher? = null
    private var routeDialog: AlertDialog? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // 权限申请器需在 STARTED 前注册
        permissionLauncher = PermissionHelper.buildLauncher(this) { granted, permanentlyDenied ->
            if (_binding == null || !::locationManager.isInitialized) return@buildLauncher
            if (granted) {
                tracking = true
                startTracking()
            } else {
                showFallback(PermissionHelper.deniedMessage(permanentlyDenied))
            }
        }
    }

    override fun onCreateView(
        inflater: LayoutInflater,
        container: ViewGroup?,
        savedInstanceState: Bundle?
    ): View {
        _binding = FragmentTripDetailBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        prefs = AppPrefs.get(requireContext())

        val active = prefs.session()
        session = active
        binding.tvDetailHeader.text = "正在恢复执行安排…"
        binding.btnTrack.isEnabled = false
        binding.btnPlayPause.isEnabled = false
        binding.btnStop.isEnabled = false
        binding.btnManualSelect.isEnabled = false
        binding.btnManualArrive.isEnabled = false
        binding.btnPrimary.isEnabled = false
        if (active == null) { activity?.supportFragmentManager?.popBackStack(); return }
        TripSession.activate(active.scope.key)
        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                prefs.sessionEpoch.collect {
                    if (_binding != null && !prefs.isCurrent(active)) clearExpiredMap()
                }
            }
        }
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val selected = TripSession.execution(active.scope.key)
                    ?: TripCacheRepository(requireContext(),active.scope).restore().execution
                if (_binding == null || !prefs.isCurrent(active)) return@launch
                if (selected == null) {
                    toast(getString(R.string.detail_no_trip))
                    activity?.supportFragmentManager?.popBackStack()
                    return@launch
                }
                TripSession.select(active.scope.key,selected)
                initialize(selected,savedInstanceState,active)
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) {
                if (_binding != null) { binding.tvDetailHeader.text = "执行安排恢复失败，请返回列表重试" }
            }
        }
    }

    private fun initialize(selected: TripSnapshot, savedInstanceState: Bundle?, active: SessionContext) {
        this.snapshot = selected
        progressRepository = ProgressRepository(requireContext(),active.scope.key)
        locationManager = LocationManager(requireContext().applicationContext)
        audioPlayer = AudioPlayer(requireContext().applicationContext)
        audioPlayer.listener = buildAudioListener()

        setupHeader()
        setupSteps()
        setupMap(savedInstanceState)
        setupControls()
        observeProgress()
        if (isResumed) binding.mapContainer.onResume()
    }

    override fun onResume() {
        super.onResume()
        if (::prefs.isInitialized && session?.let(prefs::isCurrent) == true) _binding?.mapContainer?.onResume()
        else if (_binding != null && ::prefs.isInitialized) clearExpiredMap()
        // Keep the user's tracking choice while paused, then resume only in the foreground.
        if (tracking && ::locationManager.isInitialized && !locationManager.isRunning) {
            startTracking()
        }
    }

    override fun onPause() {
        super.onPause()
        // 前台限定：离开前台即停止定位（E-AC5）
        if (::locationManager.isInitialized) locationManager.stop()
        if (::audioPlayer.isInitialized) audioPlayer.pause()
        // Fixes separated by a background interval are not consecutive observations.
        triggerEngine.reset()
        fixGate.reset()
        _binding?.mapContainer?.onPause()
    }

    override fun onDestroyView() {
        geometryJob?.cancel(); geometryBase=null; geometryRefresher=null; routeDialog?.dismiss(); routeDialog=null
        super.onDestroyView()
        // A restored Fragment may have no in-memory TripSession and return before initialization.
        if (::locationManager.isInitialized) locationManager.stop()
        if (::audioPlayer.isInitialized) audioPlayer.release()
        triggerEngine.reset()
        fixGate.reset()
        progressLoaded = false
        pendingPlayed.clear()
        _binding?.mapContainer?.onDestroy()
        lastMapLocation = null
        _binding = null
    }
    override fun onSaveInstanceState(outState: Bundle) {
        _binding?.mapContainer?.saveMapState()?.let { outState.putBundle("execution_map_state",it) }
        super.onSaveInstanceState(outState)
    }

    // ---------------- 头部 / 步骤 ----------------

    private fun setupHeader() {
        val snapshot = snapshot ?: return
        binding.tvDetailHeader.text = snapshot.journeyTitle?.takeIf { it.isNotBlank() }
            ?: "${snapshot.origin?.name ?: "珠海"} · 一日游"
        binding.tvDetailSummary.text = (if (!snapshot.routeEstimatesAvailable) {
            "已保存活动选择 · 路线时间、距离和交通票价待在线查询"
        } else {
            "离线参考 · ${snapshot.summary.totalMinutes} 分钟 · ${if (snapshot.summary.feeComplete == false) "已知费用 ${snapshot.summary.totalFee} 元，另有待核实费用" else "约 ${snapshot.summary.totalFee} 元"} · ${RouteDetails.walkingSummary(snapshot.summary,snapshot.legs.map { it.mode } + snapshot.spots.map { it.legMode })}"
        }) + (snapshot.liveJourney?.let { "\n在线参考 · ${it.summary.totalMinutes} 分钟 · ${if (it.summary.feeComplete == false) "已知费用 ${it.summary.totalFee} 元，另有待核实费用" else "约 ${it.summary.totalFee} 元"} · ${RouteDetails.walkingSummary(it.summary,it.legs.map { leg -> leg.mode } + it.activities.map { activity -> activity.legMode })}" }.orEmpty()) +
            (snapshot.liveJourney?.queriedAt?.let { "\n路线查询（上海）：${TimeFormat.isoToLocalDateTime(it)}" }.orEmpty()) +
            (if (snapshot.onlineStatus == "unavailable") "\n在线路线暂不可用，已保存活动继续保留" else "") +
            (if (snapshot.offline) "\n离线无路线几何" else "") +
            (snapshot.origin?.let { "\n起点：${it.name}" }.orEmpty()) +
            (snapshot.destination?.let { "\n终点：${it.name}" } ?: "\n历史安排未保存终点") +
            (if (snapshot.displayRouteAvailable) snapshot.displayLegs.lastOrNull()?.let {
                "\n末段：${it.from.name} → ${it.to.name}，约 ${(it.seconds + 59) / 60} 分钟"
            }.orEmpty() else "") +
            (if (snapshot.displayWarnings.isNotEmpty()) "\n待核实 ${snapshot.displayWarnings.size} 项，请查看完整提示" else "")
        binding.btnWarnings.visibility = if (snapshot.displayWarnings.isNotEmpty()) View.VISIBLE else View.GONE
        binding.btnWarnings.text = "查看全部核实提示（${snapshot.displayWarnings.size} 项）"
    }

    private fun setupSteps() {
        adapter = ActivityAdapter(object : ActivityAdapter.Listener {
            override fun onToggleArrived(spot: Spot) {
                markArrived(spot)
            }

            override fun onPlay(spot: Spot) {
                playSpot(spot, manual = true)
            }
            override fun onComplete(spot: Spot) { markCompleted(spot) }
            override fun onRoute(spot: Spot) {
                snapshot?.displayLegs?.firstOrNull { it.to.attractionId == spot.attractionId }?.let(::showRouteLeg)
            }
        })
        binding.rvSteps.layoutManager = LinearLayoutManager(requireContext())
        binding.rvSteps.adapter = adapter
        binding.rvSteps.isNestedScrollingEnabled = false
        adapter.timeZone = snapshot?.displayTimeZone
        adapter.routeEstimatesAvailable = snapshot?.displayRouteAvailable == true
        adapter.legs = snapshot?.displayLegs.orEmpty()
    }

    private fun observeProgress() {
        val snapshot = snapshot ?: return
        viewLifecycleOwner.lifecycleScope.launch {
            try { progressRepository.load(snapshot.versionId) }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) {
                if (_binding != null) binding.tvProgress.text = "本地进度读取失败，请返回列表重试"
                return@launch
            }
            progressLoaded = true
            binding.btnTrack.isEnabled = true
            binding.btnPlayPause.isEnabled = true
            binding.btnStop.isEnabled = true
            binding.btnManualSelect.isEnabled = true
            binding.btnManualArrive.isEnabled = true
            if (tracking && isResumed) startTracking()
            viewLifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                progressRepository.progress.collect { map ->
                    val arrived = map.filterValues { it.arrived }.keys
                    val played = map.filterValues { it.played }.keys
                    val completed = map.filterValues { it.completed }.keys
                    pendingPlayed.removeAll(played)
                    adapter.submit(this@TripDetailFragment.snapshot?.displaySpots.orEmpty(), arrived, played, completed)
                    binding.tvProgress.text = "已到达 ${arrived.size} / ${snapshot.spots.size} · 已完成 ${completed.size} / ${snapshot.spots.size}"
                    binding.visitProgress.max = snapshot.spots.size.coerceAtLeast(1)
                    binding.visitProgress.progress = snapshot.spots.count { it.activityId in completed }
                    binding.visitProgress.contentDescription = "已完成 ${binding.visitProgress.progress} / ${snapshot.spots.size} 站"
                    updatePrimary()
                }
            }
        }
    }

    private fun markArrived(spot: Spot) {
        if (!progressLoaded) return
        val selected = snapshot ?: return
        val active = session ?: return
        if (!prefs.isCurrent(active)) return
        val repository = progressRepository
        val arrived = repository.progress.value[spot.activityId]?.arrived != true
        (requireContext().applicationContext as AskWayApp).localWriteScope.launch {
            try {
                repository.markArrived(selected.versionId,spot.activityId,arrived)
                withContext(Dispatchers.Main) {
                    if (_binding != null && prefs.isCurrent(active)) toast(if (arrived) "已到达，游览中：${spot.name}" else "已撤销到达：${spot.name}")
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) {
                withContext(Dispatchers.Main) {
                    if (_binding != null && prefs.isCurrent(active)) toast("到达进度保存失败，请重试")
                }
            }
        }
    }

    private fun markCompleted(spot: Spot) {
        if (!progressLoaded) return
        val selected = snapshot ?: return
        val active = session ?: return
        if (!prefs.isCurrent(active)) return
        val repository = progressRepository
        val completed = repository.progress.value[spot.activityId]?.completed != true
        (requireContext().applicationContext as AskWayApp).localWriteScope.launch {
            try { repository.markCompleted(selected.versionId,spot.activityId,completed) }
            catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { withContext(Dispatchers.Main) { if (_binding != null && prefs.isCurrent(active)) toast("完成进度保存失败，请重试") } }
        }
    }

    private fun updatePrimary() {
        val selected = snapshot ?: return
        val state = progressRepository.progress.value
        val completed = state.filterValues { it.completed }.keys
        primarySpot = ExecutionStops.current(selected.displaySpots,completed)
        val next = ExecutionStops.next(selected.displaySpots,completed)
        val current = primarySpot
        binding.tvCurrentStop.text = current?.let {
            "第 ${it.seq} 站 · ${it.name}\n${if (state[it.activityId]?.arrived == true) "正在游览" else "等待到达"}" +
                (next?.let { n -> "\n下一站：${n.name}" } ?: "\n随后前往终点")
        } ?: "景点已全部完成，可前往终点"
        binding.btnPrimary.text = current?.let { if (state[it.activityId]?.arrived == true) "完成当前游览" else "我已到达当前站" } ?: "导航到终点"
        binding.btnPrimary.isEnabled = progressLoaded
        binding.btnNavigate.text = current?.let { "导航到 ${it.name}" } ?: "导航到终点"
        updateGuidePreview()
    }

    private fun updateGuidePreview() {
        if (_binding == null) return
        val guide = currentSpot ?: primarySpot ?: snapshot?.spots?.firstOrNull()
        binding.tvGuideTitle.text = guide?.let { "讲解 · ${it.name}" } ?: "本站讲解"
        binding.tvGuidePreview.text = guide?.guideText?.takeIf { it.isNotBlank() } ?: "此景点暂无讲解文本，可查看其他站点或稍后刷新资料。"
    }

    // ---------------- 地图 ----------------

    private fun setupMap(savedInstanceState: Bundle?) {
        if (_binding == null) return
        if (session?.let(prefs::isCurrent) != true) { clearExpiredMap(); return }
        val selected = snapshot ?: return
        val map = binding.mapContainer
        map.onStatusChanged = { status ->
            if (_binding?.mapContainer === map && session?.let(prefs::isCurrent) == true) {
                binding.tvMapMode.text = status; renderMapControls()
            }
        }
        map.configure(prefs.onlineMapConsent,savedInstanceState?.getBundle("execution_map_state"))
        map.setRoute(selected.mapSpots,selected.displayLegs,offline=selected.offline)
        lastMapLocation?.let { map.updateLocation(it.first,it.second) }
        renderMapControls()
        prepareGeometry(selected)
    }

    private fun renderMapControls() {
        val map = binding.mapContainer
        val current = session?.let(prefs::isCurrent) == true
        binding.btnMapNormal.text = if (!map.satellite) "普通地图 · 已选" else "切换普通地图"
        binding.btnMapSatellite.text = if (map.satellite) "卫星地图 · 已选" else "切换卫星地图"
        binding.btnMapTraffic.text = if (map.traffic) "实时交通已开启 · 点击关闭" else "实时交通已关闭 · 点击开启"
        listOf(binding.btnMapNormal,binding.btnMapSatellite,binding.btnMapTraffic,binding.btnMapFit).forEach { it.isEnabled = current && map.onlineEnabled }
        binding.btnMapOnline.isEnabled = current
    }

    private fun clearExpiredMap() {
        geometryJob?.cancel(); geometryBase=null; geometryRefresher=null; routeDialog?.dismiss(); routeDialog=null
        _binding?.mapContainer?.clear()
        lastMapLocation = null
        if (_binding != null) {
            binding.tvMapMode.text = "登录或服务已变化，请返回行程列表重新打开地图"
            renderMapControls()
        }
    }

    private fun renderMap(lat: Double, lng: Double) {
        if (_binding == null || snapshot == null || session?.let(prefs::isCurrent) != true) return
        lastMapLocation = lat to lng
        binding.mapContainer.updateLocation(lat,lng)
    }

    // ---------------- 控制区 ----------------

    private fun setupControls() {
        binding.btnMapNormal.setOnClickListener { binding.mapContainer.setSatellite(false) }
        binding.btnMapSatellite.setOnClickListener { binding.mapContainer.setSatellite(true) }
        binding.btnMapTraffic.setOnClickListener { binding.mapContainer.setTraffic(!binding.mapContainer.traffic) }
        binding.btnMapFit.setOnClickListener { binding.mapContainer.fitRoute() }
        binding.btnTrack.setOnClickListener {
            if (tracking) stopTracking() else startTracking()
        }
        binding.btnLocationDetails.setOnClickListener {
            val expanded = binding.locationDetails.visibility != View.VISIBLE
            binding.locationDetails.visibility = if (expanded) View.VISIBLE else View.GONE
            binding.btnLocationDetails.text = if (expanded) "收起定位设置" else "定位与手动操作"
        }
        binding.btnPlayPause.setOnClickListener { onPlayPauseClicked() }
        binding.btnStop.setOnClickListener {
            audioPlayer.stop()
            triggerEngine.reset()
            binding.pbAudio.progress = 0
            binding.tvAudioSource.text = "已停止，可重新播放或选择讲解"
        }
        binding.btnManualSelect.setOnClickListener { showSpotPicker() }
        binding.btnManualArrive.setOnClickListener { showArrivePicker() }
        binding.btnNavigate.setOnClickListener { navigateNext() }
        binding.btnPrimary.setOnClickListener {
            val current = primarySpot
            if (current == null) navigateNext()
            else if (progressRepository.progress.value[current.activityId]?.arrived == true) markCompleted(current)
            else markArrived(current)
        }
        binding.btnGuideText.setOnClickListener {
            val current = currentSpot ?: primarySpot ?: snapshot?.spots?.firstOrNull()
            showFullText(current?.name ?: "讲解全文",current?.guideText?.takeIf { it.isNotBlank() } ?: "此景点暂无讲解文本")
        }
        binding.btnRouteDetails.setOnClickListener {
            val selected = snapshot ?: return@setOnClickListener
            val legs=selected.displayLegs.sortedBy { it.seq }
            if (legs.isEmpty()) showFullText("全程路线详情",RouteDetails.describe(selected) + if (selected.offline) "\n离线无路线几何" else "\n路线待查询")
            else {
                routeDialog?.dismiss()
                routeDialog=AlertDialog.Builder(requireContext()).setTitle("选择路线段，含末段")
                    .setItems(legs.map { "第${it.seq}段 · ${it.from.name} → ${it.to.name}\n${RouteDetails.remaining(it)}" }.toTypedArray()) { _,index -> showRouteLeg(legs[index]) }
                    .setNegativeButton("返回",null).create().also { it.show() }
            }
        }
        binding.btnAllSteps.setOnClickListener {
            val visible = binding.rvSteps.visibility != View.VISIBLE
            binding.rvSteps.visibility = if (visible) View.VISIBLE else View.GONE
            binding.btnAllSteps.text = if (visible) "收起全部站点" else "展开全部站点与撤销操作"
        }
        binding.btnRefreshRoute.setOnClickListener { refreshOnlineRoute() }
        binding.btnLocationSettings.setOnClickListener {
            try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:${requireContext().packageName}"))) }
            catch (_: ActivityNotFoundException) { toast("无法打开应用设置，请手动打开系统设置") }
        }
        binding.btnLocationService.setOnClickListener {
            try { startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)) }
            catch (_: ActivityNotFoundException) { toast("无法打开定位设置，请手动打开系统设置") }
        }
        binding.btnWarnings.setOnClickListener {
            snapshot?.let { WarningsDialog.show(requireContext(),it.displayWarnings) }
        }
        binding.btnMapOnline.setOnClickListener {
            if (session?.let(prefs::isCurrent) != true) { clearExpiredMap(); return@setOnClickListener }
            if (prefs.onlineMapConsent) {
                setupMap(null)
            } else AlertDialog.Builder(requireContext()).setTitle("启用高德在线地图")
                .setMessage("启用后，高德地图 SDK 会联网加载底图并按其隐私政策处理设备与网络信息。拒绝后仍可使用本地景点示意、手动到达和讲解。")
                .setPositiveButton("同意并启用") { _,_ ->
                    if (_binding != null && session?.let(prefs::isCurrent) == true) {
                        prefs.onlineMapConsent = true
                        setupMap(null)
                    }
                }
                .setNeutralButton("查看隐私政策") { _,_ ->
                    try { startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://lbs.amap.com/pages/privacy/"))) }
                    catch (_: ActivityNotFoundException) { toast("没有可打开网页的浏览器") }
                }
                .setNegativeButton("暂不启用",null).show()
        }
        binding.tvFallback.visibility = View.GONE
        binding.tvAudioSource.text = ""
        binding.tvTrackStatus.text = getString(R.string.detail_track_idle)
    }

    private fun onPlayPauseClicked() {
        val snapshot = snapshot ?: return
        when {
            audioPlayer.currentState == AudioPlayer.State.PREPARING -> audioPlayer.stop()
            audioPlayer.isPlaying -> audioPlayer.pause()
            audioPlayer.currentState == AudioPlayer.State.PAUSED -> audioPlayer.resume()
            else -> {
                val spot = currentSpot ?: primarySpot ?: snapshot.spots.firstOrNull()
                if (spot != null) {
                    playSpot(spot, manual = true)
                } else {
                    toast(getString(R.string.detail_no_spot))
                }
            }
        }
    }

    private fun buildAudioListener(): AudioPlayer.Listener = object : AudioPlayer.Listener {
        override fun onStateChanged(state: AudioPlayer.State) {
            if (_binding == null) return
            binding.btnPlayPause.text = when (state) {
                AudioPlayer.State.PLAYING -> getString(R.string.detail_pause)
                AudioPlayer.State.PAUSED -> getString(R.string.detail_resume)
                AudioPlayer.State.PREPARING -> "取消准备"
                AudioPlayer.State.ERROR -> "重试讲解"
                else -> getString(R.string.detail_play)
            }
        }

        override fun onSourceResolved(source: AudioPlayer.Source, attractionId: String) {
            if (_binding == null) return
            binding.tvAudioSource.text = when (source) {
                AudioPlayer.Source.ASSET -> getString(R.string.detail_source_asset, attractionId)
                AudioPlayer.Source.TTS -> getString(R.string.detail_source_tts, attractionId)
                AudioPlayer.Source.NONE -> ""
            }
        }

        override fun onProgress(positionMs: Int, durationMs: Int) {
            if (_binding == null) return
            if (durationMs > 0) {
                binding.pbAudio.max = durationMs
                binding.pbAudio.progress = positionMs
            } else {
                // 系统朗读无进度信息（不确定态）
                binding.pbAudio.progress = 0
            }
        }

        override fun onCompleted() {
            if (_binding == null) return
            toast(getString(R.string.detail_play_completed))
        }

        override fun onError(message: String) {
            if (_binding == null) return
            binding.tvAudioSource.text = message
            triggerEngine.reset()
        }

        override fun onPlaybackStarted(attractionId: String, requestId: Long) {
            if (_binding == null) return
            val active = session ?: return
            if (!prefs.isCurrent(active)) return
            val current = currentSpot?.takeIf { it.attractionId == attractionId } ?: return
            val selected = snapshot ?: return
            pendingPlayed.add(current.activityId)
            val repository = progressRepository
            // Persist the successful event even if the user immediately returns to the list.
            (requireContext().applicationContext as AskWayApp).localWriteScope.launch {
                try { repository.markPlayed(selected.versionId,current.activityId,COOLDOWN_MILLIS) }
                catch (cancelled: CancellationException) { throw cancelled }
                catch (_: Exception) {
                    withContext(Dispatchers.Main) {
                        if (_binding != null && prefs.isCurrent(active) && snapshot?.versionId == selected.versionId) {
                            pendingPlayed.remove(current.activityId)
                            binding.tvAudioSource.text = "播放成功，但进度保存失败；可手动重试"
                        }
                    }
                }
            }
        }
    }

    private fun playSpot(spot: Spot, manual: Boolean) {
        if (!progressLoaded) return
        val active = session ?: return
        if (!prefs.isCurrent(active)) return
        currentSpot = spot
        updateGuidePreview()
        binding.tvNowPlaying.text = getString(R.string.detail_now_playing, spot.name)
        binding.tvAudioSource.text = getString(R.string.detail_audio_loading)
        audioPlayer.play(spot.attractionId, spot.guideText)
        if (manual) {
            triggerEngine.reset()
        }
    }

    // ---------------- 定位与触发 ----------------

    private fun startTracking() {
        if (_binding == null || !progressLoaded || !::locationManager.isInitialized) return
        val active = session ?: return
        if (!prefs.isCurrent(active) || !isResumed) return
        if (!PermissionHelper.hasLocationPermission(requireContext())) {
            permissionLauncher.launch(PermissionHelper.LOCATION_PERMISSIONS)
            return
        }
        tracking = true
        binding.btnTrack.text = getString(R.string.detail_stop_tracking)
        binding.tvTrackStatus.text = if (PermissionHelper.hasPreciseLocation(requireContext())) "精确定位已开启，等待新鲜位置" else "仅获大致位置；自动讲解需精确定位，可在应用设置中开启"
        binding.tvFallback.visibility = View.GONE
        locationManager.start(locationCallback)
    }

    private fun stopTracking() {
        tracking = false
        locationManager.stop()
        triggerEngine.reset()
        fixGate.reset()
        binding.btnTrack.text = getString(R.string.detail_start_tracking)
        binding.tvTrackStatus.text = getString(R.string.detail_track_idle)
    }

    private val locationCallback = object : LocationManager.Callback {
        override fun onLocation(fix: LocationFix) {
            if (_binding == null || !tracking || !progressLoaded) return
            val quality = fixGate.evaluate(fix,SystemClock.elapsedRealtime())
            if (!quality.accepted) {
                triggerEngine.reset()
                binding.tvTriggerStatus.text = quality.reason
                return
            }
            val lat = fix.lat; val lng = fix.lng
            binding.tvLocation.text = getString(
                R.string.detail_location,
                lat, lng, fix.accuracyMeters.toInt()
            )
            renderMap(lat, lng)
            if (PermissionHelper.hasPreciseLocation(requireContext())) evaluateTrigger(lat, lng)
            else { triggerEngine.reset(); binding.tvTriggerStatus.text = "大致定位仅显示位置；可手动播放，开启精确定位后自动讲解" }
        }

        override fun onFailure(reason: String) {
            if (_binding == null) return
            triggerEngine.reset()
            showFallback(getString(R.string.detail_location_failed, reason))
        }
    }

    private fun evaluateTrigger(lat: Double, lng: Double) {
        if (audioPlayer.isBusy) { triggerEngine.reset(); return }
        val snapshot = snapshot ?: return
        val completedIds = progressRepository.progress.value.filterValues { it.completed }.keys
        val targets = snapshot.spotsWithCoordinate.filter { it.activityId !in completedIds }.map {
            TriggerEngine.Target(
                activityId = it.activityId,
                name = it.name,
                lat = it.lat,
                lng = it.lng,
                radiusMeters = it.triggerRadiusMeters
            )
        }
        val decision = triggerEngine.observe(
            lat = lat,
            lng = lng,
            targets = targets,
            played = progressRepository.playedIds() + pendingPlayed,
            cooldownUntil = progressRepository.cooldownMap(),
            nowMillis = System.currentTimeMillis()
        )
        binding.tvTriggerStatus.text = decision.reason
        decision.nearest?.let { nearest ->
            binding.tvNearest.text = getString(
                R.string.detail_nearest,
                nearest.target.name,
                GeoUtils.formatDistance(nearest.distanceMeters)
            )
        }
        decision.triggerActivityId?.let { id ->
            val spot = snapshot.spots.firstOrNull { it.activityId == id }
            if (spot != null && !audioPlayer.isBusy) {
                playSpot(spot, manual = false)
                toast(getString(R.string.detail_auto_triggered, spot.name))
            }
        }
    }

    private fun showFallback(message: String) {
        if (_binding == null) return
        tracking = false
        if (::locationManager.isInitialized) locationManager.stop()
        triggerEngine.reset()
        fixGate.reset()
        binding.btnTrack.text = getString(R.string.detail_start_tracking)
        binding.tvTrackStatus.text = getString(R.string.detail_track_unavailable)
        binding.tvFallback.text = message
        binding.tvFallback.visibility = View.VISIBLE
        binding.locationDetails.visibility = View.VISIBLE
        binding.btnLocationDetails.text = "收起定位设置"
    }

    // ---------------- 手动兜底 ----------------

    private fun showSpotPicker() {
        val snapshot = snapshot ?: return
        if (snapshot.spots.isEmpty()) {
            toast(getString(R.string.detail_no_spot))
            return
        }
        val names = snapshot.spots.map { "${it.seq}. ${it.name}" }.toTypedArray()
        AlertDialog.Builder(requireContext())
            .setTitle(R.string.detail_manual_select)
            .setItems(names) { _, index ->
                playSpot(snapshot.spots[index], manual = true)
            }
            .setNegativeButton(R.string.dialog_cancel, null)
            .show()
    }

    private fun showArrivePicker() {
        val snapshot = snapshot ?: return
        if (snapshot.spots.isEmpty()) {
            toast(getString(R.string.detail_no_spot))
            return
        }
        val names = snapshot.spots.map { "${it.seq}. ${it.name}" }.toTypedArray()
        AlertDialog.Builder(requireContext())
            .setTitle(R.string.detail_manual_arrive_title)
            .setItems(names) { _, index ->
                markArrived(snapshot.spots[index])
            }
            .setNegativeButton(R.string.dialog_cancel, null)
            .show()
    }

    private fun toast(text: String) {
        context?.let { Toast.makeText(it, text, Toast.LENGTH_SHORT).show() }
    }

    private fun navigateNext() {
        val selected = snapshot ?: return
        if (!progressLoaded) return
        val completed = progressRepository.progress.value.filterValues { it.completed }.keys
        val next = ExecutionStops.current(selected.displaySpots,completed)
        if (next != null && !next.hasCoordinate) { toast("当前站缺少导航坐标，可手动确认到达与完成"); return }
        val point = next?.let { RoutePointDto(it.name,CoordinateDto(it.lat,it.lng),it.attractionId) }
            ?: selected.destination ?: run { toast("此安排尚无可导航坐标"); return }
        val mode = next?.legMode ?: selected.displayLegs.lastOrNull()?.mode ?: "WALK"
        val links = try { NavigationLinks.forPoint(point,mode) } catch (_: IllegalArgumentException) { toast("目标坐标不可用"); return }
        toast("前往 ${point.name}；切到地图后讲解暂停，返回后可继续")
        try {
            startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(links.app)).setPackage("com.autonavi.minimap"))
        } catch (_: ActivityNotFoundException) {
            try { startActivity(Intent(Intent.ACTION_VIEW,Uri.parse(links.web))) }
            catch (_: ActivityNotFoundException) { toast("未安装高德地图，也没有可打开网页的浏览器") }
            catch (_: SecurityException) { toast("系统未允许打开地图网页") }
        } catch (_: SecurityException) { toast("系统未允许打开地图应用") }
    }

    private fun showFullText(title: String, text: String) {
        val content = TextView(requireContext()).apply {
            this.text = text
            textSize = 18f
            setTextIsSelectable(true)
            val padding = (20 * resources.displayMetrics.density).toInt()
            setPadding(padding,padding,padding,padding)
        }
        val scroll = ScrollView(requireContext()).apply { addView(content) }
        AlertDialog.Builder(requireContext()).setTitle(title).setView(scroll).setPositiveButton("关闭",null).show()
    }

    private fun refreshOnlineRoute() {
        val active = session ?: return
        val baseline = snapshot ?: return
        if (!prefs.isCurrent(active)) return
        binding.btnRefreshRoute.isEnabled = false
        viewLifecycleOwner.lifecycleScope.launch {
            try {
                val cache = TripCacheRepository(requireContext(),active.scope)
                val repository = TripRepository(ApiClient.createService(active),active.scope.userId) { cache.cached(it) }
                val result = repository.fetchLatest(baseline.versionId)
                if (_binding == null || !prefs.isCurrent(active)) return@launch
                when (result) {
                    is ApiResult.Success -> {
                        val fresh = result.data
                        if (fresh == null || !baseline.sameSelectionAs(fresh)) { toast("返回版本或活动不一致，已保留执行安排"); return@launch }
                        // Persist only owned fields through the codec. Progress remains keyed to
                        // the unchanged execution identity; live provider data stays in memory.
                        val updated = cache.select(fresh)
                        if (_binding == null || !prefs.isCurrent(active)) return@launch
                        snapshot = updated
                        ExecutionRefresh.apply(baseline,updated,currentSpot,
                            updateMap = { spots ->
                                binding.mapContainer.setRoute(spots,updated.displayLegs,offline=updated.offline)
                            },
                            updateSelected = { refreshed ->
                                currentSpot?.let { old ->
                                    if (refreshed?.guideText != old.guideText) {
                                        audioPlayer.stop()
                                        binding.tvAudioSource.text = "讲解内容已更新，可播放新版"
                                    }
                                }
                                currentSpot = refreshed
                                refreshed?.let { binding.tvNowPlaying.text = getString(R.string.detail_now_playing,it.name) }
                            },
                            resetObservations = {
                                triggerEngine.reset(); fixGate.reset()
                                binding.tvTriggerStatus.text = "景点位置或半径已更新，等待新的连续定位确认"
                                binding.tvNearest.text = ""
                            })
                        // Current road geometry may change even when every marker is identical.
                        binding.mapContainer.setRoute(updated.mapSpots,updated.displayLegs,offline=updated.offline)
                        TripSession.select(active.scope.key,updated)
                        setupHeader()
                        prepareGeometry(updated)
                        adapter.timeZone = updated.displayTimeZone
                        adapter.routeEstimatesAvailable = updated.displayRouteAvailable
                        adapter.legs = updated.displayLegs
                        val progress = progressRepository.progress.value
                        adapter.submit(updated.displaySpots,progress.filterValues { it.arrived }.keys,progress.filterValues { it.played }.keys,progress.filterValues { it.completed }.keys)
                        updatePrimary()
                        toast(if (updated.contentWarnings.isNotEmpty()) "部分内容更新失败，已保留本机资料；可重试刷新"
                            else if (updated.liveJourney != null) "本次路线与内容已更新，执行版和进度保持不变"
                            else "内容已更新，在线路线暂不可用；可继续已保存活动")
                    }
                    is ApiResult.Business -> toast(result.message + "；本地执行可继续")
                    is ApiResult.Transport -> toast("网络不可用，已保存活动和进度继续保留")
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) { if (_binding != null) toast("路线查询失败，可继续本地执行") }
            finally { _binding?.btnRefreshRoute?.isEnabled = true }
        }
    }

    private fun showRouteLeg(leg: TripLegDto) {
        val selected=snapshot ?: return
        if (session?.let(prefs::isCurrent) != true) return
        routeDialog?.dismiss()
        routeDialog=RouteLegDetailsDialog.create(requireContext(),leg,offline=selected.offline,
            onStep={ index -> _binding?.mapContainer?.highlightStep(leg.seq,index) }).also { it.show() }
    }
    private fun prepareGeometry(baseline: TripSnapshot) {
        if (baseline.offline || geometryBase === baseline) return
        val active=session ?: return
        if (!prefs.isCurrent(active)) return
        geometryJob?.cancel(); geometryBase=baseline; geometryRefresher=null
        if (baseline.displayLegs.none { it.geometryQuality != "FULL" && !it.noMovement }) return
        val refresher=geometryRefresher ?: RouteGeometryRefresher({ body ->
            val response=ApiClient.createMapService(active).route(body)
            response.data?.takeIf { response.code == 0 } ?: throw RouteGeometryQueryException("NO_RESULT")
        },onDegraded={ seq,reason -> Log.w("AskWayRoute","leg=$seq reason=$reason") }).also { geometryRefresher=it }
        geometryJob=viewLifecycleOwner.lifecycleScope.launch {
            val result=refresher.refresh(baseline.displayLegs)
            if (_binding == null || !prefs.isCurrent(active) || snapshot !== baseline || geometryBase !== baseline) return@launch
            val updated=if (baseline.liveJourney != null) baseline.copy(onlineJourney=baseline.liveJourney?.copy(legs=result.legs)) else baseline.copy(legs=result.legs)
            snapshot=updated; geometryBase=updated
            // Pure memory publication: no Room/cache write, no changed schedule or execution identity.
            TripSession.select(active.scope.key,updated)
            binding.mapContainer.setRoute(updated.mapSpots,updated.displayLegs,offline=updated.offline)
            adapter.legs=updated.displayLegs
            adapter.notifyDataSetChanged()
            setupHeader()
        }
    }

    companion object {
        /** 冷却时长（毫秒）：10 分钟。 */
        private const val COOLDOWN_MILLIS = 10 * 60 * 1000L
    }
}
