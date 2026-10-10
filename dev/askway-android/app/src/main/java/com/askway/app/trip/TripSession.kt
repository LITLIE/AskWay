package com.askway.app.trip

/** Memory accelerator only. Room remains authoritative after process recreation. */
object TripSession {
    private var scope: String? = null
    private var executing: TripSnapshot? = null
    private var queried: TripSnapshot? = null
    @Synchronized fun activate(scopeKey: String) {
        if (scope != scopeKey) { scope = scopeKey; executing = null; queried = null }
    }
    @Synchronized fun offer(scopeKey: String, snapshot: TripSnapshot?) {
        if (scope != scopeKey) return
        queried = snapshot
        if (snapshot != null && isRefresh(executing,snapshot)) executing = snapshot
    }
    @Synchronized fun select(scopeKey: String, snapshot: TripSnapshot) {
        if (scope != scopeKey) return
        val chosen = freshest(scopeKey,snapshot)
        executing = chosen
        if (isRefresh(queried,chosen)) queried = chosen
    }
    /** Reopening a Room history row must not replace newer same-version content in memory. */
    @Synchronized fun freshest(scopeKey: String, requested: TripSnapshot): TripSnapshot {
        if (scope != scopeKey) return requested
        var chosen = requested
        for (candidate in listOf(executing,queried)) if (candidate != null && isRefresh(chosen,candidate)) chosen = candidate
        return chosen
    }
    private fun isRefresh(previous: TripSnapshot?, fresh: TripSnapshot): Boolean = previous != null &&
        previous.sameSelectionAs(fresh) && fresh.fetchedAtMillis >= previous.fetchedAtMillis &&
        !(fresh.fetchedAtMillis == previous.fetchedAtMillis && !previous.offline && fresh.offline)
    @Synchronized fun execution(scopeKey: String): TripSnapshot? = if (scope == scopeKey) executing else null
    @Synchronized fun latest(scopeKey: String): TripSnapshot? = if (scope == scopeKey) queried else null
    @Synchronized fun clear() { scope = null; executing = null; queried = null }
}
