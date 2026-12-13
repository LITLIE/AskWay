package com.askway.app.trip

import com.askway.app.data.dto.RouteStopDto
import com.askway.app.data.dto.TripVersionDto

/** Route anchors and scheduled visits are different concepts; never add them into a misleading station total. */
object RouteCountLabel {
    fun routePoints(stops:List<RouteStopDto>?):Int?=stops?.size?.takeIf{it>=2}
    fun savedRoutePoints(version:TripVersionDto):Int? {
        val stops=version.confirmedPrefSnapshot?.get("routeStops") as? List<*> ?: return null
        return stops.size.takeIf{it in 2..7 && stops.all{stop->stop is Map<*,*> && stop["stopId"] is String && stop["role"] is String}}
    }
    fun describe(routePointCount:Int?,activityCount:Int):String {
        val points=routePointCount?.takeIf{it>=2}
        val visits=activityCount.coerceAtLeast(0)
        return if(points!=null) "$points 个路线点"+(if(visits>0)" · $visits 项游览活动" else "")
            else if(visits>0) "$visits 项游览活动" else "地点数量待打开确认"
    }
    fun noActivityProgress(routePointCount:Int?):String = if((routePointCount?:0)>=2)
        "$routePointCount 个路线点 · 按顺序查看路线，未安排需打卡的游览活动" else "暂无需打卡的游览活动"
}
