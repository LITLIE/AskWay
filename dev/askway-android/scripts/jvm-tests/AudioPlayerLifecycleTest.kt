package com.askway.app.guide

import android.content.Context
import android.os.Looper
import android.speech.tts.TextToSpeech
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test

/** Runs the production AudioPlayer with controllable platform APIs, not a substitute player. */
class AudioPlayerLifecycleTest {
    private lateinit var player: AudioPlayer
    private lateinit var context: Context
    private val startedGuides = mutableListOf<String>()
    private val errors = mutableListOf<String>()

    @Before fun setUp() {
        Looper.reset()
        TextToSpeech.resetInstances()
        context = Context()
        player = AudioPlayer(context)
        player.listener = object : AudioPlayer.Listener {
            override fun onStateChanged(state: AudioPlayer.State) { }
            override fun onSourceResolved(source: AudioPlayer.Source, attractionId: String) { }
            override fun onPlaybackStarted(attractionId: String, requestId: Long) { startedGuides.add(attractionId) }
            override fun onProgress(positionMs: Int, durationMs: Int) { }
            override fun onCompleted() { }
            override fun onError(message: String) { errors.add(message) }
        }
    }

    @Test fun editedGuideMustNotOpenOldBundledAudio() {
        context.assets.files["audio/ZS-001.mp3"] = byteArrayOf(1,2,3)
        player.play("ZS-001", "管理员刚刚更新的讲解。")
        assertEquals("An ID match alone cannot authorize stale narration", 0, context.assets.descriptorAttempts)
        val engine = TextToSpeech.instances().single()
        engine.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        assertEquals(listOf("管理员刚刚更新的讲解。"), engine.utterances.map { it.text() })
    }

    @Test fun bundledAudioRequiresBothOriginalTextAndOriginalBytes() {
        val text = "原始讲解。"
        val bytes = byteArrayOf(1,2,3)
        fun hash(value: ByteArray) = java.security.MessageDigest.getInstance("SHA-256")
            .digest(value).joinToString("") { "%02x".format(it) }
        context.assets.files["audio/ZS-001.mp3"] = bytes
        context.assets.files["audio/ZS-001.sha256"] = "${hash(text.toByteArray())}\n${hash(bytes)}\n".toByteArray()
        assertTrue(player.hasAsset("ZS-001", text))
        assertFalse(player.hasAsset("ZS-001", "修改后的讲解。"))
        assertFalse(player.hasAsset("ZS-001", ""))
        assertFalse(player.hasAsset("../ZS-001", text))
        context.assets.files["audio/ZS-001.mp3"] = byteArrayOf(4,5,6)
        assertFalse(player.hasAsset("ZS-001", text))
    }

    @After fun tearDown() {
        player.release()
        Looper.reset()
        TextToSpeech.resetInstances()
    }

    @Test fun initializationTimeoutAllowsRetryToStartWithANewEngine() {
        player.play("first", "首次讲解。")
        val abandoned = TextToSpeech.instances().single()
        Looper.advanceBy(15_000)
        assertEquals(AudioPlayer.State.ERROR, player.currentState)
        assertTrue(errors.single().contains("超时"))
        assertTrue(startedGuides.isEmpty())

        player.play("retry", "重试讲解。")
        assertEquals("A timed-out initialization must not capture the retry", 2, TextToSpeech.instances().size)
        val retry = TextToSpeech.instances().last()
        assertEquals(1, abandoned.shutdownCalls)
        retry.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        assertEquals(listOf("重试讲解。"), retry.utterances.map { it.text() })
        assertEquals(AudioPlayer.State.PREPARING, player.currentState)
        retry.startLastUtterance()
        assertEquals(AudioPlayer.State.PLAYING, player.currentState)
        assertEquals(listOf("retry"), startedGuides)
    }

    @Test fun cancelledInitializationSuccessCannotStartTheReplacementGuide() {
        player.play("old", "旧讲解。")
        val old = TextToSpeech.instances().single()
        player.pause() // The Fragment pauses the player while it is still preparing.
        assertEquals(AudioPlayer.State.IDLE, player.currentState)
        player.play("new", "新讲解。")
        assertEquals(2, TextToSpeech.instances().size)
        val replacement = TextToSpeech.instances().last()

        old.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        assertEquals(AudioPlayer.State.PREPARING, player.currentState)
        assertTrue(startedGuides.isEmpty())
        assertTrue(old.utterances.isEmpty())
        assertTrue(replacement.utterances.isEmpty())
        assertEquals(0, replacement.languageCalls)

        replacement.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        replacement.startLastUtterance()
        assertEquals(listOf("new"), startedGuides)
        assertEquals(listOf("新讲解。"), replacement.utterances.map { it.text() })
        assertTrue(errors.isEmpty())
    }

