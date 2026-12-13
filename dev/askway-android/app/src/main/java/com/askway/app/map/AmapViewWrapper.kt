package com.askway.app.map

import android.content.Context
import android.graphics.Color
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import com.askway.app.R
import com.askway.app.ui.typography.AppTypography
import com.askway.app.ui.typography.TextRole
import com.askway.app.ui.typography.TextScale
import com.askway.app.ui.typography.GlyphDrawFrame
import com.askway.app.ui.typography.TypographyRefreshGate
import com.amap.api.maps.AMap
import com.amap.api.maps.CameraUpdateFactory
import com.amap.api.maps.TextureMapView
import com.amap.api.maps.MapsInitializer
import com.amap.api.maps.model.*
import com.askway.app.data.dto.TripLegDto
import com.askway.app.data.dto.TravelModes
import com.askway.app.trip.Spot
import com.askway.app.trip.RouteDetails

/** Creates the SDK only after consent; provider geometry remains in view memory. */
class AmapViewWrapper(context: Context) : FrameLayout(context) {
    enum class State { LOADING, READY, FAILED }
    var onStateChanged: ((State) -> Unit)? = null
    var onPointPicked: ((MapPoint) -> Unit)? = null
    var onPoiSelected: ((List<String>) -> Unit)? = null
    private var poiItems=emptyList<AlongRoutePoiItem>()
    private var selectedPoi:String?=null
    private val poiMarkers=mutableMapOf<String,Marker>()
    private val poiGroups=mutableMapOf<String,AlongRoutePoiCluster>()
    private val poiIcons=mutableMapOf<String,BitmapDescriptor>()
    private val stationIcons=mutableMapOf<String,BitmapDescriptor>()
    private val stationMarkers=mutableMapOf<String,Pair<Marker,Int>>()
    private val routeSymbols=mutableMapOf<Marker,String>()
    private var typographyScale=AppTypography.current(context)
    private var typographyStamp=""
    private val typographyRefresh=TypographyRefreshGate()
    private var markerDialog:AlertDialog?=null
    var pickMode=false
    var loadState = State.LOADING; private set
    var isAvailable = false; private set
    var initError: String? = null; private set
    private val gate = MapLoadGate()
    private var mapView: TextureMapView? = null
    private var aMap: AMap? = null
    private var scene: MapScene? = null
    private var locationMarker: Marker? = null
    private var accuracyCircle: Circle? = null
    private var accuracyMeters=0f
    private var candidate: MapPoint?=null
    private var candidateMarker: Marker?=null
    private val lines = mutableListOf<Polyline>()
    private val routeMarkers = mutableListOf<Marker>()
    private var renderedPaths = emptyList<MapPath>()
    private var highlighted: Pair<Int,Int>? = null
    private var offline = false
    private var spots = emptyList<Spot>()
    private var legs = emptyList<TripLegDto>()
    private var location: MapPoint? = null
    private var fitRequested = false
    private var satellite = false
    private var traffic = true
    private var appliedLayers: Pair<Boolean,Boolean>? = null
    private val loadingTimeout = Runnable {
        if (gate.timeout(SystemClock.elapsedRealtime())) fail("高德底图加载超时，可重试在线地图")
    }

