package com.askway.app.map

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import com.askway.app.ui.StaticSkeleton

import android.content.Context
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.google.android.material.button.MaterialButton

/** Plain-text details on the existing page; category and selection are in-memory only. */
class AlongRoutePoiDialog(private val context:Context,private val controller:AlongRoutePoiController,
    private val navigate:(AlongRoutePoiItem)->Unit,private val add:(AlongRoutePoiItem)->Unit,
    private val cannotAdd:(AlongRoutePoiItem)->String?) {
    private val content=LinearLayout(context).apply {orientation=LinearLayout.VERTICAL;setPadding(dp(16),dp(8),dp(16),dp(16));isSaveEnabled=false}
    private val notice=label("")
    private val rows=LinearLayout(context).apply {orientation=LinearLayout.VERTICAL;isSaveEnabled=false}
    private val retry=button("重试沿途查询"){controller.retry()}
    private var group:Set<String>?=null
    private var viewIdentity:AlongRoutePoiViewIdentity?=null
    private var detail:AlertDialog?=null
    private var detailedId:String?=null
    val dialog=AlertDialog.Builder(context).setTitle("沿途地点 · 查看与选择")
        .setView(ScrollView(context).apply {addView(content);isSaveEnabled=false}).setNegativeButton("关闭",null).create()
    init {
        content.addView(notice)
        val tabs=LinearLayout(context).apply {orientation=LinearLayout.VERTICAL}
        AlongRoutePoiItem.categories.forEach {category->
            tabs.addView(CheckBox(context).apply {text=when(category){"SCENIC"->"✦ 景点";"PARK"->"♣ 公园";"SHOPPING"->"▣ 购物";else->"● 餐饮"};minHeight=dp(48);isSaveEnabled=false;isChecked=category in controller.state.categories
                setOnCheckedChangeListener {_,checked->val values=controller.state.categories.toMutableSet();if(checked)values.add(category)else values.remove(category);group=null;controller.categories(values)}})
        }
        content.addView(tabs)
        content.addView(button("显示全部已取得地点"){group=null;render(controller.state)})
        content.addView(retry)
        content.addView(rows)
        dialog.setOnDismissListener {detail?.dismiss();detail=null;detailedId=null}
    }
    fun show(ids:List<String>?=null){group=ids?.take(20)?.toSet();viewIdentity=controller.viewIdentity;render(controller.state);if(!dialog.isShowing)AppTypography.show(dialog)}
    fun render(state:AlongRoutePoiState) {
        if(dialog.isShowing && (viewIdentity!=controller.viewIdentity || state.reason in setOf("OFFLINE","HIDDEN","CONTEXT_EXPIRED","GEOMETRY_CHANGED","SCOPE_CHANGED"))){dismiss();return}
        notice.text=state.notice
        retry.isEnabled=state.status!="LOADING" && state.coverage.attemptedRequests<6 && state.reason !in setOf("OFFLINE","CONTEXT_EXPIRED","GEOMETRY_CHANGED","NO_GEOMETRY","NO_CONTEXT")
        retry.text=if(state.coverage.attemptedRequests>=6)"本次查询额度已用完" else "重试沿途查询"
        if(detailedId!=null && state.items.none {it.id==detailedId}){detail?.dismiss();detail=null;detailedId=null}
        rows.removeAllViews()
        val members=group?.let {controller.clusterMembers(it.toList(),viewIdentity).map {item->item.id}.toSet()}
        val shown=state.rows.filter {members==null || it.item.id in members}
        if(shown.isEmpty()) {
            if(state.status=="LOADING")rows.addView(StaticSkeleton(context))
            rows.addView(label(if(state.status=="LOADING") "地点正在加载" else "当前分类没有已取得的地点"))
        }
        shown.forEach {row->val item=row.item
            rows.addView(button("${if(item.id==state.selectedId)"✓ " else ""}${item.name}\n${item.categoryLabel} · 距道路 ${item.distanceToRouteMeters.toInt()} 米"+
                (row.aheadMeters?.let {" · 前方约 ${it.toInt()} 米"} ?: "")+(item.rating?.let {" · ${it} 分"} ?: "")) {
                val selected=if(group==null){controller.select(item.id);true}else controller.selectClusterMember(group.orEmpty().toList(),item.id,viewIdentity)
                if(selected)showDetail(item.id)
            })
        }
    }
    private fun showDetail(id:String) {
        val item=controller.state.visibleItems.firstOrNull {it.id==id} ?: return
        detail?.dismiss();detailedId=id
        val box=LinearLayout(context).apply {orientation=LinearLayout.VERTICAL;setPadding(dp(20),dp(8),dp(20),dp(16));isSaveEnabled=false}
        box.addView(label("${item.categoryLabel} · 距道路 ${item.distanceToRouteMeters.toInt()} 米\n${item.sourceLabel}"))
        item.rating?.let {box.addView(label("评分：$it"))};item.summary?.let {box.addView(label(it))}
        box.addView(label(controller.state.notice))
        box.addView(button("导航到这里") {controller.state.items.firstOrNull {it.id==id}?.let(navigate)})
        val reason=cannotAdd(item)
        if(reason!=null)box.addView(label(reason))
        box.addView(button("加入途经点草稿") {val current=controller.state.items.firstOrNull {it.id==id};if(current!=null && cannotAdd(current)==null){detail?.dismiss();dialog.dismiss();add(current)}}.apply {isEnabled=reason==null})
        detail=AlertDialog.Builder(context).setTitle(item.name).setView(ScrollView(context).apply {addView(box);isSaveEnabled=false}).setNegativeButton("关闭",null).create().also {AppTypography.show(it)}
    }
    fun dismiss(){detail?.dismiss();detail=null;dialog.dismiss()}
    private fun dp(value:Int)=(value*context.resources.displayMetrics.density).toInt()
    private fun label(value:String)=TextView(context).apply {text=value;AppTypography.apply(this,TextRole.BODY);setPadding(0,dp(8),0,dp(8));isSaveEnabled=false}
    private fun button(value:String,action:()->Unit)=MaterialButton(context).apply {text=value;AppTypography.apply(this,TextRole.BODY);minHeight=dp(48);isSaveEnabled=false;setOnClickListener {action()}}
}
