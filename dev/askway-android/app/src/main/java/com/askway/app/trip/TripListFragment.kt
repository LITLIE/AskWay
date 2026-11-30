package com.askway.app.trip

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import androidx.recyclerview.widget.LinearLayoutManager
import com.askway.app.MainActivity
import com.askway.app.data.*
import com.askway.app.data.dto.JourneyDto
import com.askway.app.data.local.TripCacheRepository
import com.askway.app.databinding.FragmentTripListBinding
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import retrofit2.HttpException

/** Collection queries only offer saved arrangements. Changing the tour requires an explicit choice. */
class TripListFragment : Fragment() {
    private var _binding: FragmentTripListBinding? = null
    private val binding get() = _binding!!
    private lateinit var prefs: AppPrefs
    private lateinit var adapter: TripCardAdapter
    private val requests = RequestGeneration()
    private val selections = RequestGeneration()
    private var loadJob: Job? = null
    private var selectionJob: Job? = null
    private var choiceDialog: AlertDialog? = null
    private var contextSession: SessionContext? = null
    private var remote: List<JourneyDto> = emptyList()
    private var history: List<TripSnapshot> = emptyList()
    private var execution: TripSnapshot? = null
    private var loading = false
    private var selecting = false
    private var status: String? = null

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentTripListBinding.inflate(inflater, container, false)
        return binding.root
    }
    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        prefs = AppPrefs.get(requireContext())
        AppTypography.bind(view, viewLifecycleOwner)
        adapter = TripCardAdapter(object : TripCardAdapter.Listener {
            override fun onOpen(card: JourneyCard, revision: JourneyRevision) = prepareSelection(revision)
            override fun onChooseRevision(card: JourneyCard) = showRevisions(card)
        })
        binding.rvJourneys.layoutManager = LinearLayoutManager(requireContext())
        binding.rvJourneys.adapter = adapter
        binding.btnRefresh.setOnClickListener { restoreAndRefresh() }
        binding.btnPlan.setOnClickListener { (activity as? MainActivity)?.showPlanning() }
        binding.btnAccount.setOnClickListener { (activity as? MainActivity)?.showAccount() }
        render()
        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.RESUMED) {
                prefs.sessionEpoch.collect { restoreAndRefresh() }
            }
        }
    }
    override fun onPause() {
        choiceDialog?.dismiss(); choiceDialog = null
        selections.advance(); selectionJob?.cancel(); selecting = false
        super.onPause()
    }
    override fun onDestroyView() {
        requests.advance(); selections.advance()
        loadJob?.cancel(); selectionJob?.cancel()
        _binding = null
        super.onDestroyView()
    }
    private fun valid(session: SessionContext, request: Long) =
        _binding != null && prefs.isCurrent(session) && requests.accepts(request)
    private fun selectionValid(session: SessionContext, request: Long) =
        _binding != null && isResumed && prefs.isCurrent(session) && selections.accepts(request)

    private fun restoreAndRefresh() {
        val session = prefs.session()
        if (contextSession?.scope != session?.scope || contextSession?.epoch != session?.epoch) {
            choiceDialog?.dismiss(); choiceDialog = null
            selections.advance(); selectionJob?.cancel(); selecting = false
        }
        if (selecting) return
        loadJob?.cancel()
        val request = requests.advance()
        if (session == null) {
            remote = emptyList(); history = emptyList(); execution = null; contextSession = null
            loading = false; status = "登录后查看保存的旅行，也可以先到问途了解规划。"
            render(); return
        }
        if (contextSession?.scope != session.scope || contextSession?.epoch != session.epoch) {
            remote = emptyList(); history = emptyList(); execution = null
        }
        contextSession = session
        TripSession.activate(session.scope.key)
        execution = TripSession.execution(session.scope.key)
        loading = true; status = "正在恢复本机行程…"; render()
        loadJob = viewLifecycleOwner.lifecycleScope.launch {
            val cache = TripCacheRepository(requireContext(), session.scope)
            try {
                val saved = cache.restore()
                val owned = cache.history()
                if (!valid(session, request)) return@launch
                execution = TripSession.execution(session.scope.key) ?: saved.execution
                execution?.let { TripSession.select(session.scope.key, it) }
                if (TripSession.latest(session.scope.key) == null) TripSession.offer(session.scope.key, saved.latest)
                history = owned
                status = if (history.isEmpty()) "正在查询已保存旅行…" else "本机行程已恢复，可离线继续游览。正在查询服务端…"
                render()
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) {
                if (!valid(session, request)) return@launch
                status = "本机资料读取失败，正在查询服务端；可稍后重试。"; render()
            }
            try {
                val response = ApiClient.createJourneyService(session).journeys()
                if (!valid(session, request)) return@launch
                if (response.code == ErrorCodes.OK) {
                    remote = response.data?.items.orEmpty()
                    status = if (remote.isEmpty() && history.isEmpty()) "还没有保存旅行，去问途规划第一段旅程。"
                        else "旅行已更新；已选游览安排和各份进度保留。"
                } else {
                    status = if (response.code == ErrorCodes.UNAUTHORIZED) "登录已过期，可在我的页更新登录；本机已保存行程仍可游览。"
                        else response.message.ifBlank { "服务端读取失败，可使用本机已保存行程。" }
                }
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: HttpException) {
                if (valid(session, request)) status = if (error.code() == 401) "登录已过期，请到我的页更新登录；本机行程仍可使用。"
                    else "服务端暂时不可用，可继续本机已保存的行程。"
            } catch (_: Exception) {
                if (valid(session, request)) status = "网络读取失败，可继续本机已保存的行程；联网后点刷新重试。"
            } finally {
                if (valid(session, request)) { loading = false; render() }
            }
        }
    }

    private fun render() {
        if (_binding == null) return
        val session = prefs.session()
        val cards = if (session == null) emptyList() else JourneyGrouping.merge(remote,
            history + listOfNotNull(TripSession.latest(session.scope.key)), execution, session.scope.userId)
        binding.tvListStatus.text = status ?: "按旅行保存安排，在旅途中继续查看。"
        binding.tvEmpty.visibility = if (cards.isEmpty() && !loading) View.VISIBLE else View.GONE
        binding.tvEmpty.text = if (session == null) "你的旅行，会在这里相遇" else "准备好下一段旅程了吗？"
        binding.pbLoading.visibility = if ((loading || selecting) && !(loading && cards.isEmpty())) View.VISIBLE else View.GONE
        binding.listLoadingSkeleton.visibility = if(loading && cards.isEmpty())View.VISIBLE else View.GONE
        binding.btnRefresh.isEnabled = session != null && !loading && !selecting
        binding.btnAccount.text = if (session == null) "登录旅行账号" else "账号与离线资料"
        adapter.enabled = !selecting
        adapter.submit(cards)
    }

    private fun showRevisions(card: JourneyCard) {
        val session = prefs.session() ?: return
        val labels = card.versions.map { revision ->
            buildString {
                append("保存安排 ${revision.versionNo}")
                append(if (revision.versionId == execution?.versionId) " · 正在游览" else "")
                append(if (revision.snapshot != null) " · 本机已保存" else " · 联网读取")
                append("\n${TimeFormat.isoToLocalDateTime(revision.createdAt) ?: "创建时间待确认"} · ${RouteCountLabel.describe(RouteCountLabel.routePoints(revision.snapshot?.routeStops) ?: revision.routePointCount,revision.summary.spotCount.takeIf { it > 0 } ?: revision.snapshot?.spots?.size ?: 0)}")
            }
        }.toTypedArray()
        var chosen = card.versions.indexOfFirst { it.versionId == card.executionVersionId }.coerceAtLeast(0)
        choiceDialog?.dismiss()
        choiceDialog = AlertDialog.Builder(requireContext()).setTitle(card.title)
            .setSingleChoiceItems(labels, chosen) { _, index -> chosen = index }
            .setPositiveButton("查看并游览") { _, _ -> if (prefs.isCurrent(session)) prepareSelection(card.versions[chosen]) }
            .setNegativeButton("取消", null).show().also { AppTypography.bindDialog(it) }
    }

    private fun prepareSelection(revision: JourneyRevision) {
        val session = prefs.session() ?: return
        if (selecting) return
        val request = selections.advance()
        selecting = true; status = "正在打开保存安排 ${revision.versionNo}…"; render()
        selectionJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val cache = TripCacheRepository(requireContext(), session.scope)
                val snapshot = revision.snapshot ?: when (val result = TripRepository(ApiClient.createService(session),
                    session.scope.userId) { cache.cached(it) }.fetchLatest(revision.versionId)) {
                    is ApiResult.Success -> result.data.also {
                        if (it == null && selectionValid(session, request)) status = "此保存安排暂时不可读取，请刷新行程后重试。"
                    }
                    is ApiResult.Business -> { if (selectionValid(session, request)) status = result.message; null }
                    is ApiResult.Transport -> { if (selectionValid(session, request)) status = "此安排尚未下载，联网后可重试；本机已保存安排仍可打开。"; null }
                }
                if (!selectionValid(session, request)) return@launch
                if (snapshot == null) { selecting = false; render(); return@launch }
                require(snapshot.versionId == revision.versionId && snapshot.userId == session.scope.userId) { "返回的安排身份不一致，请刷新重试。" }
                val fresh = TripSession.freshest(session.scope.key, snapshot)
                val current = TripSession.execution(session.scope.key)
                if (current != null && current.versionId != fresh.versionId) {
                    val count = cache.progressCount(current.versionId)
                    if (!selectionValid(session, request)) return@launch
                    selecting = false; render()
                    choiceDialog?.dismiss()
                    choiceDialog = AlertDialog.Builder(requireContext()).setTitle("切换游览安排")
                        .setMessage("当前保存安排 ${current.versionNo} 已有 $count 项游览进度。打开保存安排 ${fresh.versionNo} 后，两份进度分别保留。")
                        .setPositiveButton("打开这份安排") { _, _ -> selectAndEnter(session, fresh, request) }
                        .setNegativeButton("继续当前游览") { _, _ -> selectAndEnter(session, current, request) }
                        .setNeutralButton("取消", null).show().also { AppTypography.bindDialog(it) }
                } else selectAndEnter(session, fresh, request)
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (error: Exception) {
                if (selectionValid(session, request)) { selecting = false; status = error.message ?: "打开失败，请重试；原游览安排保留。"; render() }
            }
        }
    }

    private fun selectAndEnter(session: SessionContext, snapshot: TripSnapshot, request: Long) {
        if (!selectionValid(session, request)) return
        selecting = true; render()
        selectionJob = viewLifecycleOwner.lifecycleScope.launch {
            try {
                val accepted = TripCacheRepository(requireContext(), session.scope).select(TripSession.freshest(session.scope.key, snapshot))
                if (!selectionValid(session, request)) return@launch
                TripSession.select(session.scope.key, accepted)
                execution = accepted
                history = history.filterNot { it.versionId == accepted.versionId } + accepted
                selecting = false; render()
                (activity as? MainActivity)?.showTripDetail()
            } catch (cancelled: CancellationException) { throw cancelled }
            catch (_: Exception) {
                if (selectionValid(session, request)) {
                    selecting = false; status = "游览选择保存失败，请重试；原安排和进度保留。"; render()
                    view?.let { AppTypography.message(it,"没有切换游览安排") }
                }
            }
        }
    }
}
