package com.askway.app.guide

/** View/version changes discard current work while the journey engine retains its visit budget. */
class AlongRouteReminderSession(val engine: AlongRouteReminderEngine=AlongRouteReminderEngine(),
    val motion: AlongRouteReminderMotion=AlongRouteReminderMotion()) {
    fun clearCurrent() {engine.clearPending();motion.reset()}
}
object AlongRouteReminderSessions {
    private const val MAX_SESSIONS=128
    private var activeOwner: String?=null
    private val sessions=linkedMapOf<String,AlongRouteReminderSession>()
    /** Only session activation may change the owner. A late old-owner lookup cannot clear current visit budgets. */
    @Synchronized fun forJourney(owner: String,journeyId: String?): AlongRouteReminderSession? {
        if(owner!=activeOwner || owner.isBlank() || journeyId.isNullOrBlank() || journeyId.length>128) return null
        sessions[journeyId]?.let {return it}
        if(sessions.size>=MAX_SESSIONS) return null
        return AlongRouteReminderSession().also {sessions[journeyId]=it}
    }
    @Synchronized fun activateOwner(owner: String?) {
        val current=owner?.takeIf {it.isNotBlank() && it.length<=256}
        if(current!=activeOwner) {sessions.clear();activeOwner=current}
    }
    @Synchronized fun clear() {sessions.clear();activeOwner=null}
}
