package com.askway.app.map

import com.askway.app.data.dto.*
import com.google.gson.JsonElement
import kotlin.math.cos
import kotlin.math.PI

/** Necessary display projection only; provider DTOs never become execution Spots or user conditions. */
data class AlongRoutePoiItem(val id: String,val name: String,val category: String,val typecode: String,val coord: CoordinateDto,
    val distanceToRouteMeters: Double,val positions: List<RoutePositionDto>,val rating: Double?,val summary: String?,val source: String,val attractionId: String?) {
    companion object {
        val categories=setOf("SCENIC","PARK","SHOPPING","FOOD")
        fun from(dto: AlongRoutePoiDto): AlongRoutePoiItem? {
            val id=dto.id?.takeIf {it.length in 1..128} ?: return null
            val name=dto.name?.trim()?.replace(Regex("\\s+")," ")?.takeIf {it.length in 1..128} ?: return null
            val category=dto.category?.takeIf {it in categories} ?: return null
            val point=dto.coord?.takeIf(RouteStops::validCoordinate) ?: return null
            if(dto.source !in setOf("amap","owned") || !dto.distanceToRouteMeters.isFinite() || dto.distanceToRouteMeters !in 0.0..100.0) return null
            val positions=dto.positions.orEmpty().take(128).filter {it.legSeq in 1..128 && it.segmentIndex in 0..127 && it.offsetMeters.isFinite() && it.offsetMeters in 0.0..50_000_000.0}
                .distinct().sortedWith(compareBy<RoutePositionDto> {it.legSeq}.thenBy {it.segmentIndex}.thenBy {it.offsetMeters})
            if(positions.isEmpty()) return null
            val rating=try {dto.rating?.takeIf {it.isJsonPrimitive && (it.asJsonPrimitive.isNumber || it.asJsonPrimitive.isString)}?.asString?.toDoubleOrNull()?.takeIf {it.isFinite() && it>0 && it<=5}} catch(_:Exception){null}
            val summary=text(dto.summary)
            return AlongRoutePoiItem(id,name,category,dto.typecode.orEmpty().take(128),point,dto.distanceToRouteMeters,positions,rating,summary,requireNotNull(dto.source),
                dto.attractionId?.takeIf {dto.source=="owned" && it.length in 1..128})
        }
        private fun text(value: JsonElement?): String? = try {
            value?.takeIf {it.isJsonPrimitive && it.asJsonPrimitive.isString}?.asString?.replace(Regex("[\\p{Cc}\\p{Cf}]")," ")?.trim()?.take(256)?.takeIf {it.isNotEmpty()}
        } catch(_:Exception){null}
    }
    val categoryLabel get()=when(category){"SCENIC"->"景点";"PARK"->"公园";"SHOPPING"->"购物";else->"餐饮"}
    val sourceLabel get()=if(source=="owned") "自有目录 · 资料待核实" else "高德 · 地点资料待核实"
}
data class AlongRoutePoiRow(val item: AlongRoutePoiItem,val aheadMeters: Double? = null)
data class AlongRouteTourProgress(val view:AlongRoutePoiViewIdentity,val versionId:String,val passedLegSeqs:Set<Int>,val inconsistent:Boolean=false) {
    companion object {
        /** Arrival/completion may be manual: this is a consistency constraint, never a location. */
        fun fromActivityProgress(view:AlongRoutePoiViewIdentity,versionId:String,visited:Set<String>,targets:Map<String,List<Int>>):AlongRouteTourProgress {
            var inconsistent=visited.size>512;val passed=mutableSetOf<Int>()
            visited.take(512).forEach {id->val matches=targets[id].orEmpty().distinct().take(129)
                if(matches.size!=1 || matches.singleOrNull() !in 1..128)inconsistent=true else passed.add(matches.single())}
            return AlongRouteTourProgress(view,versionId,passed.take(128).toSet(),inconsistent)
        }
    }
}
/** Single memory-only route offset; no geographic point or coordinate history. */
data class AlongRouteTrustedProjection(val view:AlongRoutePoiViewIdentity,val legSeq:Int,val segmentIndex:Int,
    val totalOffsetMeters:Double,val elapsedMillis:Long,val accuracyMeters:Float)
