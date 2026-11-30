package com.askway.app.trip

import com.askway.app.data.dto.JourneyDto
import com.askway.app.data.dto.SummaryDto

data class JourneyRevision(
    val versionId: String, val versionNo: Int, val status: String,
    val createdAt: String, val summary: SummaryDto, val snapshot: TripSnapshot? = null, val routePointCount:Int? = null
)

data class JourneyCard(
    val journeyId: String, val title: String, val tripDate: String?,
    val versions: List<JourneyRevision>, val executionVersionId: String?, val legacy: Boolean
)

/** Pure grouping. Offering cloud revisions never changes the selected execution identity. */
object JourneyGrouping {
    private const val LEGACY_KEY = "@legacy"
    fun merge(remote: List<JourneyDto>, cached: List<TripSnapshot>, execution: TripSnapshot?, userId: String): List<JourneyCard> {
        data class Group(val id: String, var title: String, var date: String?, val revisions: MutableMap<String, JourneyRevision>)
        val groups = linkedMapOf<String, Group>()
        for (journey in remote) {
            val owned = journey.versions.filter { it.userId == userId && it.versionId.isNotBlank() }
            if (owned.isEmpty()) continue
            val key = journey.journeyId.takeIf { it.isNotBlank() } ?: LEGACY_KEY
            val group = groups.getOrPut(key) { Group(key, journey.title.ifBlank { "历史行程" }, journey.tripDate, linkedMapOf()) }
            for (version in owned) group.revisions[version.versionId] = JourneyRevision(
                version.versionId, version.versionNo, version.status, version.createdAt, version.summary, routePointCount=RouteCountLabel.savedRoutePoints(version))
        }
        val snapshots = (cached + listOfNotNull(execution)).filter { it.userId == userId }
            .sortedBy { it.fetchedAtMillis }
        for (snapshot in snapshots) {
            // A cloud legacy group can identify an old revision that had no identity in its local codec.
            val identified = snapshot.journeyId?.takeIf { it.isNotBlank() }
            val cloudGroup = groups.values.firstOrNull { snapshot.versionId in it.revisions }
            val key = cloudGroup?.id ?: identified ?: LEGACY_KEY
            val group = groups.getOrPut(key) { Group(key, snapshot.journeyTitle?.takeIf { it.isNotBlank() } ?: "历史行程", null, linkedMapOf()) }
            if (group.title == "历史行程") snapshot.journeyTitle?.takeIf { it.isNotBlank() }?.let { group.title = it }
            val previous = group.revisions[snapshot.versionId]
            group.revisions[snapshot.versionId] = JourneyRevision(snapshot.versionId, snapshot.versionNo, snapshot.status,
                snapshot.createdAt, if (snapshot.routeEstimatesAvailable) snapshot.summary else previous?.summary ?: snapshot.summary, snapshot, RouteCountLabel.routePoints(snapshot.routeStops) ?: previous?.routePointCount)
        }
        return groups.values.filter { it.revisions.isNotEmpty() }.map { group ->
            val revisions = group.revisions.values.sortedByDescending { it.versionNo }
            val date=group.date ?: revisions.firstNotNullOfOrNull { it.snapshot?.tripDate }
            JourneyCard(group.id, group.title, date, revisions,
                execution?.takeIf { it.userId == userId }?.versionId?.takeIf { it in group.revisions }, group.id == LEGACY_KEY ||
                    group.id.startsWith("legacy") || group.id.startsWith("J-history-"))
        }.sortedWith(compareByDescending<JourneyCard> { it.executionVersionId != null }
            .thenByDescending { it.versions.maxOf { revision -> revision.versionNo } })
    }
}
