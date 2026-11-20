package com.askway.app.planning

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.view.ViewGroup
import android.widget.LinearLayout
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton

/** Stable stopId is captured for every action; positions are only used for drag ordering. */
class RouteStopAdapter(private val state: RouteStopEditState,private val changed: ()->Unit) : RecyclerView.Adapter<RouteStopAdapter.Row>() {
    class Row(val box: LinearLayout) : RecyclerView.ViewHolder(box)
    override fun getItemCount()=state.stops.size
    override fun onCreateViewHolder(parent: ViewGroup,viewType: Int)=Row(LinearLayout(parent.context).apply {
        orientation=LinearLayout.VERTICAL; layoutParams=RecyclerView.LayoutParams(-1,-2)
    })
    override fun onBindViewHolder(holder: Row,position: Int) {
        val stop=state.stops[position]; val context=holder.box.context; val dp=context.resources.displayMetrics.density
        holder.box.removeAllViews()
        fun button(label: String,action: ()->Unit)=MaterialButton(context,null,com.google.android.material.R.attr.borderlessButtonStyle).apply {
            text=label; AppTypography.apply(this,TextRole.BODY); setTextColor(context.getColorStateList(com.askway.app.R.color.text_action)); minHeight=(48*dp).toInt(); isEnabled=!state.applying; setOnClickListener { action(); changed() }
        }
        holder.box.addView(button("${if(state.targetStopId==stop.stopId) "● " else ""}${when(stop.role) {"ORIGIN"->"起点";"DESTINATION"->"终点";else->"途经${position}"}}：${stop.name}\n${stop.visitLabel} · 未核验") { state.select(stop.stopId) })
        if(stop.role=="WAYPOINT") {
            val actions=LinearLayout(context).apply { orientation=LinearLayout.HORIZONTAL }
            actions.addView(button("上移") { state.move(stop.stopId,state.stops.indexOfFirst { it.stopId==stop.stopId }-1) },LinearLayout.LayoutParams(0,-2,1f))
            actions.addView(button("下移") { state.move(stop.stopId,state.stops.indexOfFirst { it.stopId==stop.stopId }+1) },LinearLayout.LayoutParams(0,-2,1f))
            actions.addView(button("删除") { state.remove(stop.stopId) },LinearLayout.LayoutParams(0,-2,1f))
            holder.box.addView(actions)
        }
    }
}
