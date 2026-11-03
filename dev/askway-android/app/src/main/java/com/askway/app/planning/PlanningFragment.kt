package com.askway.app.planning

import android.app.DatePickerDialog
import android.app.Dialog
import android.app.TimePickerDialog
import android.content.Intent
import android.content.ActivityNotFoundException
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.text.InputType
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.core.widget.doAfterTextChanged
import androidx.fragment.app.Fragment
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.repeatOnLifecycle
import com.askway.app.MainActivity
import com.askway.app.R
import com.askway.app.data.ApiClient
import com.askway.app.data.AppPrefs
import com.askway.app.data.dto.*
import com.askway.app.databinding.FragmentPlanningBinding
import com.askway.app.databinding.ItemPlanningStopBinding
import com.askway.app.map.MapPoint
import com.askway.app.map.MapRouteGeometry
import com.askway.app.map.RouteGeometryRefresher
import com.askway.app.map.RouteGeometryQueryException
import com.askway.app.map.asAlternative
import com.askway.app.trip.Spot
import com.askway.app.trip.TimeFormat
import com.askway.app.trip.RouteDetails
import com.askway.app.trip.RouteLegDetailsDialog
import com.google.android.material.button.MaterialButton
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import java.util.Locale
import java.util.Calendar
import java.text.SimpleDateFormat
import java.text.ParsePosition

