package com.askway.app.map

import com.askway.app.data.dto.TripLegDto
import com.askway.app.trip.Spot

/** SDK-independent route marker updates; camera fitting belongs only to the first route. */
class MapScene(private val surface: Surface, initialFit: Boolean = true) {
    interface Marker {
        fun update(spot: Spot)
        fun remove()
    }
    interface Surface {
        fun add(spot: Spot): Marker
        fun route(spots: List<Spot>)
        fun fit(spots: List<Spot>)
        fun paths(route: MapRoute) {}
        fun fitPoints(points: List<MapPoint>, spots: List<Spot>) { fit(spots) }
    }
    private val markers = mutableMapOf<String,Marker>()
    private var previous: List<Spot> = emptyList()
    private var fitted = !initialFit
    val hasViewport get() = fitted
    private var previousRoute: MapRoute? = null
    fun sync(spots: List<Spot>, legs: List<TripLegDto> = emptyList(), refit: Boolean = false, offline: Boolean = false) {
        val next = spots.take(512).filter { it.hasCoordinate }.sortedBy { it.seq }
        val ids = next.map { it.activityId }.toSet()
        (markers.keys - ids).forEach { markers.remove(it)?.remove() }
        val old = previous.associateBy { it.activityId }
        next.forEach { spot ->
            val marker = markers[spot.activityId]
            if (marker == null) markers[spot.activityId] = surface.add(spot)
            else if (old[spot.activityId] != spot) marker.update(spot)
        }
        fun geometry(values: List<Spot>) = values.map { Triple(it.activityId,it.lat,it.lng) }
        if (geometry(previous) != geometry(next)) surface.route(next)
        val route = MapRouteGeometry.build(legs,spots,offline)
        if (route != previousRoute) surface.paths(route)
        val points = MapRouteGeometry.cameraPoints(route,next)
        if ((!fitted || refit) && points.isNotEmpty()) { surface.fitPoints(points,next); fitted = true }
        previousRoute = route
        previous = next
    }
}
