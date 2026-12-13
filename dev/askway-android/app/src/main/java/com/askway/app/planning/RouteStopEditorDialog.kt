package com.askway.app.planning

import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole

import android.content.Context
import android.os.SystemClock
import android.text.InputFilter
import android.text.InputType
import android.view.View
import android.view.inputmethod.BaseInputConnection
import android.widget.*
import androidx.appcompat.app.AlertDialog
import androidx.core.widget.doAfterTextChanged
import androidx.recyclerview.widget.ItemTouchHelper
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.askway.app.data.AppPrefs
import com.askway.app.data.AskWayApi
import com.askway.app.data.dto.*
import com.askway.app.location.LocationDisplayGate
import com.askway.app.location.LocationFix
import com.askway.app.location.LocationStatusOwner
import com.askway.app.location.PermissionHelper
import com.askway.app.map.MapPoint
import com.askway.app.map.RouteMapHost
import com.askway.app.time.ViewCallbackScheduler
import com.google.android.material.button.MaterialButton
import kotlinx.coroutines.*

/** Editor owns transient candidates/search only. The existing repository owns condition writes. */
class RouteStopEditorDialog(private val context: Context,private val state: RouteStopEditState,
    private val catalog: List<AttractionDto>,api: AskWayApi,parentScope: CoroutineScope,
    private val currentFix: ()->LocationFix?,private val requestLocation: ()->Unit,
    private val write: suspend (RouteStopsConditionRequest)->PlanningOutcome<*>,private val uncertain: ()->Boolean,
    private val reconcile: suspend ()->PlanningOutcome<*>,private val serverStops: ()->List<RouteStopDto>?,private val finished: ()->Unit,
    private val applied: ()->Unit = {}) {
    private val job=SupervisorJob(parentScope.coroutineContext[Job])
    private val scope=CoroutineScope(parentScope.coroutineContext+job)
    private val prefs=AppPrefs.get(context)
    private val content=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(16),dp(8),dp(16),dp(12)) }
    private val status=label("")
    private val statusOwner=LocationStatusOwner { status.text=it }
    private val candidate=label("")
    private val resultBox=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL }
    private val map=RouteMapHost(context)
    private val search=EditText(context).apply { hint="搜索珠海地点"; filters=arrayOf(InputFilter.LengthFilter(100)); isSingleLine=true; isSaveEnabled=false }
    private val searchController=PlaceSearchController(scope,state,PlaceSearchRepository(api::searchPlaces)) { renderSearch() }
    private val inputs=RouteStopInputController(state,searchController,ViewCallbackScheduler(search),
        { search.text.toString() },{ BaseInputConnection.getComposingSpanStart(search.text)>=0 })
    private val adapter=RouteStopAdapter(state) { invalidateInputs(); render() }
    private val modeChoice=RadioGroup(context).apply {orientation=RadioGroup.VERTICAL;isSaveEnabled=false}
    private val modeHelp=TextView(context).apply {
        AppTypography.apply(this,TextRole.BODY);setTextColor(context.getColor(com.askway.app.R.color.waypoint_ink));isSaveEnabled=false
    }
    private var picking=false
    private val confirm=button("确认候选，加入草稿") { if(state.confirmCandidate()) { picking=false; map.setPickMode(false); render() } }
    private val retry=button("重新读取条件，确认上次结果") {
        inputs.cancel()
        scope.launch { try { state.reconcile(reconcile) } finally { render(); finished() } }
        render()
    }
    private val apply=button("应用路线点") {
        if(state.applying || uncertain()) return@button
        inputs.cancel()
        scope.launch {
            try { val success=state.applySelection(write); if(success) { dialog.dismiss(); applied() } }
            catch(cancelled: CancellationException) { throw cancelled }
            catch(_: Exception) { statusOwner.other("应用失败，草稿已保留；请重试原操作") }
            finally { if(state.open) render(); finished() }
        }
        render()
    }
    val dialog: AlertDialog=AlertDialog.Builder(context).setTitle("路线点 · 先确认候选，再应用")
        .setView(ScrollView(context).apply { addView(content) }).setNegativeButton("取消编辑",null).create()
    init {
        val modeBox=LinearLayout(context).apply {
            orientation=LinearLayout.VERTICAL;setPadding(dp(12),dp(8),dp(12),dp(12));isSaveEnabled=false
            setBackgroundColor(context.getColor(com.askway.app.R.color.waypoint_background))
        }
        modeBox.addView(modeChoice);modeBox.addView(modeHelp);content.addView(modeBox)
        val modeIds=linkedMapOf<Int,String>()
        listOf("MANUAL","AUTO","MIXED").forEach { mode ->
            val choice=RadioButton(context).apply {
                id=View.generateViewId();text=waypointModeLabel(mode);minHeight=dp(48);minimumHeight=dp(48)
                setTextColor(context.getColor(com.askway.app.R.color.waypoint_ink));isSaveEnabled=false
            }
            modeIds[choice.id]=mode;modeChoice.addView(choice,LinearLayout.LayoutParams(-1,-2))
            if(state.waypointMode==mode) modeChoice.check(choice.id)
        }
        modeChoice.setOnCheckedChangeListener {_,id ->
            modeIds[id]?.let {mode -> if(state.changeMode(mode)) {invalidateInputs();render()} }
        }
        content.addView(label("起终点固定；最多 5 个途经点。长按途经行拖动，也可上移或下移。地点均未核验。"))
        val list=RecyclerView(context).apply { layoutManager=LinearLayoutManager(context); adapter=this@RouteStopEditorDialog.adapter; isNestedScrollingEnabled=true }
        content.addView(list,LinearLayout.LayoutParams(-1,dp(230)))
        ItemTouchHelper(object : ItemTouchHelper.SimpleCallback(ItemTouchHelper.UP or ItemTouchHelper.DOWN,0) {
            override fun getMovementFlags(recyclerView: RecyclerView,viewHolder: RecyclerView.ViewHolder): Int =
                if(!state.applying && state.stops.getOrNull(viewHolder.bindingAdapterPosition)?.role=="WAYPOINT") makeMovementFlags(ItemTouchHelper.UP or ItemTouchHelper.DOWN,0) else 0
            override fun onMove(recyclerView: RecyclerView,viewHolder: RecyclerView.ViewHolder,target: RecyclerView.ViewHolder): Boolean {
                val stop=state.stops.getOrNull(viewHolder.bindingAdapterPosition) ?: return false
                val from=viewHolder.bindingAdapterPosition; val to=target.bindingAdapterPosition
                if(!state.move(stop.stopId,to)) return false
                invalidateInputs(); adapter.notifyItemMoved(from,to); return true
            }
            override fun clearView(recyclerView: RecyclerView,viewHolder: RecyclerView.ViewHolder) { super.clearView(recyclerView,viewHolder); render() }
            override fun onSwiped(viewHolder: RecyclerView.ViewHolder,direction: Int) = Unit
        }).attachToRecyclerView(list)
        content.addView(button("新增途经点") { if(state.addWaypoint()==null) statusOwner.other("最多 5 个途经点"); invalidateInputs(); render() })
        content.addView(search)
        content.addView(button("搜索") { scheduleSearch(true) })
        content.addView(status); content.addView(resultBox)
        content.addView(button("从库内选择") { chooseLibrary() })
        content.addView(button("手动输入名称与 GCJ02 坐标") { manual() })
        content.addView(button("编辑停留与备注") { editStay() })
        content.addView(button("我的位置设为当前点") {
            invalidateInputs()
            val fix=currentFix()
            if(!LocationDisplayGate.canSelect(fix,SystemClock.elapsedRealtime(),PermissionHelper.hasPreciseLocation(context))) {
                requestLocation(); statusOwner.location("正在请求位置；精确设点需精确权限、30 秒内且精度不超过 50 米。仍可手动选择。")
            } else offer(PointCandidate("我的位置",CoordinateDto(fix!!.lat,fix.lng),"MY_LOCATION"))
        })
        content.addView(map,LinearLayout.LayoutParams(-1,dp(230)))
        map.onPointPicked={ point -> if(picking) offer(PointCandidate("地图选点",CoordinateDto(point.lat,point.lng),"MAP_PICK")) }
        content.addView(button("地图长按取点") {
            invalidateInputs()
            if(!map.onlineEnabled) { enableMap(); return@button }
            picking=true; map.setPickMode(true); statusOwner.other("请在真实地图长按，候选确认后才加入草稿")
        })
        content.addView(button("回中") { currentFix()?.let(map::updateFix); if(!map.recenter()) { requestLocation(); statusOwner.location("等待有效位置，仍可手动选点") } })
        content.addView(candidate); content.addView(confirm); content.addView(retry); content.addView(apply)
        search.doAfterTextChanged { scheduleSearch() }
        search.setOnEditorActionListener { _,_,_ -> scheduleSearch(true); true }
        dialog.setOnShowListener {
            dialog.window?.setLayout(-1,-1); map.configure(prefs.onlineMapConsent); map.onResume(); render(); AppTypography.bindDialog(dialog)
        }
        dialog.setOnDismissListener {
            inputs.cancel(); state.close(); job.cancel(); map.onDestroy(); finished()
        }
    }
    private fun scheduleSearch(immediate: Boolean=false) {
        picking=false; map.setPickMode(false)
        inputs.query(immediate); render()
    }
    private fun invalidateInputs() { inputs.cancel(); picking=false; map.setPickMode(false); map.setCandidate(null) }
    private fun beginAcquisition(): SelectionIdentity? {
        picking=false; map.setPickMode(false)
        return inputs.beginAcquisition()
    }
    private fun offer(value: PointCandidate) {
        if(value.source!="MAP_PICK") { picking=false; map.setPickMode(false) }
        if(inputs.offer(value)) render()
    }
    private fun renderSearch() {
        resultBox.removeAllViews()
        statusOwner.other(when(searchController.state.status) {
            "LOADING"->"正在搜索…"; "EMPTY"->"未找到匹配地点，可换词或手动选点"; "ONLINE"->"在线搜索结果 · 未核验"
            "LOCAL"->"库内搜索结果 · 仍需核对位置"; "NO_KEY"->"在线搜索未配置，显示可用库内回退"
            "RATE_LIMITED"->"搜索过于频繁，请稍后重试；可用库内或手动选点"; "DEGRADED"->"在线搜索降级，显示可用库内回退"
            "FAILURE"->"搜索连接失败，可重试或手动选点"; else->"选择要修改的路线点，再取得候选"
        })
        searchController.state.items.forEachIndexed { index,item -> resultBox.addView(button(item.name) {
            if(searchController.choose(index,catalog)) render() else statusOwner.other("此结果身份已失效或无法核验库内身份，请重搜")
        }) }
    }
    private fun render() {
        adapter.notifyDataSetChanged()
        modeHelp.text=waypointModeHelp(state.waypointMode)+"\n应用时与路线点一起更新条件，之后需要重新生成。"
        for(index in 0 until modeChoice.childCount) modeChoice.getChildAt(index).isEnabled=
            !state.applying && !uncertain() && RouteStops.validMode(state.waypointMode)
        val point=state.candidate
        candidate.text=point?.let { "待确认：${it.name}\n${role()} · ${it.source} · 未核验\n${it.coord.lat}, ${it.coord.lng}\n确认候选仅更新草稿，应用后才更新旅行条件" } ?: "尚未确认候选；已选内容只在本次编辑草稿中"
        map.setCandidate(point?.let { MapPoint(it.coord.lat,it.coord.lng) })
        confirm.isEnabled=point!=null && !state.applying; apply.isEnabled=!state.applying && !uncertain() && RouteStops.validMode(state.waypointMode)
        retry.visibility=if(uncertain()) View.VISIBLE else View.GONE; retry.isEnabled=!state.applying
        apply.text=if(state.applying) "正在应用…" else "应用路线点与模式"
        state.error?.let { statusOwner.other(it + "\n服务器当前路线：" + (serverStops()?.joinToString(" → ") { it.name } ?: "尚未设置路线点")) }
    }
    private fun role()=when(state.stops.firstOrNull { it.stopId==state.targetStopId }?.role) {"ORIGIN"->"起点";"DESTINATION"->"终点";else->"途经点"}
    private fun chooseLibrary() {
        val ticket=beginAcquisition() ?: return
        if(catalog.isEmpty()) { statusOwner.other("库内资料尚未就绪，可搜索或手动选择"); return }
        AlertDialog.Builder(context).setTitle("选择库内地点").setItems(catalog.map { it.name }.toTypedArray()) { _,i ->
            val item=catalog[i]; if(item.coordSystem=="GCJ02" && state.offer(ticket,PointCandidate(item.name,CoordinateDto(item.lat,item.lng),"LIBRARY",item.attractionId))) render()
        }.setNegativeButton("取消",null).show().also { AppTypography.bindDialog(it) }
    }
    private fun manual() {
        val old=state.stops.firstOrNull { it.stopId==state.targetStopId } ?: return
        val ticket=beginAcquisition() ?: return
        val box=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(16),0,dp(16),0) }
        box.addView(TextView(context).apply {
            text="手动坐标 · 请核对 GCJ02"; AppTypography.apply(this,TextRole.TITLE)
            setTextColor(context.getColor(com.askway.app.R.color.ink_primary)); setPadding(0,dp(8),0,dp(8))
        })
        val name=input("名称（最多 64 字）",old.name,box); name.filters=arrayOf(InputFilter.LengthFilter(64))
        val lat=input("GCJ02 纬度",old.coord?.lat?.toString().orEmpty(),box)
        val lng=input("GCJ02 经度",old.coord?.lng?.toString().orEmpty(),box)
        val alert=AlertDialog.Builder(context).setView(ScrollView(context).apply { addView(box) }).setPositiveButton("预览候选",null).setNegativeButton("取消",null).create()
        alert.setOnShowListener { alert.getButton(-1).setOnClickListener {
            val a=lat.text.toString().toDoubleOrNull(); val b=lng.text.toString().toDoubleOrNull()
            if(a==null || b==null || !RouteStops.validCoordinate(CoordinateDto(a,b))) { lat.error="请输入有效 GCJ02 坐标"; return@setOnClickListener }
            val coord=CoordinateDto(a,b); val source=if(coord==old.coord && old.source!="LIBRARY") old.source else "USER_TEXT"
            if(state.offer(ticket,PointCandidate(name.text.toString(),coord,source))) { alert.dismiss(); render() } else name.error="名称应为 1–64 字，或当前选择已变化"
        } }; AppTypography.show(alert)
    }
    private fun editStay() {
        val old=state.stops.firstOrNull { it.stopId==state.targetStopId } ?: return
        val ticket=beginAcquisition() ?: return
        val box=LinearLayout(context).apply { orientation=LinearLayout.VERTICAL; setPadding(dp(16),0,dp(16),0) }
        box.addView(TextView(context).apply {
            text="${old.name} · 停留与备注"; AppTypography.apply(this,TextRole.TITLE)
            setTextColor(context.getColor(com.askway.app.R.color.ink_primary)); setPadding(0,dp(8),0,dp(8))
        })
        val stay=input("停留分钟（0–1440）",old.stayMinutes.toString(),box).apply { inputType=InputType.TYPE_CLASS_NUMBER }
        val note=input("备注（最多 256 字）",old.note.orEmpty(),box).apply { filters=arrayOf(InputFilter.LengthFilter(256)) }
        val alert=AlertDialog.Builder(context).setView(ScrollView(context).apply { addView(box) }).setPositiveButton("更新草稿",null).setNegativeButton("取消",null).create()
        alert.setOnShowListener { alert.getButton(-1).setOnClickListener {
            val minutes=stay.text.toString().toIntOrNull()
            if(minutes==null || !state.accepts(ticket) || !state.editFacts(old.stopId,old.name,old.coord,minutes,note.text.toString())) { stay.error="请先选择坐标，停留为 0–1440 分钟" }
            else { alert.dismiss(); render() }
        } }; AppTypography.show(alert)
    }
    private fun enableMap() {
        AlertDialog.Builder(context).setTitle("启用高德在线地图")
            .setMessage("在线地图按高德隐私政策加载底图。此同意与系统定位权限独立；仍可使用库内、搜索和手工坐标。")
            .setPositiveButton("同意并启用") { _,_ -> if(state.open) { prefs.onlineMapConsent=true; map.configure(true); map.onResume(); picking=true; map.setPickMode(true); statusOwner.other("请在地图长按取得候选") } }
            .setNegativeButton("保留手动入口",null).show().also { AppTypography.bindDialog(it) }
    }
    fun onLocation(fix: LocationFix) { if(state.open) {
        map.updateFix(fix)
        statusOwner.recovered(when {
            !PermissionHelper.hasPreciseLocation(context) -> "大致位置已更新；精确设点需精确权限，仍可手动选择"
            fix.accuracyMeters>50 -> "位置已更新但较粗略；等待 50 米内的新位置后可精确设点"
            else -> "位置已更新；确认选点后再应用路线点"
        })
    } }
    fun onLocationUnavailable(reason: String) { if(state.open) { map.clearLocation(); statusOwner.location(reason) } }
    fun onPause() { inputs.cancel(); map.onPause(); picking=false; map.setPickMode(false) }
    fun onResume() { if(state.open) map.onResume() }
    fun dismiss()=dialog.dismiss()
    private fun dp(value: Int)=(value*context.resources.displayMetrics.density).toInt()
    private fun label(value: String)=TextView(context).apply { text=value; AppTypography.apply(this,TextRole.BODY); setTextColor(context.getColor(com.askway.app.R.color.ink_primary)); setPadding(0,dp(8),0,dp(8)) }
    private fun button(value: String,action: ()->Unit)=MaterialButton(context).apply { text=value; AppTypography.apply(this,TextRole.BODY); minHeight=dp(48); setOnClickListener { action() } }
    private fun input(hintText: String,value: String,box: LinearLayout)=EditText(context).apply { hint=hintText; setText(value); AppTypography.apply(this,TextRole.BODY); isSaveEnabled=false; minHeight=dp(48); box.addView(this) }
}
