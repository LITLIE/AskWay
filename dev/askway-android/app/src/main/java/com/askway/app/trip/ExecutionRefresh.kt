package com.askway.app.trip

/** Applies a same-selection download consistently to the execution view's dependent state. */
object ExecutionRefresh {
    fun apply(
        before: TripSnapshot, after: TripSnapshot, selected: Spot?,
        updateMap: (List<Spot>) -> Unit,
        updateSelected: (Spot?) -> Unit,
        resetObservations: () -> Unit
    ) {
        require(before.sameSelectionAs(after)) { "刷新内容必须属于相同执行选择" }
        if (before.mapSpots != after.mapSpots) updateMap(after.mapSpots)
        updateSelected(selected?.let { current -> after.spots.firstOrNull { it.activityId == current.activityId } })
        fun geometry(snapshot: TripSnapshot) = snapshot.spots.map {
            listOf(it.activityId,it.lat,it.lng,it.triggerRadiusMeters)
        }
        if (geometry(before) != geometry(after)) resetObservations()
    }
}
