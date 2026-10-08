package com.askway.app.trip

/** Memory accelerator only. Room remains authoritative after process recreation. */
object TripSession {
    private var scope: String? = null
    private var executing: TripSnapshot? = null
    private var queried: TripSnapshot? = null
    @Synchronized fun activate(scopeKey: String) {
        if (scope != scopeKey) { scope = scopeKey; executing = null; queried = null }
    }
    @Synchronized fun offer(scopeKey: String, snapshot: TripSnapshot?) { if (scope == scopeKey) queried = snapshot }
    @Synchronized fun select(scopeKey: String, snapshot: TripSnapshot) { if (scope == scopeKey) executing = snapshot }
    @Synchronized fun execution(scopeKey: String): TripSnapshot? = if (scope == scopeKey) executing else null
    @Synchronized fun latest(scopeKey: String): TripSnapshot? = if (scope == scopeKey) queried else null
    @Synchronized fun clear() { scope = null; executing = null; queried = null }
}
