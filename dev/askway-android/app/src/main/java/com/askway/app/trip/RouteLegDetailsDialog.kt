package com.askway.app.trip

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.content.Context
import android.view.Gravity
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.askway.app.data.dto.*
import com.google.android.material.button.MaterialButton

/** Original instructions remain separate from our distance/road captions. Nothing is persisted. */
object RouteLegDetailsDialog {
    fun create(context: Context, leg: TripLegDto, offline: Boolean = false,
        candidates: List<RouteAlternativeDto> = leg.alternatives.orEmpty(),
        onSelect: ((RouteAlternativeDto) -> Unit)? = null, onStep: ((Int) -> Unit)? = null): AlertDialog {
        val density=context.resources.displayMetrics.density
        fun dp(value: Int)=(value*density).toInt()
        val body=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(20),dp(12),dp(20),dp(16)); isSaveEnabled=false }
        fun caption(value: String,role: TextRole = TextRole.BODY) = TextView(context).apply {
            text=value; AppTypography.apply(this,role); setTextColor(context.getColor(com.askway.app.R.color.ink_primary)); setPadding(0,dp(8),0,dp(8)); isSaveEnabled=false
        }
        body.addView(caption("${TravelModes.label(leg.mode)} · ${RouteDetails.remaining(leg)}"))
        body.addView(caption(RouteDetails.geometryStatus(leg,offline)))
        if (leg.mode == "DRIVE") body.addView(caption("油费与停车费待核实；请考虑停车安排"))
        leg.fare?.let { body.addView(caption(RouteDetails.describe(leg).lineSequence().firstOrNull { line -> line.startsWith("费用") || line.startsWith("票价") }.orEmpty())) }
        if (leg.steps.orEmpty().isEmpty()) body.addView(caption(if (offline) "离线无路线几何与转向指引" else "路线待查询 · 尚无逐步转向指引"))
        leg.steps.orEmpty().forEachIndexed { index,step ->
            val row=LinearLayout(context).apply { orientation=LinearLayout.HORIZONTAL; gravity=Gravity.CENTER_VERTICAL; setPadding(0,dp(10),0,dp(10)); isSaveEnabled=false }
            row.addView(caption(RouteDetails.maneuverIcon(step.maneuver),TextRole.TITLE),LinearLayout.LayoutParams(dp(44),-2))
            val words=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL }
            words.addView(caption(RouteDetails.stepInstruction(step)).apply { setTextIsSelectable(true) })
            words.addView(caption("${(step.roadName ?: step.road).ifBlank { "道路名未提供" }} · ${step.distanceMeters} 米 · 约 ${(step.durationSeconds+59)/60} 分钟"))
            row.addView(words,LinearLayout.LayoutParams(0,-2,1f))
            row.contentDescription="第${index+1}步，${RouteDetails.stepInstruction(step)}，${step.distanceMeters}米"
            row.setOnClickListener { onStep?.invoke(index) }; body.addView(row)
        }
        leg.warnings.orEmpty().forEach { body.addView(caption(it)) }
        if (!offline && candidates.any { it.routeId.isNotBlank() && it.routeId != leg.routeId }) {
            body.addView(caption(if (onSelect != null) "选择本段方案，先比较再采用" else "本次可查询方案（执行版请在规划页比较采用）"))
            candidates.distinctBy { it.routeId }.take(3).forEach { candidate ->
                val amount=candidate.fare?.amount?.takeIf { it.isFinite() && candidate.fare.state != "UNKNOWN" }
                val fare=if (amount == null) "费用待核实" else "$amount 元${if (candidate.mode == "TAXI") "/车" else if (candidate.fare.scope == "PER_GROUP") "/组" else "/人"}"
                val button=MaterialButton(context).apply {
                    text="${candidate.label}${if (candidate.routeId == leg.routeId) " · 当前" else ""}\n约 ${(candidate.seconds+59)/60} 分钟 · ${candidate.meters} 米 · $fare\n${candidate.roadSummary.orEmpty()}"
                    isAllCaps=false; isSaveEnabled=false; isEnabled=onSelect != null && candidate.routeId != leg.routeId
                    setOnClickListener { onSelect?.invoke(candidate) }
                }
                body.addView(button)
            }
        } else if (!offline) body.addView(caption("本段暂无可切换候选方案"))
        return AlertDialog.Builder(context).setTitle("${leg.from.name} → ${leg.to.name}")
            .setView(ScrollView(context).apply { addView(body); isSaveEnabled=false }).setPositiveButton("返回",null).create()
    }
}