    fun init(privacyAccepted: Boolean, savedMapState: Bundle? = null): Boolean {
        if (gate.state == MapLoadGate.State.DESTROYED) return false
        if (mapView != null) return isAvailable
        if (!privacyAccepted) { initError = "尚未启用在线地图"; return false }
        return try {
            MapsInitializer.updatePrivacyShow(context,true,true)
            MapsInitializer.updatePrivacyAgree(context,true)
            // The texture stays inside the host's ScrollView and dialog clipping.
            val view = TextureMapView(context)
            mapView = view
            addView(view,LayoutParams(LayoutParams.MATCH_PARENT,LayoutParams.MATCH_PARENT))
            // onCreate must precede getMap; the host supplies map-only saved state.
            view.onCreate(savedMapState)
            val map = view.map ?: error("地图实例不可用")
            aMap = map
            map.setOnMarkerClickListener {marker->
                val entry=poiMarkers.entries.firstOrNull {it.value.id==marker.id}
                val group=entry?.let {poiGroups[it.key]}
                if(group!=null){onPoiSelected?.invoke(group.ids);true}else {
                    showMarkerDetails(marker)
                    true
                }
            }
            map.setOnCameraChangeListener(object:AMap.OnCameraChangeListener {
                override fun onCameraChange(position:CameraPosition?)=Unit
                override fun onCameraChangeFinish(position:CameraPosition?){flushPois()}
            })
            map.setOnMapLongClickListener { value ->
                val point=MapPoint(value.latitude,value.longitude)
                if(pickMode && gate.canRender && MapRouteGeometry.valid(point)) onPointPicked?.invoke(point)
            }
            map.uiSettings.isZoomControlsEnabled = false
            map.uiSettings.isMyLocationButtonEnabled = false
            map.uiSettings.isCompassEnabled = true
            scene = MapScene(object : MapScene.Surface {
                override fun add(spot: Spot): MapScene.Marker {
                    val marker = map.addMarker(MarkerOptions().position(LatLng(spot.lat,spot.lng))
                        .title("${spot.seq}. ${spot.name}").snippet(spot.reason).icon(numberIcon(spot.seq))) ?: error("地图标记不可用")
                    stationMarkers[spot.activityId]=marker to spot.seq
                    return object : MapScene.Marker {
                        override fun update(spot: Spot) {
                            val selected = marker.isInfoWindowShown
                            marker.position = LatLng(spot.lat,spot.lng)
                            marker.title = "${spot.seq}. ${spot.name}"; marker.snippet = spot.reason
                            marker.setIcon(numberIcon(spot.seq));stationMarkers[spot.activityId]=marker to spot.seq
                            if (selected) marker.showInfoWindow()
                        }
                        override fun remove() { stationMarkers.remove(spot.activityId);marker.remove() }
                    }
                }
                override fun route(spots: List<Spot>) { /* Paths are independent of markers. */ }
                override fun fit(spots: List<Spot>) { /* Use actual route bounds below. */ }
                override fun paths(route: MapRoute) {
                    lines.forEach { it.remove() }; lines.clear()
                    routeMarkers.forEach { it.remove() }; routeMarkers.clear()
                    routeSymbols.clear()
                    renderedPaths=route.paths
                    route.paths.forEach { path ->
                        val color = TravelModes.color(path.mode)
                        val line = map.addPolyline(PolylineOptions().addAll(path.points.map { LatLng(it.lat,it.lng) })
                            .width(if (path.road) 10f else 7f).color(Color.parseColor(color))
                            .setDottedLine(!path.road).geodesic(false)) ?: error("地图路径不可用")
                        lines.add(line)
                        if (!path.road) map.addMarker(MarkerOptions().position(LatLng(path.points.first().lat,path.points.first().lng))
                            .title("路线待查询").snippet(RouteDetails.degradation(path.reason))
                            .icon(turnIcon("?")))?.let {routeMarkers.add(it);routeSymbols[it]="?"}
                    }
                    route.turnPoints.take(128).forEach { turn ->
                        val symbol=if(turn.rotationDegrees!=null) "↑" else RouteDetails.maneuverIcon(turn.step.maneuver)
                        map.addMarker(MarkerOptions().position(LatLng(turn.point.lat,turn.point.lng))
                            .anchor(0.5f,if(turn.rotationDegrees!=null) 0.5f else 1f)
                            .setFlat(turn.rotationDegrees!=null).rotateAngle(turn.rotationDegrees ?: 0f)
                            .title("第${turn.stepIndex+1}步 · ${RouteDetails.stepInstruction(turn.step)}")
                            .snippet("${turn.step.roadName ?: turn.step.road} · ${turn.step.distanceMeters} 米")
                            .icon(turnIcon(symbol)))?.let {routeMarkers.add(it);routeSymbols[it]=symbol}
                    }
                    applyHighlight()
                }
                override fun fitPoints(points: List<MapPoint>, spots: List<Spot>) {
                    if (!gate.canRender || points.isEmpty()) return
                    if (points.size == 1) map.moveCamera(CameraUpdateFactory.newLatLngZoom(LatLng(points[0].lat,points[0].lng),16f))
                    else {
                        val bounds = LatLngBounds.Builder()
                        points.forEach { bounds.include(LatLng(it.lat,it.lng)) }
                        val padding = (minOf(width,height) / 8).coerceAtLeast(16)
                        map.moveCamera(CameraUpdateFactory.newLatLngBounds(bounds.build(),width,height,padding))
                    }
                }
            },initialFit = savedMapState?.getBoolean(CAMERA_READY_KEY, false) != true)
            map.setOnMapLoadedListener {
                post {
                    if (aMap === map && gate.loaded()) {
                        removeCallbacks(loadingTimeout)
                        loadState = State.READY
                        flush()
                        if (gate.state == MapLoadGate.State.READY) onStateChanged?.invoke(State.READY)
                    }
                }
            }
            isAvailable = true
            true
        } catch (error: Throwable) {
            fail("高德地图初始化失败，可重试或使用本地示意",error)
            false
        }
    }

