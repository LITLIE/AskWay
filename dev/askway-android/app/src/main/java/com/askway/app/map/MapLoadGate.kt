package com.askway.app.map

/** SDK-independent foreground loading clock and terminal callback guard. */
class MapLoadGate(private val timeoutMs: Long = 12_000) {
    enum class State { LOADING, READY, FAILED, DESTROYED }
    var state = State.LOADING; private set
    private var foregroundStart: Long? = null
    private var elapsed = 0L
    private var measured = false
    val canRender get() = state == State.READY && measured && foregroundStart != null
    fun resume(now: Long) { if (state !in listOf(State.FAILED,State.DESTROYED) && foregroundStart == null) foregroundStart = now }
    fun pause(now: Long) {
        foregroundStart?.let { elapsed += (now - it).coerceAtLeast(0) }
        foregroundStart = null
    }
    fun measure(width: Int, height: Int) { measured = width > 0 && height > 0 }
    fun loaded(): Boolean {
        if (state != State.LOADING) return false
        state = State.READY; return true
    }
    fun fail() { if (state != State.DESTROYED) { state = State.FAILED; foregroundStart = null } }
    fun destroy() { state = State.DESTROYED; foregroundStart = null }
    fun remaining(now: Long): Long? {
        val start = foregroundStart ?: return null
        return if (state == State.LOADING) (timeoutMs - elapsed - (now - start).coerceAtLeast(0)).coerceAtLeast(0) else null
    }
    fun timeout(now: Long): Boolean {
        if (remaining(now) == 0L) { fail(); return true }
        return false
    }
}
