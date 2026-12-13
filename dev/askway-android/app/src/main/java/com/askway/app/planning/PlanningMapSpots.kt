package com.askway.app.planning

import com.askway.app.data.dto.*
import com.askway.app.map.MapPoint
import com.askway.app.map.MapRouteGeometry
import com.askway.app.trip.Spot
import com.askway.app.trip.anchorMapSpots

/** Shared presentation projection keeps map anchors out of activity/progress/guide lists. */
fun planningMapSpots(plan: ItineraryDto, attractions: List<AttractionDto>): List<Spot> {
    fun point(name: String,id: String,seq: Int,coord: CoordinateDto,stage: Int? = null) = Spot("planning-$seq-$id",seq,id,name,coord.lat,coord.lng,
        0.0,0,null,null,0,0,"WALK","","","",true,"",stageIndex=stage)
    fun valid(coord: CoordinateDto?) = coord?.takeIf { MapRouteGeometry.valid(MapPoint(it.lat,it.lng)) }
    val activities=plan.activities.sortedBy { it.seq }.map { activity ->
        val attraction=attractions.firstOrNull { it.attractionId == activity.attractionId }
        val leg=plan.legs.firstOrNull { it.to.attractionId == activity.attractionId && (activity.stageIndex == null || it.stageIndex == activity.stageIndex) }
        val coord=valid(leg?.to?.coord) ?: valid(plan.legs.firstOrNull { it.from.attractionId == activity.attractionId }?.from?.coord)
            ?: attraction?.let { CoordinateDto(it.lat,it.lng) } ?: CoordinateDto()
        point(activity.attractionName.ifBlank { attraction?.name ?: activity.attractionId },activity.attractionId,activity.seq,coord,activity.stageIndex)
    }
    plan.routeStops?.let { return anchorMapSpots(it,activities) }
    return buildList {
        plan.origin?.let { add(point("出发：${it.name}",it.attractionId.orEmpty(),0,valid(plan.legs.minByOrNull { leg -> leg.seq }?.from?.coord) ?: it.coord)) }
        addAll(activities)
        plan.destination?.let { add(point("结束：${it.name}",it.attractionId.orEmpty(),(activities.maxOfOrNull { a -> a.seq } ?: 0)+1,
            valid(plan.legs.maxByOrNull { leg -> leg.seq }?.to?.coord) ?: it.coord)) }
    }
}