    fun setRoute(spots: List<Spot>, legs: List<TripLegDto>, refit: Boolean = false, offline: Boolean = false) {
        this.spots = spots; this.legs = legs; this.offline=offline; fitRequested = fitRequested || refit
        flush()
    }
    fun updateSpots(spots: List<Spot>) { setRoute(spots,legs) }
    fun fitRoute() { fitRequested = true; flush() }
    fun setLayers(satellite: Boolean, traffic: Boolean) {
        this.satellite = satellite; this.traffic = traffic; flush()
    }
    fun updateLocation(lat: Double, lng: Double, accuracyMeters: Float=30f) {
        val point = MapPoint(lat,lng)
        if (!MapRouteGeometry.valid(point)) return
        location = point; this.accuracyMeters=accuracyMeters; flushLocation()
    }
    fun setCandidate(point: MapPoint?) { candidate=point; flushCandidate() }
    fun setPois(items:List<AlongRoutePoiItem>,selectedId:String?) {
        if(poiItems==items && selectedPoi==selectedId)return
        poiItems=items;selectedPoi=selectedId;flushPois()
    }
    private fun flushPois() {
        if(!gate.canRender)return
        val map=aMap ?: return
        try {
            val groups=AlongRoutePoiClusters.group(if(offline)emptyList() else poiItems,map.cameraPosition?.zoom ?: 16f)
            val keys=groups.map {it.key}.toSet()
            poiMarkers.keys.filter {it !in keys}.forEach {key->poiMarkers.remove(key)?.remove();poiGroups.remove(key)}
            groups.forEach {group->
                val active=selectedPoi in group.ids
                val marker=poiMarkers[group.key]
                val point=LatLng(group.coord.lat,group.coord.lng)
                val title=if(group.clustered) "${group.ids.size} 个沿途地点，点选查看列表" else poiItems.firstOrNull {it.id==group.ids.first()}?.name.orEmpty()
                val icon=poiIcon(group.category,if(group.clustered)group.ids.size else 0,active)
                if(marker==null)map.addMarker(MarkerOptions().position(point).title(title).icon(icon).anchor(0.5f,0f).zIndex(20f))?.let {poiMarkers[group.key]=it}
                else{marker.position=point;marker.title=title;marker.setIcon(icon)}
                poiGroups[group.key]=group
            }
        }catch(_:Exception){Log.w(TAG,"沿途图层暂不可用，原路线保持可用")}
    }
    private fun poiIcon(category:String,count:Int,selected:Boolean):BitmapDescriptor {
        val key="$category:$count:$selected:$typographyStamp"
        return poiIcons.getOrPut(key){
            val symbol=if(count>0)count.toString()else when(category){"SCENIC"->"✦";"PARK"->"♣";"SHOPPING"->"▣";else->"●"}
            glyphIcon(symbol,TextRole.BODY,context.getColor(when(category){"SCENIC"->R.color.poi_scenic;"PARK"->R.color.poi_park;"SHOPPING"->R.color.poi_shopping;else->R.color.poi_food}),context.getColor(R.color.on_poi),selected,
                visualMinimum=resources.getDimension(R.dimen.space_24),visualPadding=resources.getDimension(R.dimen.space_4))
        }
    }
    private fun numberIcon(number:Int):BitmapDescriptor = stationIcons.getOrPut("$number:$typographyStamp") {
        glyphIcon(number.toString(),TextRole.BODY,context.getColor(R.color.brand),context.getColor(R.color.on_brand),
            visualMinimum=resources.getDimension(R.dimen.map_badge_visual_min))
    }
    private fun glyphIcon(symbol:String,role:TextRole,background:Int,foreground:Int,selected:Boolean=false,
                          visualMinimum:Float=resources.getDimension(R.dimen.map_glyph_min),
                          visualPadding:Float=resources.getDimension(R.dimen.map_glyph_padding)):BitmapDescriptor {
        val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply {textSize=AppTypography.px(context,role,typographyScale);textAlign=Paint.Align.CENTER;isFakeBoldText=true}
        val draw=GlyphDrawFrame.measure(paint.measureText(symbol),paint.ascent(),paint.descent(),
            visualPadding,visualMinimum,resources.getDimension(R.dimen.map_glyph_min))
        val bitmap=Bitmap.createBitmap(draw.bitmap.width,draw.bitmap.height,Bitmap.Config.ARGB_8888);val canvas=Canvas(bitmap)
        val left=draw.left;val top=draw.top;val right=left+draw.content.width;val bottom=top+draw.content.height
        val corner=minOf(draw.content.width,draw.content.height)*0.2f
        paint.color=context.getColor(R.color.surface);canvas.drawRoundRect(left,top,right,bottom,corner,corner,paint)
        val edge=resources.getDimension(R.dimen.space_4)
        paint.color=background;canvas.drawRoundRect(left+edge,top+edge,right-edge,bottom-edge,corner,corner,paint)
        if(selected){paint.color=context.getColor(R.color.ink_primary);paint.style=Paint.Style.STROKE;paint.strokeWidth=edge;canvas.drawRoundRect(left+edge/2,top+edge/2,right-edge/2,bottom-edge/2,corner,corner,paint)}
        paint.style=Paint.Style.FILL;paint.color=foreground
        paint.colorFilter=android.graphics.PorterDuffColorFilter(foreground,android.graphics.PorterDuff.Mode.SRC_IN)
        canvas.drawText(symbol,draw.bitmap.centerX,draw.top+draw.content.baseline,paint)
        return BitmapDescriptorFactory.fromBitmap(bitmap)
    }
    /** Only icon styling. Existing camera, lines, scene handles, selection and POI groups stay owned. */
    fun updateTypography(scale:TextScale) {
        val stamp="${scale.name}:${resources.configuration.hashCode()}:${resources.displayMetrics.densityDpi}:${context.getColor(R.color.surface)}"
        if(typographyRefresh.select(stamp)) {
            typographyScale=scale;typographyStamp=stamp;poiIcons.clear();stationIcons.clear()
        }
        refreshTypography()
    }
    private fun refreshTypography() {
        try {
            typographyRefresh.refreshWhenReady(gate.canRender) {
            stationMarkers.values.forEach {(marker,number)->marker.setIcon(numberIcon(number))}
            poiMarkers.forEach {(key,marker)->poiGroups[key]?.let {group->marker.setIcon(poiIcon(group.category,if(group.clustered)group.ids.size else 0,selectedPoi in group.ids))}}
            routeSymbols.forEach {(marker,symbol)->marker.setIcon(turnIcon(symbol))}
            }
        }catch(_:Exception){Log.w(TAG,"地图文字样式暂未更新，原路线保持可用")}
    }
    private fun showMarkerDetails(marker:Marker) {
        markerDialog?.dismiss()
        val text=TextView(context).apply {
            this.text=marker.snippet.orEmpty();setTextColor(context.getColor(R.color.ink_primary));AppTypography.apply(this,TextRole.BODY)
            val padding=resources.getDimensionPixelSize(R.dimen.space_16);setPadding(padding,padding,padding,padding);isSaveEnabled=false
        }
        markerDialog=AlertDialog.Builder(context).setTitle(marker.title.orEmpty()).setView(ScrollView(context).apply {addView(text);isSaveEnabled=false})
            .setNegativeButton("关闭",null).create().also {AppTypography.show(it)}
    }
    fun clearLocation() { location=null; locationMarker?.remove(); locationMarker=null; accuracyCircle?.remove(); accuracyCircle=null }
    fun recenter(point: MapPoint) {
        if(!gate.canRender || !MapRouteGeometry.valid(point)) return
        aMap?.moveCamera(CameraUpdateFactory.changeLatLng(LatLng(point.lat,point.lng)))
    }
    private fun flush() {
        if (!gate.canRender) return
        try {
            val requested = satellite to traffic
            if (appliedLayers != requested) {
                aMap?.mapType = if (satellite) AMap.MAP_TYPE_SATELLITE else AMap.MAP_TYPE_NORMAL
                aMap?.isTrafficEnabled = traffic
                appliedLayers = requested
            }
            scene?.sync(spots,legs,fitRequested,offline)
            fitRequested = false
            flushLocation()
            flushCandidate()
            flushPois()
            refreshTypography()
        } catch (error: Throwable) { fail("高德地图绘制失败，可重试或使用本地示意",error) }
    }
    private fun flushLocation() {
        if (!gate.canRender) return
        val point = location ?: return
        val map = aMap ?: return
        try {
            val value = LatLng(point.lat,point.lng)
            val marker = locationMarker
            if (marker == null) locationMarker = map.addMarker(MarkerOptions().position(value).title("我的位置")
                .anchor(0.5f,0.5f).icon(locationIcon()))
            else marker.position = value
            if(accuracyMeters.isFinite() && accuracyMeters>0) {
                val circle=accuracyCircle
                if(circle==null) accuracyCircle=map.addCircle(CircleOptions().center(value).radius(accuracyMeters.toDouble())
                    .strokeColor(Color.rgb(37,117,230)).fillColor(Color.argb(38,37,117,230)).strokeWidth(2f))
                else { circle.center=value; circle.radius=accuracyMeters.toDouble() }
            }
        } catch (error: Throwable) { fail("当前位置标记显示失败，可重试地图",error) }
    }
    private fun flushCandidate() {
        if(!gate.canRender) return
        val point=candidate
        if(point==null) { candidateMarker?.remove(); candidateMarker=null; return }
        val marker=candidateMarker; val value=LatLng(point.lat,point.lng)
        if(marker==null) candidateMarker=aMap?.addMarker(MarkerOptions().position(value).title("待确认候选 · 未核验")
            .icon(BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_ORANGE)))
        else marker.position=value
    }
    private fun locationIcon(): BitmapDescriptor {
        val size=(24*resources.displayMetrics.density).toInt().coerceAtLeast(24)
        val bitmap=Bitmap.createBitmap(size,size,Bitmap.Config.ARGB_8888); val canvas=Canvas(bitmap)
        val paint=Paint(Paint.ANTI_ALIAS_FLAG).apply { color=Color.WHITE }
        canvas.drawCircle(size/2f,size/2f,size*0.47f,paint); paint.color=Color.rgb(37,117,230)
        canvas.drawCircle(size/2f,size/2f,size*0.34f,paint)
        return BitmapDescriptorFactory.fromBitmap(bitmap)
    }
    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w,h,oldw,oldh)
        gate.measure(w,h); flush()
    }
    fun onResume() {
        if (!isAvailable) return
        try {
            mapView?.onResume(); gate.resume(SystemClock.elapsedRealtime())
            gate.measure(width,height)
            removeCallbacks(loadingTimeout)
            gate.remaining(SystemClock.elapsedRealtime())?.let { postDelayed(loadingTimeout,it) }
            flush()
        } catch (error: Throwable) { fail("高德地图恢复失败，可重试地图",error) }
    }
    fun onPause() {
        markerDialog?.dismiss();markerDialog=null
        gate.pause(SystemClock.elapsedRealtime()); removeCallbacks(loadingTimeout)
        try { mapView?.onPause() } catch (error: Throwable) { fail("高德地图暂停失败，可重试地图",error) }
    }
    fun onDestroy() {
        markerDialog?.dismiss();markerDialog=null
        gate.destroy(); removeCallbacks(loadingTimeout); onStateChanged = null; onPointPicked=null;onPoiSelected=null
        try { mapView?.onDestroy() } catch (_: Throwable) { Log.w(TAG,"地图释放失败") }
        spots = emptyList(); legs = emptyList(); location = null
        scene = null; lines.clear(); routeMarkers.clear(); renderedPaths=emptyList(); highlighted=null
        locationMarker = null; accuracyCircle=null; candidateMarker=null; candidate=null; aMap = null; mapView = null; isAvailable = false
        poiItems=emptyList();selectedPoi=null;poiMarkers.clear();poiGroups.clear();poiIcons.clear()
        stationMarkers.clear();stationIcons.clear();routeSymbols.clear()
    }
    fun onSaveInstanceState(outState: Bundle) {
        try {
            mapView?.onSaveInstanceState(outState)
            // A Bundle saved while loading has no route viewport to preserve.
            // READY also permits a genuinely fitted camera saved after pause.
            outState.putBoolean(CAMERA_READY_KEY, gate.state == MapLoadGate.State.READY && scene?.hasViewport == true)
        } catch (error: Throwable) {
            outState.putBoolean(CAMERA_READY_KEY, false)
            fail("地图状态保存失败，可重试地图",error)
        }
    }
    private fun fail(reason: String, error: Throwable? = null) {
        if (gate.state == MapLoadGate.State.DESTROYED) return
        gate.fail(); removeCallbacks(loadingTimeout); isAvailable = false; initError = reason; loadState = State.FAILED
        Log.w(TAG,reason + (error?.javaClass?.simpleName?.let { " ($it)" } ?: ""))
        onStateChanged?.invoke(State.FAILED)
    }
    fun highlightStep(legSeq: Int,stepIndex: Int) { highlighted=legSeq to stepIndex; applyHighlight() }
    private fun applyHighlight() {
        val selected=highlighted
        lines.zip(renderedPaths).forEach { (line,path) ->
            line.width=if (path.road && selected?.first == path.legSeq && selected.second in path.stepIndexes) 17f else if (path.road) 10f else 7f
        }
    }
    /** Locally drawn symbols, no removed DrivingRouteOverlay or extra navigation SDK. */
    private fun turnIcon(symbol: String): BitmapDescriptor {
        return glyphIcon(symbol,TextRole.TITLE,context.getColor(R.color.surface),context.getColor(R.color.ink_primary),
            visualMinimum=resources.getDimension(R.dimen.map_badge_visual_min),visualPadding=resources.getDimension(R.dimen.space_4))
    }
    companion object {
        private const val TAG = "AskWayAmap"
        private const val CAMERA_READY_KEY = "askway_route_camera_ready"
    }
}
