package android.speech.tts;

import android.content.Context;
import android.os.Bundle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Controllable platform boundary. Initialization and playback callbacks are independent events. */
public class TextToSpeech {
    public interface OnInitListener { void onInit(int status); }
    public static final int SUCCESS = 0;
    public static final int ERROR = -1;
    public static final int LANG_AVAILABLE = 0;
    public static final int LANG_NOT_SUPPORTED = -2;
    public static final int QUEUE_FLUSH = 0;
    private static final List<TextToSpeech> INSTANCES = new ArrayList<>();

    public record Utterance(String text, String id) { }
    private final OnInitListener initListener;
    private final List<Utterance> utterances = new ArrayList<>();
    private UtteranceProgressListener progressListener;
    private int shutdownCalls;
    private int languageCalls;

    public TextToSpeech(Context context, OnInitListener listener) {
        initListener = listener;
        INSTANCES.add(this);
    }
    public int setLanguage(Locale locale) {
        requireOpen();
        if (!Locale.CHINA.equals(locale)) throw new IllegalArgumentException("Expected Chinese TTS");
        languageCalls++;
        return LANG_AVAILABLE;
    }
    public int setOnUtteranceProgressListener(UtteranceProgressListener listener) {
        requireOpen();
        progressListener = listener;
        return SUCCESS;
    }
    public int speak(CharSequence text, int queueMode, Bundle params, String utteranceId) {
        requireOpen();
        if (queueMode != QUEUE_FLUSH) throw new IllegalArgumentException("Expected queue replacement");
        utterances.add(new Utterance(text.toString(), utteranceId));
        return SUCCESS;
    }
    public int stop() { return SUCCESS; }
    public void shutdown() { shutdownCalls++; }

    // Late callbacks remain deliverable after shutdown, just like already queued platform events.
    public void completeInit(int status) { initListener.onInit(status); }
    public void startLastUtterance() {
        requireOpen();
        if (progressListener == null || utterances.isEmpty()) throw new IllegalStateException("No queued utterance");
        progressListener.onStart(utterances.get(utterances.size() - 1).id());
    }
    public List<Utterance> getUtterances() { return List.copyOf(utterances); }
    public int getShutdownCalls() { return shutdownCalls; }
    public int getLanguageCalls() { return languageCalls; }
    public static List<TextToSpeech> instances() { return List.copyOf(INSTANCES); }
    public static void resetInstances() { INSTANCES.clear(); }
    private void requireOpen() {
        if (shutdownCalls != 0) throw new IllegalStateException("Engine is already shut down");
    }
}