data class AlongRoutePoiOrder(val rows: List<AlongRoutePoiRow>,val mode: String="ROUTE_ORDER",val reason: String="NO_LOCATION",val projection:AlongRouteTrustedProjection?=null)
data class AlongRoutePoiState(val status: String="UNAVAILABLE",val items: List<AlongRoutePoiItem> = emptyList(),
    val coverage: AlongRouteCoverageDto=AlongRouteCoverageDto(),val categories: Set<String> = AlongRoutePoiItem.categories,
    val selectedId: String?=null,val order: AlongRoutePoiOrder=AlongRoutePoiOrder(emptyList()),val reason: String?=null) {
    val rows get()=order.rows.filter {it.item.category in categories}
    val visibleItems get()=rows.map {it.item}
    val notice: String get()=when {
        status=="LOADING" -> "正在加载沿途地点，主路线可继续使用"
        reason=="OFFLINE" -> "离线不显示沿途地点，已保存安排与进度可继续"
        reason=="NO_GEOMETRY" -> "当前没有可查询的真实道路几何，沿途信息暂不可用"
        reason=="CONTEXT_EXPIRED" -> "沿途查询已过期，可明确刷新在线路线后再查询"
        reason=="GEOMETRY_CHANGED" -> "路线已变化，沿途地点等待匹配的新在线结果"
        status=="UNAVAILABLE" -> "沿途信息暂不可用，主路线可继续使用"
        else -> buildString {
            append("已取得 ${items.size} 个沿途地点 · ${if(coverage.complete && status=="READY") "按采样策略完成" else "覆盖不完整"}")
            append("，不代表沿线全部商家")
            if(!coverage.reasons.isNullOrEmpty()) append("\n覆盖原因："+coverage.reasons.orEmpty().take(8).joinToString("、") {reasonLabel(it)})
            append("\n"+when(order.reason){"PROGRESS_CONFLICT"->"行程进度与位置不一致，按路线顺序显示";"PREVIOUS_CONFLICT"->"本次位置与上次可靠匹配不一致，按路线顺序显示";"GAP"->"路线有缺口，按路线位置排序，不推算跨缺口距离";"AMBIGUOUS"->"当前位置可能对应多处路段，按起点顺序显示";"COARSE"->"位置较粗略，按起点顺序显示";"STALE"->"位置已过期，按起点顺序显示";"OFF_ROUTE"->"无法可靠匹配当前位置，按起点顺序显示";else->if(order.mode=="AHEAD") "根据前台有效位置显示前方地点" else "未定位，按路线起点顺序显示"})
            if(order.mode=="AHEAD" && rows.isEmpty()) append("\n当前已取得的前方地点已显示完")
        }
    }
    private fun reasonLabel(code:String)=when(code){"PARTIAL_GEOMETRY"->"部分道路缺失";"SAMPLE_LIMIT"->"采样数量受限";"REQUEST_LIMIT"->"本次请求额度已用完";"PAGE_LIMIT"->"只取得首批地点";"RESULT_LIMIT"->"地点数量受限";"NETWORK_ERROR"->"连接失败";"TIMEOUT"->"查询超时";"RATE_LIMITED"->"查询频率受限";"UNCONFIGURED"->"地图服务未配置";"INVALID_KEY"->"地图服务暂不可用";else->"部分信息未取得"}
}
data class AlongRoutePoiCluster(val key:String,val coord:CoordinateDto,val ids:List<String>,val category:String) {
    val clustered get()=ids.size>1
}
/** Clustering belongs only to the POI layer; it never changes the route camera or execution list. */
object AlongRoutePoiClusters {
    fun group(items:List<AlongRoutePoiItem>,zoom:Float):List<AlongRoutePoiCluster> {
        val groups=mutableListOf<MutableList<AlongRoutePoiItem>>()
        items.sortedBy {it.id}.forEach {item ->
            val threshold=if(zoom<=14f) 156543.03392*cos(item.coord.lat*PI/180.0)/Math.pow(2.0,zoom.toDouble())*48 else 0.0
            val group=groups.firstOrNull {threshold>0 && AlongRoutePoiGeometry.distance(it.first().coord,item.coord)<=threshold}
            if(group==null) groups.add(mutableListOf(item)) else group.add(item)
        }
        return groups.map {group -> val ids=group.map {it.id};AlongRoutePoiCluster(ids.joinToString("|"),group.first().coord,ids,if(group.size==1)group.first().category else "CLUSTER")}
    }
}
