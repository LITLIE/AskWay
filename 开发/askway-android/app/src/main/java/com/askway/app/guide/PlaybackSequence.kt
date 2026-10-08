package com.askway.app.guide

/** Request identity and sentence cursor shared by asset/TTS paths; no Android dependency. */
class PlaybackSequence {
    var generation: Long = 0; private set
    var attractionId: String? = null; private set
    var started = false; private set
    var paused = false; private set
    private var segments: List<String> = emptyList()
    private var index = 0
    val segment: String? get() = segments.getOrNull(index)
    fun begin(id: String, text: String): Long {
        generation++; attractionId = id; started = false; paused = false; index = 0
        segments = Regex("[^。！？!?\\n]+[。！？!?]?").findAll(text).map { it.value.trim() }.filter { it.isNotEmpty() }
            .flatMap { it.chunked(1000).asSequence() }.toList()
        return generation
    }
    fun accepts(id: Long) = id == generation && attractionId != null && !paused
    fun confirmStarted(id: Long): Boolean {
        if (!accepts(id) || started) return false
        started = true; return true
    }
    fun finishSegment(id: Long): Boolean {
        if (!accepts(id)) return false
        index++; return segment != null
    }
    fun pause() { generation++; paused = true }
    fun resume(): Long { generation++; paused = false; return generation }
    fun cancel() { generation++; attractionId = null; segments = emptyList(); index = 0; started = false; paused = false }
}
