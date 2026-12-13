package com.askway.app.guide

import android.content.Context
import android.content.res.AssetFileDescriptor
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.security.MessageDigest

/** Main-thread player with generation-fenced callbacks and sentence-level TTS resume. */
class AudioPlayer(private val context: Context) {
    enum class State { IDLE, PREPARING, PLAYING, PAUSED, COMPLETED, ERROR }
    enum class Source { NONE, ASSET, TTS }
    interface Listener {
        fun onStateChanged(state: State)
        fun onSourceResolved(source: Source, attractionId: String)
        fun onPlaybackStarted(attractionId: String, requestId: Long)
        fun onProgress(positionMs: Int, durationMs: Int)
        fun onCompleted()
        fun onError(message: String)
    }
    var listener: Listener? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private val sequence = PlaybackSequence()
    private var mediaPlayer: MediaPlayer? = null
    private var descriptor: AssetFileDescriptor? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsInitEpoch = 0L
    private var pendingTtsGeneration: Long? = null
    private var activeUtteranceId: String? = null
    private var utteranceSerial = 0L
    private var progressRunnable: Runnable? = null
    private var prepareTimeout: Runnable? = null
    var source = Source.NONE; private set
    var currentState = State.IDLE; private set
    val isPlaying get() = currentState == State.PLAYING
    val isBusy get() = currentState == State.PLAYING || currentState == State.PREPARING || currentState == State.PAUSED

    /** Both text and bytes must match the narration packaged with this release. */
    fun hasAsset(attractionId: String, guideText: String?): Boolean = try {
        if (!attractionId.matches(Regex("[A-Za-z0-9_-]+")) || guideText.isNullOrBlank()) false
        else {
            val identity = context.assets.open("audio/$attractionId.sha256").bufferedReader(Charsets.UTF_8).use { it.readLines() }
            identity.size == 2 && identity[0] == sha256(guideText.toByteArray(Charsets.UTF_8)) &&
                context.assets.open("audio/$attractionId.mp3").use { sha256(it.readBytes()) } == identity[1]
        }
    } catch (_: Exception) { false }

    private fun sha256(bytes: ByteArray): String = MessageDigest.getInstance("SHA-256")
        .digest(bytes).joinToString("") { "%02x".format(it) }

    fun play(attractionId: String, guideText: String?) {
        stopResources()
        val request = sequence.begin(attractionId,guideText?.takeIf { it.isNotBlank() } ?: "该景点暂无讲解文本。")
        state(State.PREPARING)
        armTimeout(request)
        if (!hasAsset(attractionId,guideText) || !startAsset(attractionId,request)) startTts(request)
    }
    fun pause() {
        if (currentState == State.PREPARING) { stop(); return }
        if (!isPlaying) return
        sequence.pause()
        activeUtteranceId = null; pendingTtsGeneration = null
        stopProgress()
        try { if (source == Source.ASSET) mediaPlayer?.pause() else tts?.stop() }
        catch (_: Exception) { fail("暂停播放失败"); return }
        state(State.PAUSED)
    }
    fun resume() {
        if (currentState != State.PAUSED) return
        val request = sequence.resume()
        if (source == Source.ASSET) {
            try { mediaPlayer?.start() ?: error("播放器已释放"); started(request); startProgress(request) }
            catch (_: Exception) { fail("继续播放失败，请重新选择讲解") }
        } else { state(State.PREPARING); armTimeout(request); startTts(request) }
    }
    fun stop() {
        sequence.cancel(); stopResources(); source = Source.NONE; state(State.IDLE)
    }
    fun release() {
        listener = null
        stop()
        releaseTts()
    }

    private fun startAsset(id: String, request: Long): Boolean = try {
        val asset = context.assets.openFd("audio/$id.mp3")
        descriptor = asset
        val player = MediaPlayer()
        mediaPlayer = player
        player.setDataSource(asset.fileDescriptor,asset.startOffset,asset.length)
        source = Source.ASSET
        listener?.onSourceResolved(source,id)
        player.setOnPreparedListener {
            onMain {
                if (!sequence.accepts(request) || mediaPlayer !== player) return@onMain
                try { player.start(); started(request); startProgress(request) }
                catch (_: Exception) { releaseMedia(); startTts(request) }
            }
        }
        player.setOnCompletionListener {
            onMain {
                if (mediaPlayer !== player || currentState != State.PLAYING) return@onMain
                complete()
            }
        }
        player.setOnErrorListener { _,_,_ ->
            onMain {
                if (mediaPlayer === player) {
                    releaseMedia()
                    if (!sequence.started) startTts(request) else fail("音频播放中断，可手动重播")
                }
            }
            true
        }
        player.prepareAsync()
        true
    } catch (_: Exception) { releaseMedia(); false }