/** Planning stays in this tab; proof tokens are never placed in saved state or the execution cache. */
class PlanningFragment : Fragment() {
    private var _binding: FragmentPlanningBinding? = null
    private val binding get() = _binding!!
    private lateinit var prefs: AppPrefs
    private lateinit var memory: PlanningSession
    private val repository get() = memory.repository
    private var operation: Job? = null
    private var uiBusy = false
    private var dialog: Dialog? = null
    private var conditionsExpanded = false
    private var conditionsReviewed = false
    private var noticesExpanded = false
    private var mapConfigured = false
    private var mapPlan: ItineraryDto? = null
    private var savedMapState: Bundle? = null
    private var geometryJob: Job? = null
    private var geometryBase: ItineraryDto? = null
    private var geometryLegs = emptyList<TripLegDto>()
    private var geometryChanges = emptyMap<Int,MapRouteResultDto>()
    private var geometryRefresher: RouteGeometryRefresher? = null
    private var geometryFetching = false

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentPlanningBinding.inflate(inflater, container, false)
        return binding.root
    }
    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        prefs = AppPrefs.get(requireContext())
        memory = ViewModelProvider(this)[PlanningSession::class.java]
        savedMapState = savedInstanceState?.getBundle("planning_map_state")
        val map = binding.planningMap
        map.onStatusChanged = { status ->
            if (_binding?.planningMap === map && repository?.session?.let(prefs::isCurrent) == true) {
                binding.tvMapSource.text = status; renderMapControls()
            }
        }
        binding.btnPlanningMapOnline.setOnClickListener { enableMap() }
        binding.btnPlanningMapNormal.setOnClickListener { map.setSatellite(false) }
        binding.btnPlanningMapSatellite.setOnClickListener { map.setSatellite(true) }
        binding.btnPlanningMapTraffic.setOnClickListener { map.setTraffic(!map.traffic) }
        binding.btnPlanningMapFit.setOnClickListener { map.fitRoute() }
        binding.btnAccount.setOnClickListener { (activity as? MainActivity)?.showAccount() }
        binding.btnSavedList.setOnClickListener { (activity as? MainActivity)?.showTripList() }
        binding.btnViewTrips.setOnClickListener { (activity as? MainActivity)?.showTripList() }
        binding.btnExampleSea.setOnClickListener { example("想去海边玩半天，步行少一点。") }
        binding.btnExampleFamily.setOnClickListener { example("带家人慢慢逛，预算每人100元。") }
        binding.etMessage.doAfterTextChanged { repository?.setInput(it?.toString().orEmpty()) }
        binding.btnSend.setOnClickListener { perform { it.sendMessage(binding.etMessage.text.toString()) } }
        binding.btnGenerate.setOnClickListener { perform { it.generate() } }
        binding.btnConditionDetails.setOnClickListener {
            conditionsExpanded = !conditionsExpanded
            if (conditionsExpanded) conditionsReviewed = true
            render()
        }
        binding.btnPlanNotices.setOnClickListener {
            noticesExpanded = !noticesExpanded
            render()
        }
        binding.btnRetry.setOnClickListener { perform { it.retry() } }
        binding.btnAdopt.setOnClickListener { perform { it.adopt() } }
        binding.btnUndo.setOnClickListener { perform { it.undo() } }
        binding.btnSave.setOnClickListener { perform { it.save() } }
        binding.btnConfirmSave.setOnClickListener { perform { it.acceptSaveReview() } }
        binding.btnDismissComparison.setOnClickListener { repository?.dismissPreview(); render() }
        binding.btnDismissReview.setOnClickListener { repository?.dismissReview(); render() }
        binding.btnNew.setOnClickListener {
            showDialog(AlertDialog.Builder(requireContext()).setTitle("开始一次新的旅行")
                .setMessage("新旅行会使用新的条件和对话，已保存行程继续保留。当前未保存路线会被清除。")
                .setPositiveButton("新建旅行") { _, _ -> perform { it.newPlanning() } }.setNegativeButton("继续当前旅行", null).create())
        }
        viewLifecycleOwner.lifecycleScope.launch {
            viewLifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED) {
                prefs.sessionEpoch.collect {
                    // Hidden root tabs remain STARTED: release their old SDK
                    // immediately, while draft loading still waits for resume.
                    if (_binding != null && repository?.session?.let(prefs::isCurrent) != true) {
                        binding.planningMap.clear(); mapConfigured = false; mapPlan = null; savedMapState = null
                    }
                    if (viewLifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) ensureSession()
                }
            }
        }
    }
    private fun ensureSession() {
        val active = prefs.session()
        if (active == null || repository?.session?.scope != active.scope || repository?.session?.epoch != active.epoch) {
            operation?.cancel(); dialog?.dismiss(); uiBusy = false
            geometryJob?.cancel(); geometryBase=null; geometryLegs=emptyList(); geometryChanges=emptyMap(); geometryRefresher=null; geometryFetching=false
            conditionsExpanded = false
            conditionsReviewed = false
            noticesExpanded = false
            binding.planningMap.clear(); mapConfigured = false; mapPlan = null; savedMapState = null
            memory.repository = active?.let { captured -> PlanningRepository(ApiClient.createPlanningService(captured), captured) { prefs.isCurrent(captured) } }
            binding.etMessage.setText("")
        }
        render()
        if (active != null && repository?.state?.draft == null && operation?.isActive != true) perform { it.loadDraft() }
    }
    override fun onDestroyView() {
        operation?.cancel(); dialog?.dismiss(); dialog = null
        geometryJob?.cancel(); geometryBase=null; geometryLegs=emptyList(); geometryChanges=emptyMap(); geometryRefresher=null; geometryFetching=false
        binding.planningMap.onDestroy(); mapConfigured = false; mapPlan = null; savedMapState = null
        _binding = null; uiBusy = false; conditionsExpanded = false; conditionsReviewed = false; noticesExpanded = false
        super.onDestroyView()
    }
    override fun onResume() {
        super.onResume()
        if (_binding != null && ::memory.isInitialized) { ensureSession(); binding.planningMap.onResume() }
    }
    override fun onPause() { _binding?.planningMap?.onPause(); super.onPause() }
    override fun onSaveInstanceState(outState: Bundle) {
        _binding?.planningMap?.saveMapState()?.let { outState.putBundle("planning_map_state",it) }
        super.onSaveInstanceState(outState)
    }
    private fun perform(action: suspend (PlanningRepository) -> PlanningOutcome<*>) {
        val current = repository ?: run { (activity as? MainActivity)?.showAccount(); return }
        if (!prefs.isCurrent(current.session) || operation?.isActive == true) return
        uiBusy = true; render()
        operation = viewLifecycleOwner.lifecycleScope.launch {
            val before = current.state
            var result: PlanningOutcome<*>? = null
            try { result = action(current) }
            catch (cancelled: CancellationException) { throw cancelled }
            finally {
                if (repository === current && _binding != null && prefs.isCurrent(current.session)) {
                    if (before.draft != null && before.draft?.journeyId != current.state.draft?.journeyId) {
                        conditionsExpanded = false; conditionsReviewed = false; noticesExpanded = false
                    }
                    if (before.plan !== current.state.plan) noticesExpanded = false
                    uiBusy = false; render()
                    if (result is PlanningOutcome.Data<*>) scrollResultIntoView(current, before)
                }
            }
        }
    }
    private fun scrollResultIntoView(current: PlanningRepository, before: PlanningState) {
        val after = current.state
        val target = when {
            after.saved != null && after.saved !== before.saved -> binding.savedCard
            after.review != null && after.review !== before.review -> binding.reviewCard
            after.preview != null && after.preview !== before.preview -> binding.comparisonCard
            after.plan != null && after.plan !== before.plan -> binding.planCard
            before.draft != null && before.condition?.preference != after.condition?.preference -> binding.conditionCard
            else -> return
        }
        binding.planningScroll.post {
            if (_binding != null && repository === current && prefs.isCurrent(current.session) && target.visibility == View.VISIBLE) {
                binding.planningScroll.smoothScrollTo(0, target.top)
            }
        }
    }
    private fun example(text: String) {
        repository?.setInput(text)
        binding.etMessage.setText(text)
        binding.etMessage.requestFocus()
        if (repository == null) toast("可以先看看示例，登录后发送需求")
    }
    private fun visible(view: View, value: Boolean) { view.visibility = if (value) View.VISIBLE else View.GONE }
    private fun render() {
        if (_binding == null) return
        val state = repository?.state ?: PlanningState()
        val loggedIn = repository != null && prefs.isCurrent(requireNotNull(repository).session)
        val busy = uiBusy || state.busy != null
        val enabled = loggedIn && !busy && !state.uncertain
        val hasMessages = !state.draft?.messages.isNullOrEmpty()
        // Field edits need not create messages. A persisted revision also records
        // explicit choices that equal blank defaults, such as no pet / empty lists.
        val hasConditionInput = state.condition?.preference?.let { p ->
            listOf(p.tripDate, p.departTime, p.origin, p.destination, p.budgetScope).any { !it.isNullOrBlank() } ||
                listOf(p.durationLimit, p.budgetAmount, p.partySize, p.walkLimit).any { it != null } ||
                p.mustVisit.isNotEmpty() || p.avoidVisit.isNotEmpty() || p.petNeed || p.fieldNotes.isNotEmpty() ||
                !p.unresolvedPlaces?.mustVisit.isNullOrEmpty() || !p.unresolvedPlaces?.avoidVisit.isNullOrEmpty() ||
                p.allowedModes?.toSet()?.let { it != TravelModes.defaults.toSet() } == true ||
                p.status == "CONFIRMED" ||
                p.createdAt.isNotBlank() && p.updatedAt.isNotBlank() && p.createdAt != p.updatedAt
        } == true
        val stage = when {
            state.plan != null && !state.needsRegeneration -> 3
            state.condition != null && (conditionsReviewed || conditionsExpanded || hasConditionInput || hasMessages ||
                state.plan != null && state.needsRegeneration) -> 2
            else -> 1
        }
        listOf(binding.tvStageIdea, binding.tvStageConditions, binding.tvStageRoute).forEachIndexed { index, label ->
            val active = index + 1 == stage
            label.setBackgroundResource(if (active) R.drawable.bg_sea_badge else R.drawable.bg_stage_idle)
            label.setTextColor(color(if (active) R.color.brand_dark else R.color.ink_secondary))
        }
        binding.tvStageIdea.text = when {
            stage > 1 && hasMessages -> "1 · 想法已记录，可继续补充"
            stage > 1 -> "1 · 可继续补充旅行想法"
            else -> "1 · 说说想法"
        }
        binding.tvStageConditions.text = if (stage == 3) "2 · 条件已核对，可展开修改" else "2 · 核对条件"
        binding.tvStageRoute.text = if (state.saved != null) "3 · 行程已保存，准备出发" else "3 · 看路线，准备出发"
        binding.tvStageHint.text = when {
            state.uncertain -> "先确认本次操作结果，再继续下一步。"
            state.review != null -> "交通参考有变化，请核对下方内容后确认保存。"
            state.preview != null -> "正在比较调整；采用后才会更新当前路线。"
            state.needsRegeneration && (state.plan != null || hasConditionInput &&
                state.condition?.missing?.isEmpty() == true && state.condition?.conflicts?.isEmpty() == true) ->
                "当前条件需要核对，请生成与条件一致的路线。"
            state.saved != null -> "已保存的安排可在行程页查看和继续游览。"
            stage == 3 -> "查看每站时间与交通，再决定是否调整和保存。"
            stage == 2 -> if (conditionsExpanded) "按分组核对出行时间、预算交通和偏好，再确认生成。" else "展开分组编辑，补齐出行时间、预算交通和偏好。"
            else -> "从下方输入想法，问途会帮你整理旅行条件。"
        }
        visible(binding.welcomeCard, !loggedIn || stage == 1)
        visible(binding.btnAccount, !loggedIn || state.error?.code == 1002)
        binding.btnAccount.text = if (state.error?.code == 1002) "重新登录后继续" else "登录后开始规划"
        visible(binding.planningProgress, busy)
        binding.btnNew.isEnabled = enabled && state.draft != null
        binding.btnSend.isEnabled = enabled && state.draft != null
        binding.etMessage.isEnabled = !busy && !state.uncertain
        binding.btnExampleSea.isEnabled = !busy && !state.uncertain
        binding.btnExampleFamily.isEnabled = !busy && !state.uncertain
        if (binding.etMessage.text.toString() != state.input && loggedIn) binding.etMessage.setText(state.input)
        binding.tvStatus.text = when {
            busy -> state.busy ?: "正在处理，请稍候…"
            state.error != null -> state.error.message + when {
                state.conditionUncertain -> "\n重新读取条件和对话，确认已经记录的内容后继续。"
                state.uncertain -> "\n本次结果尚未确认。请用原请求重试，避免重复操作。"
                state.versionConflict -> "\n请先查看已保存行程，再重新生成以核对保存基准。"
                else -> ""
            }
            !loggedIn -> "登录后，问途会为你保存旅行条件和对话。"
            else -> state.notice ?: "修改摘要或继续说说想法，核对后生成路线。"
        }
        visible(binding.btnRetry, loggedIn && state.error != null && !busy && !state.versionConflict)
        binding.btnRetry.text = when {
            state.conditionUncertain -> "重新读取条件与对话"
            state.uncertain -> "确认结果 · 重试原请求"
            state.pending is PendingPlanningOperation.Generate -> "重试生成路线"
            state.pending is PendingPlanningOperation.Preview -> "重试比较调整"
            else -> "重试读取"
        }
        renderMessages(state)
        visible(binding.conditionCard, state.condition != null)
        state.condition?.let { view ->
            binding.tvDraftTitle.text = state.draft?.title?.takeIf { it.isNotBlank() }?.let { "核对条件 · $it" } ?: "核对这次旅行的条件"
            val p = view.preference
            binding.tvConditionSummary.text = buildList {
                add("${p.tripDate ?: "日期待补充"} · ${p.departTime ?: "时间待补充"} · ${p.partySize?.let { "$it 人" } ?: "人数待补充"}")
                add("${placeName(p.origin)} → ${placeName(p.destination)}")
                add("预算 ${p.budgetAmount?.let { "$it 元" } ?: "待补充"}${when (p.budgetScope) { "PER_PERSON" -> "/人"; "PER_GROUP" -> "/组"; else -> "" }} · ${p.durationLimit?.let { "$it 分钟" } ?: "时长待补充"}")
                add("${p.allowedModes.orEmpty().joinToString("、", transform = ::mode).ifBlank { "交通待补充" }} · ${p.walkLimit?.let { "步行上限 $it 米" } ?: "步行上限待补充"}")
                if (p.mustVisit.isNotEmpty()) add("必去：${p.mustVisit.joinToString("、") { placeName(it) }}")
                if (p.avoidVisit.isNotEmpty()) add("不去：${p.avoidVisit.joinToString("、") { placeName(it) }}")
                if (p.petNeed) add("携带宠物")
            }.joinToString("\n")
            binding.tvConditionHelp.text = buildList {
                add(if (view.preference.status == "CONFIRMED") "条件已确认；修改后需要重新生成。" else "点击修改核对每项条件，再确认生成。")
                if (view.missing.isNotEmpty()) add("待补充：${view.missing.joinToString("、") { fieldName(it) }}")
                addAll(view.conflicts.map { it.message })
                addAll(view.preference.fieldNotes.values)
                view.preference.unresolvedPlaces?.let { unresolved ->
                    if (unresolved.mustVisit.isNotEmpty()) add("必去地点待匹配：${unresolved.mustVisit.joinToString("、")}")
                    if (unresolved.avoidVisit.isNotEmpty()) add("不去地点待匹配：${unresolved.avoidVisit.joinToString("、")}")
                }
            }.joinToString("\n")
            renderConditions(view.preference, enabled)
        }
        visible(binding.conditionsContainer, conditionsExpanded)
        binding.btnConditionDetails.text = if (conditionsExpanded) "收起分组编辑" else "按出行时间、预算交通和偏好编辑"
        binding.btnConditionDetails.isEnabled = !busy
        binding.btnGenerate.isEnabled = enabled && state.condition?.missing?.isEmpty() == true && state.condition?.conflicts?.isEmpty() == true
        binding.btnGenerate.text = if (state.plan != null) "重新生成路线" else "确认条件并生成路线"
        visible(binding.planCard, state.plan != null)
        if (state.plan == null && (mapConfigured || mapPlan != null)) {
            binding.planningMap.clear(); mapConfigured = false; mapPlan = null; savedMapState = null
        }
        state.plan?.let { plan ->
            prepareGeometry(plan)
            val display = if (geometryBase === plan) plan.copy(legs=geometryLegs) else plan
            binding.tvPlanStatus.text = when (plan.status) {
                "OK" -> "为你安排的路线"
                "TIMEOUT_WITH_CANDIDATE" -> "可用的候选路线"
                "TIMEOUT_NO_CANDIDATE" -> "还需要一点时间"
                else -> "暂时没有满足条件的路线"
            }
            if (geometryFetching) binding.tvPlanStatus.append(" · 正在补查道路路线")
            else if (geometryChanges.isNotEmpty()) binding.tvPlanStatus.append(" · 已查询待比较")
            binding.tvPlanSummary.text = summary(plan)
            binding.tvEndpoints.text = "出发：${plan.origin?.name ?: "待确定"}\n结束：${plan.destination?.name ?: "待确定"}"
            if (!mapConfigured) {
                mapConfigured = true
                binding.planningMap.configure(prefs.onlineMapConsent,savedMapState); savedMapState = null
            }
            binding.planningMap.setRoute(mapSpots(display,state.attractions),display.legs,refit = mapPlan != null && mapPlan !== plan)
            mapPlan = plan
            renderMapControls()
            renderActivities(display, enabled && !state.needsRegeneration && state.review == null)
            // Hard violations determine feasibility. Uncertainties and ESTIMATED notices
            // remain informational; the repository's canSave guard is authoritative.
            val blockers = buildList {
                if (!plan.routeComplete) add("路线信息尚不完整，请重新生成或调整条件。")
                addAll(plan.validation.violations.map { it.message })
                if (!plan.validation.passed && plan.validation.violations.isEmpty()) add("路线未通过条件校验，请调整条件后重新生成。")
                if (plan.status !in listOf("OK", "TIMEOUT_WITH_CANDIDATE")) add("目前没有可保存的候选路线，请调整条件或重试生成。")
                if (plan.origin?.attractionId.isNullOrBlank() || plan.destination?.attractionId.isNullOrBlank()) add("起点或终点尚未匹配到景点资料，请核对出发和结束地点。")
                if (!plan.validation.passed) addAll(plan.adjustments)
            }.filter { it.isNotBlank() }.distinct()
            binding.tvPlanBlockers.text = blockers.joinToString("\n")
            visible(binding.tvPlanBlockers, blockers.isNotEmpty())
            val notices = warnings(plan).filter { it !in blockers }
            binding.tvPlanWarnings.text = notices.joinToString("\n\n")
            binding.btnPlanNotices.text = if (noticesExpanded) "收起出行提示（${notices.size} 项）" else "展开出行提示（${notices.size} 项）"
            visible(binding.btnPlanNotices, notices.isNotEmpty())
            visible(binding.tvPlanWarnings, noticesExpanded && notices.isNotEmpty())
        }
        visible(binding.btnUndo, state.undoToken != null)
        binding.btnUndo.isEnabled = enabled && !state.needsRegeneration && state.review == null
        binding.btnSave.isEnabled = state.canSave && !busy && state.preview == null && !geometryFetching
        binding.btnSave.text = if (state.saved != null) "行程已保存" else if (state.needsRegeneration) "条件已变化，请重新生成" else "保存这次行程"
        visible(binding.comparisonCard, state.preview != null)
        state.preview?.let {
            binding.tvComparison.text = "当前路线\n${summary(it.before)}\n${routeNames(it.before)}\n\n调整后\n${summary(it.after)}\n${routeNames(it.after)}\n\n" +
                (it.changes + warnings(it.after)).joinToString("\n")
            binding.btnAdopt.isEnabled = enabled && it.after.validation.passed && it.after.activities.isNotEmpty() && !it.proposalToken.isNullOrBlank()
        }
        binding.btnDismissComparison.isEnabled = enabled
        visible(binding.reviewCard, state.review != null)
        state.review?.let {
            binding.tvReview.text = "${it.changes.joinToString("\n")}\n\n原路线\n${state.plan?.let(::summary).orEmpty()}\n\n最新核对\n${it.refreshedPlan?.let(::summary).orEmpty()}\n${it.refreshedPlan?.let(::routeNames).orEmpty()}\n" +
                it.refreshedPlan?.let(::warnings).orEmpty().joinToString("\n")
            binding.btnConfirmSave.isEnabled = enabled && it.canSave && !it.reviewToken.isNullOrBlank()
        }
        binding.btnDismissReview.isEnabled = enabled
        visible(binding.savedCard, state.saved != null)
        state.saved?.let { binding.tvSaved.text = "这次旅行已保存（修订 ${it.versionNo}）。\n${it.warnings.joinToString("\n")}" }
    }
    private fun renderMessages(state: PlanningState) {
        binding.messagesContainer.removeAllViews()
        state.draft?.messages.orEmpty().forEach { message ->
            binding.messagesContainer.addView(text("${if (message.role == "user") "你" else "问途"}\n${message.text}", 15f).apply {
                setPadding(dp(16), dp(12), dp(16), dp(12))
                setBackgroundColor(color(if (message.role == "user") R.color.sea_soft else android.R.color.white))
                layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8); marginStart = if (message.role == "user") dp(24) else 0; marginEnd = if (message.role == "user") 0 else dp(24) }
            })
        }
    }
    private fun renderConditions(p: PreferenceDto, enabled: Boolean) {
        val values: List<Pair<String, String>> = listOf(
            "tripDate" to (p.tripDate ?: "待补充"), "departTime" to (p.departTime ?: "待补充"),
            "durationLimit" to (p.durationLimit?.let { "$it 分钟" } ?: "待补充"),
            "origin" to placeName(p.origin), "destination" to placeName(p.destination),
            "budgetAmount" to (p.budgetAmount?.let { "$it 元" } ?: "待补充"),
            "budgetScope" to when (p.budgetScope) { "PER_PERSON" -> "每人"; "PER_GROUP" -> "全组"; else -> "待补充" },
            "partySize" to (p.partySize?.let { "$it 人" } ?: "待补充"),
            "walkLimit" to (p.walkLimit?.let { "$it 米" } ?: "待补充"),
            "mustVisit" to p.mustVisit.joinToString("、") { placeName(it) }.ifBlank { "暂无" },
            "avoidVisit" to p.avoidVisit.joinToString("、") { placeName(it) }.ifBlank { "暂无" },
            "allowedModes" to p.allowedModes.orEmpty().joinToString("、", transform = ::mode).ifBlank { "待补充" },
            "petNeed" to if (p.petNeed) "带宠物" else "不带宠物")
        binding.conditionsContainer.removeAllViews()
        val groups = listOf(
            "出行时间与地点" to listOf("tripDate", "departTime", "durationLimit", "origin", "destination"),
            "预算与交通" to listOf("budgetAmount", "budgetScope", "partySize", "allowedModes", "walkLimit"),
            "偏好与同行要求" to listOf("mustVisit", "avoidVisit", "petNeed")
        )
        groups.forEach { (title, fields) ->
            binding.conditionsContainer.addView(text(title, 16f).apply {
                setTextColor(color(R.color.brand_dark))
                setTypeface(typeface, android.graphics.Typeface.BOLD)
                setPadding(0, dp(20), 0, dp(8))
            })
            fields.forEach { field ->
                val value = values.first { it.first == field }.second
                binding.conditionsContainer.addView(button("${fieldName(field)}\n$value") { editField(field, p) }.apply {
                    isEnabled = enabled
                    gravity = Gravity.START or Gravity.CENTER_VERTICAL
                    textSize = 14f
                    contentDescription = "修改${fieldName(field)}，当前$value"
                    layoutParams = LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4) }
                })
            }
        }
    }
    private fun editField(field: String, p: PreferenceDto) {
        val captured = repository ?: return
        fun submit(value: Any?) { if (repository === captured && prefs.isCurrent(captured.session)) perform { it.editField(field, value) } }
        when (field) {
            "tripDate" -> {
                val initial = Calendar.getInstance()
                val parser = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { isLenient = false }
                p.tripDate?.takeIf { it.matches(Regex("\\d{4}-\\d{2}-\\d{2}")) }?.let { value ->
                    val position = ParsePosition(0)
                    parser.parse(value, position)?.takeIf { position.index == value.length }?.let { initial.time = it }
                }
                showDialog(DatePickerDialog(requireContext(), { _, year, month, day ->
                    submit(String.format(Locale.ROOT, "%04d-%02d-%02d", year, month + 1, day))
                }, initial.get(Calendar.YEAR), initial.get(Calendar.MONTH), initial.get(Calendar.DAY_OF_MONTH)))
            }
            "departTime" -> {
                val initial = Calendar.getInstance()
                val parts = p.departTime?.takeIf { it.matches(Regex("\\d{2}:\\d{2}")) }?.split(":")
                val hour = parts?.get(0)?.toIntOrNull()?.takeIf { it in 0..23 } ?: initial.get(Calendar.HOUR_OF_DAY)
                val minute = parts?.get(1)?.toIntOrNull()?.takeIf { it in 0..59 } ?: initial.get(Calendar.MINUTE)
                showDialog(TimePickerDialog(requireContext(), { _, selectedHour, selectedMinute ->
                    submit(String.format(Locale.ROOT, "%02d:%02d", selectedHour, selectedMinute))
                }, hour, minute, true))
            }
            "budgetScope" -> showDialog(AlertDialog.Builder(requireContext()).setTitle("预算口径").setItems(arrayOf("每人预算", "全组预算")) { _, i -> submit(if (i == 0) "PER_PERSON" else "PER_GROUP") }.setNegativeButton("取消", null).create())
            "petNeed" -> showDialog(AlertDialog.Builder(requireContext()).setTitle("携带宠物").setItems(arrayOf("不带宠物", "带宠物")) { _, i -> submit(i == 1) }.setNegativeButton("取消", null).create())
            "allowedModes" -> {
                val modes = TravelModes.details.map { it.value }; val selected = modes.map { it in p.allowedModes.orEmpty() }.toBooleanArray()
                val alert = AlertDialog.Builder(requireContext()).setTitle("可接受的交通方式，可多选").setMultiChoiceItems(TravelModes.details.map { "${it.label} · ${it.scenario}" }.toTypedArray(), selected) { _, i, checked -> selected[i] = checked }
                    .setPositiveButton("更新", null).setNegativeButton("取消", null).create()
                showDialog(alert); alert.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val values = modes.filterIndexed { i, _ -> selected[i] }
                    if (values.isEmpty()) toast("至少选择一种交通方式") else { alert.dismiss(); submit(values) }
                }
            }
            "mustVisit", "avoidVisit", "origin", "destination" -> choosePlaces(field, p, ::submit)
            else -> {
                val old: Any? = when (field) { "durationLimit" -> p.durationLimit; "budgetAmount" -> p.budgetAmount; "partySize" -> p.partySize; "walkLimit" -> p.walkLimit; else -> null }
                val numeric = field in listOf("durationLimit", "budgetAmount", "partySize", "walkLimit")
                val input = EditText(requireContext()).apply { setText(old?.toString().orEmpty()); inputType = if (numeric) InputType.TYPE_CLASS_NUMBER else InputType.TYPE_CLASS_TEXT; hint = fieldName(field); setPadding(dp(20), dp(12), dp(20), dp(12)); isSaveEnabled = false }
                val alert = AlertDialog.Builder(requireContext()).setTitle("修改${fieldName(field)}").setView(input).setPositiveButton("更新", null).setNegativeButton("取消", null).create()
                showDialog(alert); alert.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener {
                    val value = input.text.toString().trim()
                    val number = value.toIntOrNull()
                    if (value.isBlank() || numeric && (number == null || number < 0 || number == 0 && field != "budgetAmount")) { input.error = "请输入有效${fieldName(field)}"; return@setOnClickListener }
                    alert.dismiss(); submit(if (numeric) number else value)
                }
            }
        }
    }
    private fun choosePlaces(field: String, p: PreferenceDto, submit: (Any?) -> Unit) {
        val places = repository?.state?.attractions.orEmpty()
        if (places.isEmpty()) { toast("景点资料尚未读到，请先重试读取"); return }
        if (field == "origin" || field == "destination") {
            showDialog(AlertDialog.Builder(requireContext()).setTitle("选择${fieldName(field)}").setItems(places.map { it.name }.toTypedArray()) { _, i -> submit(places[i].attractionId) }.setNegativeButton("取消", null).create())
        } else {
            val original = if (field == "mustVisit") p.mustVisit else p.avoidVisit
            val selected = places.map { it.attractionId in original }.toBooleanArray()
            showDialog(AlertDialog.Builder(requireContext()).setTitle("选择${fieldName(field)}，可留空")
                .setMultiChoiceItems(places.map { it.name }.toTypedArray(), selected) { _, i, checked -> selected[i] = checked }
                .setPositiveButton("更新") { _, _ -> submit(places.filterIndexed { i, _ -> selected[i] }.map { it.attractionId }) }.setNegativeButton("取消", null).create())
        }
    }
    private fun renderActivities(plan: ItineraryDto, enabled: Boolean) {
        binding.activitiesContainer.removeAllViews()
        plan.activities.sortedBy { it.seq }.forEach { item ->
            val leg = plan.legs.firstOrNull { it.to.attractionId == item.attractionId }
            val row = ItemPlanningStopBinding.inflate(layoutInflater, binding.activitiesContainer, false)
            val name = item.attractionName.ifBlank { placeName(item.attractionId) }
            row.tvSequence.text = item.seq.toString()
            row.tvStopName.text = name
            row.tvStopTime.text = "${TimeFormat.isoToLocalHm(item.plannedArrive, plan.timeZone) ?: "到达待定"} → ${TimeFormat.isoToLocalHm(item.plannedLeave, plan.timeZone) ?: "离开待定"}\n停留 ${item.stayDurationMin} 分钟" +
                if (item.waitMinutes > 0) " · 等待开放 ${item.waitMinutes} 分钟" else ""
            val seconds = leg?.seconds ?: item.legRouteTime
            row.tvStopTransport.text = "${leg?.from?.name?.let { "从$it · " }.orEmpty()}${mode(leg?.mode ?: item.legMode)}约 ${(seconds + 59) / 60} 分钟\n${if (leg?.source == "amap" || item.legSource == "amap") "在线交通参考" else "自有估算"}\n${leg?.let { RouteDetails.geometryStatus(it) }.orEmpty()} · 点击查看此段"
            row.tvStopTransport.setOnClickListener { leg?.let { showRouteLeg(it,enabled) } }
            row.btnStopEdit.text = if (enabled) "调整此站 · 查看安排原因" else "查看安排原因"
            row.btnStopEdit.contentDescription = "${name}，${row.btnStopEdit.text}"
            row.btnStopEdit.setOnClickListener {
                val captured = repository ?: return@setOnClickListener
                if (!prefs.isCurrent(captured.session)) return@setOnClickListener
                fun showReason() = showDialog(AlertDialog.Builder(requireContext()).setTitle("为什么安排$name")
                    .setMessage(item.reason.ifBlank { "当前方案未提供此站的安排原因。" }).setPositiveButton("关闭", null).create())
                if (!enabled) showReason()
                else showDialog(AlertDialog.Builder(requireContext()).setTitle(name)
                    .setItems(arrayOf("查看安排原因", "替换此站，先比较", "移除此站，先比较")) { _, index ->
                        if (repository !== captured || !prefs.isCurrent(captured.session)) return@setItems
                        when (index) {
                            0 -> showReason()
                            1 -> replace(item.attractionId, plan)
                            2 -> perform { it.preview(RecomputeOverrides(addAvoid = listOf(item.attractionId), removeMust = listOf(item.attractionId))) }
                        }
                    }.setNegativeButton("取消", null).create())
            }
            binding.activitiesContainer.addView(row.root)
        }
        plan.legs.lastOrNull()?.takeIf { it.to.attractionId == plan.destination?.attractionId }?.let { leg ->
            binding.activitiesContainer.addView(text("前往终点 · ${leg.to.name}\n${mode(leg.mode)}约 ${(leg.seconds + 59) / 60} 分钟 · ${if (leg.source == "amap") "在线交通参考" else "自有估算"}\n${RouteDetails.geometryStatus(leg)} · 点击查看末段", 14f).apply { setPadding(0, dp(12), 0, 0); setOnClickListener { showRouteLeg(leg,enabled) } })
        }
    }
    private fun replace(from: String, plan: ItineraryDto) {
        val candidates = repository?.state?.attractions.orEmpty().filter { a -> plan.activities.none { it.attractionId == a.attractionId } }
        if (candidates.isEmpty()) { toast("暂无其他景点可替换"); return }
        val current = repository
        showDialog(AlertDialog.Builder(requireContext()).setTitle("选择替换景点，先比较再采用").setItems(candidates.map { it.name }.toTypedArray()) { _, i ->
            if (repository === current) perform { it.preview(RecomputeOverrides(replace = ReplaceAttractionDto(from, candidates[i].attractionId))) }
        }.setNegativeButton("取消", null).create())
    }
    private fun mapSpots(plan: ItineraryDto, attractions: List<AttractionDto>): List<Spot> = buildList {
        fun point(name: String, id: String, seq: Int, coord: CoordinateDto) = Spot("planning-$seq-$id", seq, id, name, coord.lat, coord.lng,
            0.0, 0, null, null, 0, 0, "WALK", "", "", "", true, "")
        fun valid(coord: CoordinateDto?) = coord?.takeIf { MapRouteGeometry.valid(MapPoint(it.lat,it.lng)) }
        plan.origin?.let {
            val coord = valid(plan.legs.minByOrNull { leg -> leg.seq }?.from?.coord) ?: it.coord
            add(point("出发：${it.name}",it.attractionId.orEmpty(),0,coord))
        }
        plan.activities.sortedBy { it.seq }.forEach { activity ->
            val attraction = attractions.firstOrNull { it.attractionId == activity.attractionId }
            val coord = valid(plan.legs.firstOrNull { it.to.attractionId == activity.attractionId }?.to?.coord)
                ?: valid(plan.legs.firstOrNull { it.from.attractionId == activity.attractionId }?.from?.coord)
                ?: attraction?.let { CoordinateDto(it.lat,it.lng) } ?: CoordinateDto()
            add(point(activity.attractionName.ifBlank { attraction?.name ?: activity.attractionId },activity.attractionId,activity.seq,coord))
        }
        plan.destination?.let {
            val coord = valid(plan.legs.maxByOrNull { leg -> leg.seq }?.to?.coord) ?: it.coord
            add(point("结束：${it.name}",it.attractionId.orEmpty(),(plan.activities.maxOfOrNull { a -> a.seq } ?: 0)+1,coord))
        }
    }
    private fun renderMapControls() {
        val map = binding.planningMap
        binding.btnPlanningMapNormal.text = if (!map.satellite) "普通地图 · 已选" else "切换普通地图"
        binding.btnPlanningMapSatellite.text = if (map.satellite) "卫星地图 · 已选" else "切换卫星地图"
        binding.btnPlanningMapTraffic.text = if (map.traffic) "实时交通已开启 · 点击关闭" else "实时交通已关闭 · 点击开启"
        listOf(binding.btnPlanningMapNormal,binding.btnPlanningMapSatellite,binding.btnPlanningMapTraffic,binding.btnPlanningMapFit).forEach { it.isEnabled = map.onlineEnabled }
    }
    private fun enableMap() {
        val captured = repository ?: return
        if (!prefs.isCurrent(captured.session) || captured.state.plan == null) return
        fun enable() {
            if (_binding != null && repository === captured && prefs.isCurrent(captured.session) && captured.state.plan != null) {
                prefs.onlineMapConsent = true; binding.planningMap.configure(true); renderMapControls()
            }
        }
        if (prefs.onlineMapConsent) enable()
        else showDialog(AlertDialog.Builder(requireContext()).setTitle("启用高德在线地图")
            .setMessage("启用后，高德地图 SDK 会联网加载底图并按其隐私政策处理设备与网络信息。拒绝后仍可使用本地景点示意、手动到达和讲解。")
            .setPositiveButton("同意并启用") { _,_ -> enable() }
            .setNeutralButton("查看隐私政策") { _,_ ->
                try { startActivity(Intent(Intent.ACTION_VIEW,Uri.parse("https://lbs.amap.com/pages/privacy/"))) }
                catch (_: ActivityNotFoundException) { toast("没有可打开网页的浏览器") }
            }.setNegativeButton("暂不启用",null).create())
    }
    private fun summary(plan: ItineraryDto): String = with(plan.summary) {
        "${plan.activities.size} 站 · $totalMinutes 分钟\n" +
            (if (feeComplete) "预计 ${decimal(totalFee)} 元" else "已知费用 ${decimal(totalFee)} 元，部分费用待核实") + " · " +
            (if (walkComplete == true) "步行 $walkMeters 米" else "已知步行 $walkMeters 米，距离待核实")
    }
    private fun warnings(plan: ItineraryDto): List<String> = buildList {
        if (plan.estimated) add("交通包含估算，出行前请核实。")
        if (!plan.routeComplete) add("路线信息尚不完整，请重新生成或调整条件。")
        addAll(plan.warnings); addAll(plan.adjustments); addAll(plan.validation.violations.map { it.message }); addAll(plan.validation.uncertainties.map { it.message })
        plan.activities.forEach { item -> addAll(item.notices.map { "${item.attractionName}：$it" }) }
        plan.legs.forEach { leg -> addAll(leg.warnings.map { "${leg.from.name} → ${leg.to.name}：$it" }) }
        addAll(plan.explanations.filter { !it.included }.map { "${it.name}：${it.reason}" })
    }.filter { it.isNotBlank() }.distinct()
    private fun routeNames(plan: ItineraryDto) = plan.activities.sortedBy { it.seq }.joinToString(" → ") { it.attractionName.ifBlank { placeName(it.attractionId) } }
    private fun placeName(id: String?) = id?.let { value -> repository?.state?.attractions?.firstOrNull { it.attractionId == value }?.name ?: value } ?: "待补充"
    private fun fieldName(field: String) = mapOf("tripDate" to "出行日期", "departTime" to "出发时间", "durationLimit" to "可用时长", "origin" to "出发地点", "destination" to "结束地点", "budgetAmount" to "预算金额", "budgetScope" to "预算口径", "partySize" to "同行人数", "walkLimit" to "步行上限", "mustVisit" to "必去景点", "avoidVisit" to "不去景点", "allowedModes" to "交通方式", "petNeed" to "宠物同行")[field] ?: field
    private fun mode(value: String) = TravelModes.label(value)
    private fun prepareGeometry(plan: ItineraryDto) {
        if (geometryBase === plan) return
        val captured=repository ?: return
        geometryJob?.cancel(); geometryBase=plan; geometryLegs=plan.legs; geometryChanges=emptyMap()
        geometryFetching=false
        val generation=captured.repairGeneration
        val expectedReceipt=plan.planReceipt ?: return
        val refresher=captured.routeGeometryRefresher({ body ->
            val response=ApiClient.createMapService(captured.session).route(body)
            response.data?.takeIf { response.code == 0 } ?: throw RouteGeometryQueryException("NO_RESULT")
        },onDegraded={ seq,reason -> Log.w("AskWayRoute","leg=$seq reason=$reason") }).also { geometryRefresher=it }
        if (!refresher.hasPending(plan.legs)) return
        geometryFetching=true
        geometryJob=viewLifecycleOwner.lifecycleScope.launch {
            try {
                val result=refresher.refresh(plan.legs,captured.state.condition?.preference?.tripDate,captured.state.condition?.preference?.departTime)
                if (_binding == null || repository !== captured || !prefs.isCurrent(captured.session) || captured.state.plan !== plan || geometryBase !== plan || captured.repairGeneration != generation) return@launch
                geometryLegs=result.legs; geometryChanges=result.changed; render()
                // Initial generation may still be synchronizing its baseline. Never race that request.
                operation?.join()
                if (_binding != null && repository === captured && prefs.isCurrent(captured.session) && captured.state.plan === plan &&
                    geometryBase === plan && captured.repairGeneration == generation && result.quoteSelections.isNotEmpty() &&
                    captured.state.busy == null && captured.state.pending == null && captured.state.preview == null && captured.state.review == null && !captured.state.uncertain) {
                    perform { it.autoRepair(result.quoteSelections,expectedReceipt,generation) }
                    operation?.join()
                }
            } finally {
                if (_binding != null && repository === captured && geometryBase === plan) {
                    geometryFetching=false; render()
                }
            }
        }
    }
    private fun showRouteLeg(leg: TripLegDto,enabled: Boolean) {
        val captured=repository ?: return
        if (!prefs.isCurrent(captured.session)) return
        val queried=geometryChanges[leg.seq]
        val candidates=(queried?.let { listOf(it.asAlternative())+it.alternatives.orEmpty() }.orEmpty() + leg.alternatives.orEmpty())
            .distinctBy { it.routeId }.take(3)
        val choose: ((RouteAlternativeDto) -> Unit)? = if (enabled) { alternative ->
            dialog?.dismiss()
            if (repository === captured && prefs.isCurrent(captured.session)) perform { it.preview(RecomputeOverrides(routeSelection=RouteSelectionDto(leg.seq,alternative.routeId))) }
        } else null
        showDialog(RouteLegDetailsDialog.create(requireContext(),leg,candidates=candidates,onSelect=choose,
            onStep={ index -> _binding?.planningMap?.highlightStep(leg.seq,index) }))
    }
    private fun decimal(value: Double) = String.format(Locale.CHINA, "%.1f", value)
    private fun text(value: String, size: Float) = TextView(requireContext()).apply { text = value; textSize = size; setTextColor(color(R.color.ink_primary)); setLineSpacing(dp(3).toFloat(), 1f) }
    private fun button(value: String, action: () -> Unit) = MaterialButton(requireContext(), null, com.google.android.material.R.attr.materialButtonOutlinedStyle).apply { text = value; minHeight = dp(48); minimumWidth = dp(64); setOnClickListener { action() } }
    private fun color(id: Int) = requireContext().getColor(id)
    private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()
    private fun showDialog(value: Dialog) { dialog?.dismiss(); dialog = value; value.show() }
    private fun toast(value: String) { context?.let { Toast.makeText(it, value, Toast.LENGTH_SHORT).show() } }
}
