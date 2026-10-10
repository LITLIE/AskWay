package com.askway.app.map

import com.askway.app.trip.Spot

/** SDK-independent route marker updates; camera fitting belongs only to the first route. */
class MapScene(private val surface: Surface) {
    interface Marker {
        fun update(spot: Spot)
        fun remove()
    }
    interface Surface {
        fun add(spot: Spot): Marker
        fun route(spots: List<Spot>)
        fun fit(spots: List<Spot>)
    }
    private val markers = mutableMapOf<String,Marker>()
    private var previous: List<Spot> = emptyList()
    private var fitted = false
    fun sync(spots: List<Spot>) {
        val next = spots.filter { it.hasCoordinate }.sortedBy { it.seq }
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
        if (!fitted && next.isNotEmpty()) { surface.fit(next); fitted = true }
        previous = next
    }
}