    private fun startTts(request: Long) {
        if (!sequence.accepts(request)) return
        source = Source.TTS
        listener?.onSourceResolved(source,sequence.attractionId ?: return)
        state(State.PREPARING)
        pendingTtsGeneration = request
        if (ttsReady) speakSegment(request) else ensureTts()
    }
    private fun ensureTts() {
        if (tts != null) return
        val initEpoch = ++ttsInitEpoch
        tts = TextToSpeech(context) { status ->
            // Always enqueue: even a synchronous init callback must run after tts has been assigned.
            mainHandler.post {
                if (initEpoch != ttsInitEpoch) return@post
                val language = try {
                    if (status == TextToSpeech.SUCCESS) tts?.setLanguage(Locale.CHINA) else TextToSpeech.LANG_NOT_SUPPORTED
                } catch (_: Exception) { TextToSpeech.LANG_NOT_SUPPORTED }
                ttsReady = status == TextToSpeech.SUCCESS && language != null && language >= TextToSpeech.LANG_AVAILABLE
                val request = pendingTtsGeneration
                if (!ttsReady) {
                    releaseTts()
                    if (request != null && sequence.accepts(request)) fail("系统中文语音不可用，请检查语音引擎")
                    return@post
                }
                if (request != null && sequence.accepts(request)) speakSegment(request)
            }
        }
    }
    private fun speakSegment(request: Long) {
        if (!sequence.accepts(request)) return
        pendingTtsGeneration = null
        val text = sequence.segment ?: run { complete(); return }
        val engine = tts ?: run { fail("系统语音未准备完成"); return }
        val utterance = "$request:${++utteranceSerial}"
        activeUtteranceId = utterance
        // Every sentence has its own queued-to-start boundary, including resumed sentences.
        state(State.PREPARING)
        armTimeout(request)
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) = onMain {
                if (utteranceId == activeUtteranceId && sequence.accepts(request)) started(request)
            }
            override fun onDone(utteranceId: String?) = onMain {
                if (utteranceId != activeUtteranceId || !sequence.accepts(request)) return@onMain
                if (sequence.finishSegment(request)) speakSegment(request) else complete()
            }
            @Deprecated("Android callback")
            override fun onError(utteranceId: String?) = onMain {
                if (utteranceId == activeUtteranceId && sequence.accepts(request)) fail("系统朗读失败，可手动重试")
            }
        })
        val result = try { engine.speak(text,TextToSpeech.QUEUE_FLUSH,Bundle(),utterance) } catch (_: Exception) { TextToSpeech.ERROR }
        if (result == TextToSpeech.ERROR) fail("语音朗读启动失败")
        // speak() returning SUCCESS only means queued; onStart is the success boundary.
    }
    private fun started(request: Long) {
        if (!sequence.accepts(request)) return
        clearTimeout()
        state(State.PLAYING)
        if (sequence.confirmStarted(request)) listener?.onPlaybackStarted(sequence.attractionId ?: return,request)
    }
    private fun complete() {
        clearTimeout(); stopProgress(); activeUtteranceId = null
        state(State.COMPLETED); listener?.onCompleted()
    }
    private fun fail(message: String) {
        sequence.cancel(); stopResources()
        state(State.ERROR); listener?.onError(message)
    }
    private fun armTimeout(request: Long) {
        clearTimeout()
        val timeout = Runnable { if (sequence.accepts(request) && currentState == State.PREPARING) fail("讲解准备超时，请手动重试") }
        prepareTimeout = timeout
        mainHandler.postDelayed(timeout,15_000)
    }
    private fun clearTimeout() { prepareTimeout?.let { mainHandler.removeCallbacks(it) }; prepareTimeout = null }
    private fun startProgress(request: Long) {
        stopProgress()
        val runnable = object : Runnable {
            override fun run() {
                if (!sequence.accepts(request) || !isPlaying) return
                val player = mediaPlayer ?: return
                try { listener?.onProgress(player.currentPosition,player.duration) } catch (_: Exception) { return }
                mainHandler.postDelayed(this,300)
            }
        }
        progressRunnable = runnable; mainHandler.post(runnable)
    }
    private fun stopProgress() { progressRunnable?.let { mainHandler.removeCallbacks(it) }; progressRunnable = null }
    private fun releaseMedia() {
        val player = mediaPlayer; mediaPlayer = null
        try { player?.setOnPreparedListener(null); player?.setOnCompletionListener(null); player?.setOnErrorListener(null); player?.release() } catch (_: Exception) { }
        try { descriptor?.close() } catch (_: Exception) { }
        descriptor = null
    }
    private fun releaseTts() {
        val engine = tts
        // Invalidate before shutdown: an already queued init callback must not touch a replacement.
        ttsInitEpoch++
        tts = null; ttsReady = false; pendingTtsGeneration = null
        try { engine?.shutdown() } catch (_: Exception) { }
    }
    private fun stopResources() {
        clearTimeout(); stopProgress(); releaseMedia()
        pendingTtsGeneration = null; activeUtteranceId = null
        // stop() cannot cancel a stalled engine initialization. A retry needs a fresh instance.
        // Keep initialized engines reusable when pausing, stopping, or selecting another guide.
        if (!ttsReady) releaseTts()
        else try { tts?.stop() } catch (_: Exception) { }
    }
    private fun state(value: State) { currentState = value; listener?.onStateChanged(value) }
    private fun onMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) block() else mainHandler.post { block() }
    }
}
