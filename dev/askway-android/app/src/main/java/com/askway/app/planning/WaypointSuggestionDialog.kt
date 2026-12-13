package com.askway.app.planning

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import com.askway.app.ui.StaticSkeleton

import android.content.Context
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.askway.app.R
import com.google.android.material.button.MaterialButton
import java.util.Locale

fun waypointModeLabel(mode: String?): String = when(mode) {
    "MANUAL" -> "手动"; "AUTO" -> "自动建议"; "MIXED" -> "混合"; else -> "模式暂不支持"
}
fun waypointModeHelp(mode: String?): String = when(mode) {
    "MANUAL" -> "按你确认的路线点顺序出发，不自动请求建议。"
    "AUTO" -> "以起终点和现有路线点为固定锚点，查看最多 3 个建议；切换模式不删除或移动已有点。"
    "MIXED" -> "已有途经点都是固定锚点；建议明确显示插入哪个相邻区间，逐个查看调整后决定采用。"
    else -> "当前模式无法编辑或采用，请重新读取旅行条件。"
}
fun waypointSuggestionStatus(repository: PlanningRepository): String {
    val state=repository.waypointSuggestions
    val mode=repository.state.condition?.preference?.waypointMode
    val items=repository.visibleWaypointSuggestions()
    val status=when(state.status) {
        "LOADING" -> "正在查看建议，当前路线保持原样。"
        "IGNORED" -> "本组未接受建议已忽略，当前路线保留。再次点击“查看建议”才重新请求。"
        "REMOVED" -> "本组未接受建议已移除，当前路线保留。"
        "EXPIRED","STALE" -> "建议已失效，请重新查看。"
        "CANCELLED" -> "建议查询已取消，可再次查看。"
        "FAILED" -> state.error ?: "建议暂时不可用，请重新查看。"
        "ADOPTED" -> "已接受的地点成为普通路线点；如需移除或编辑停留，请使用路线点编辑，也可撤销上次调整。"
        "READY" -> if(items.isNotEmpty()) "${items.size} 个未接受建议。查看调整并采用后，才会更新当前路线。" else {
            val reasons=state.result?.reasons.orEmpty().map {when(it) {
                "LIMIT_REACHED" -> "途经点已达 5 个上限"
                "NO_CANDIDATE" -> "本次未找到可用自有候选"
                "CONSTRAINT_CONFLICT" -> "候选未通过当前条件校验"
                "TIMEOUT" -> "本次试排等待超时"
                else -> "本次暂无可用建议"
            }}
            (listOf("本次没有可采用的建议；当前路线保留。")+reasons).joinToString("\n")
        }
        else -> if(mode=="MANUAL") waypointModeHelp(mode) else "确认条件并生成可用路线后，可主动查看建议。"
    }
    return "${waypointModeLabel(mode)} · ${waypointModeHelp(mode)}\n$status"
}

/** Read-only cards present a side session; only the existing comparison flow can adopt a point. */
class WaypointSuggestionDialog(private val context: Context, private val repository: PlanningRepository,
    private val canPreview: () -> Boolean, private val query: () -> Unit,
    private val preview: (String) -> Unit, private val remove: (String) -> Unit, private val ignore: () -> Unit) {
    private val content=LinearLayout(context).apply {
        orientation=LinearLayout.VERTICAL;setPadding(dp(16),dp(8),dp(16),dp(16))
        setBackgroundColor(context.getColor(R.color.waypoint_background));isSaveEnabled=false
    }
    val dialog=AlertDialog.Builder(context).setTitle("途经点建议 · 采用后才加入路线")
        .setView(ScrollView(context).apply {isSaveEnabled=false;addView(content)})
        .setNegativeButton("关闭列表",null).create()
    init { dialog.setOnShowListener {dialog.getButton(-2).minHeight=dp(48);render()} }
    fun render() {
        content.removeAllViews()
        content.addView(label(waypointSuggestionStatus(repository)))
        if(repository.waypointSuggestions.busy && repository.visibleWaypointSuggestions().isEmpty())content.addView(StaticSkeleton(context))
        content.addView(button(if(repository.waypointSuggestions.busy) "正在查看建议…" else "查看建议",
            repository.canRequestWaypointSuggestions && !repository.waypointSuggestions.busy,query))
        val anchors=repository.state.condition?.preference?.routeStops.orEmpty()
        repository.visibleWaypointSuggestions().forEach { item ->
            val before=anchors.firstOrNull {it.stopId==item.afterStopId}?.name.orEmpty()
            val after=anchors.firstOrNull {it.stopId==item.beforeStopId}?.name.orEmpty()
            val delta=String.format(Locale.CHINA,"%+.1f",item.deltaMinutes)
            val card=LinearLayout(context).apply {orientation=LinearLayout.VERTICAL;setPadding(0,dp(12),0,dp(12));isSaveEnabled=false}
            card.addView(label(item.stop.name,TextRole.TITLE))
            card.addView(label("插入区间：$before → $after\n理由：${item.reason}"))
            card.addView(label("完整方案试排总时长变化：$delta 分钟${if(item.estimated) " · 估算" else ""}\n默认仅经过（停留 0 分钟） · 未核验\n"+
                item.warnings.orEmpty().joinToString("\n")))
            card.addView(button("查看调整",canPreview()) {preview(item.suggestionId)})
            card.addView(button("移除此建议",repository.canDismissWaypointSuggestions) {remove(item.suggestionId)})
            content.addView(card)
        }
        content.addView(button("忽略本组未接受建议",repository.canDismissWaypointSuggestions &&
            (repository.waypointSuggestions.busy || repository.waypointSuggestions.result!=null),ignore))
        content.addView(label("每个建议独立试排；逐个采用后旧建议组失效。原路线、必去与时间预算仍是约束。"))
    }
    fun show() {AppTypography.show(dialog);render()}
    fun dismiss()=dialog.dismiss()
    private fun label(value: String,role: TextRole=TextRole.BODY)=TextView(context).apply {
        text=value;AppTypography.apply(this,role);setTextColor(context.getColor(R.color.waypoint_ink));setLineSpacing(dp(3).toFloat(),1f)
        setPadding(0,dp(6),0,dp(6));isSaveEnabled=false
    }
    private fun button(value: String,enabled: Boolean,action: () -> Unit)=MaterialButton(context).apply {
        text=value;AppTypography.apply(this,TextRole.BODY);minHeight=dp(48);minimumHeight=dp(48);isEnabled=enabled;isSaveEnabled=false
        setOnClickListener {action()};layoutParams=LinearLayout.LayoutParams(-1,-2)
    }
    private fun dp(value: Int)=(value*context.resources.displayMetrics.density).toInt()
}