    @Test fun cancelledInitializationFailureCannotReleaseAReadyReplacement() {
        player.play("old", "旧讲解。")
        val old = TextToSpeech.instances().single()
        player.stop()
        player.play("new", "新讲解。")
        assertEquals(2, TextToSpeech.instances().size)
        val replacement = TextToSpeech.instances().last()
        replacement.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        replacement.startLastUtterance()

        old.completeInit(TextToSpeech.ERROR)
        Looper.idle()
        assertEquals(AudioPlayer.State.PLAYING, player.currentState)
        assertEquals(AudioPlayer.Source.TTS, player.source)
        assertEquals(0, replacement.shutdownCalls)
        assertEquals(listOf("new"), startedGuides)
        assertTrue(errors.isEmpty())
    }

    @Test fun readyEngineIsReusedForResumeAndTheNextGuide() {
        player.play("first", "第一条讲解。")
        val engine = TextToSpeech.instances().single()
        engine.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        engine.startLastUtterance()
        player.pause()
        assertEquals(AudioPlayer.State.PAUSED, player.currentState)
        player.resume()
        engine.startLastUtterance()
        assertEquals(AudioPlayer.State.PLAYING, player.currentState)
        assertEquals(listOf("first"), startedGuides)

        player.play("next", "下一条讲解。")
        assertEquals(1, TextToSpeech.instances().size)
        assertEquals(0, engine.shutdownCalls)
        assertEquals(1, engine.languageCalls)
        assertEquals("下一条讲解。", engine.utterances.last().text())
        engine.startLastUtterance()
        assertEquals(listOf("first", "next"), startedGuides)
        assertTrue(errors.isEmpty())
    }

    @Test fun releaseRejectsAnAlreadyQueuedInitializationCallback() {
        player.play("discarded", "不应播放。")
        val engine = TextToSpeech.instances().single()
        engine.completeInit(TextToSpeech.SUCCESS) // AudioPlayer posts the callback onto its main Handler.
        player.release()
        Looper.idle()
        assertEquals(AudioPlayer.State.IDLE, player.currentState)
        assertEquals(1, engine.shutdownCalls)
        assertEquals(0, engine.languageCalls)
        assertTrue(engine.utterances.isEmpty())
        assertTrue(startedGuides.isEmpty())
        assertTrue(errors.isEmpty())
    }

    @Test fun explicitInitializationFailureRemainsRetryable() {
        player.play("failed", "失败讲解。")
        val failed = TextToSpeech.instances().single()
        failed.completeInit(TextToSpeech.ERROR)
        Looper.idle()
        assertEquals(AudioPlayer.State.ERROR, player.currentState)
        assertEquals(1, failed.shutdownCalls)

        player.play("retry", "可重试。")
        assertEquals(2, TextToSpeech.instances().size)
        val replacement = TextToSpeech.instances().last()
        replacement.completeInit(TextToSpeech.SUCCESS)
        Looper.idle()
        replacement.startLastUtterance()
        assertEquals(AudioPlayer.State.PLAYING, player.currentState)
        assertEquals(listOf("retry"), startedGuides)
    }

    @Test fun eachQueuedSentenceMustStartBeforeTimeoutAndLateCallbackCannotReplaceRetry() {
        player.play("first", "第一句。第二句。")
        val engine = TextToSpeech.instances().single()
        engine.completeInit(TextToSpeech.SUCCESS); Looper.idle(); engine.startLastUtterance()
        val listenerField = engine.javaClass.getDeclaredField("progressListener").apply { isAccessible = true }
        val firstCallback = listenerField.get(engine) as android.speech.tts.UtteranceProgressListener
        firstCallback.onDone(engine.utterances.last().id())
        val lateCallback = listenerField.get(engine) as android.speech.tts.UtteranceProgressListener
        val lateId = engine.utterances.last().id()
        Looper.advanceBy(15_000)
        assertEquals(AudioPlayer.State.ERROR,player.currentState)
        assertFalse(player.isBusy)
        assertTrue(errors.last().contains("超时"))
        player.play("retry", "重新播放。")
        engine.startLastUtterance()
        lateCallback.onStart(lateId); lateCallback.onError(lateId); lateCallback.onDone(lateId)
        assertEquals(AudioPlayer.State.PLAYING,player.currentState)
        assertEquals(listOf("first","retry"),startedGuides)
    }
}
