package android.media;

import java.io.FileDescriptor;

/** Signature-only boundary; these tests must never claim to exercise the platform MP3 decoder. */
public class MediaPlayer {
    public interface OnPreparedListener { void onPrepared(MediaPlayer player); }
    public interface OnCompletionListener { void onCompletion(MediaPlayer player); }
    public interface OnErrorListener { boolean onError(MediaPlayer player, int what, int extra); }

    public void setDataSource(FileDescriptor descriptor, long offset, long length) {
        throw new UnsupportedOperationException("Asset playback is outside the TTS lifecycle harness");
    }
    public void setOnPreparedListener(OnPreparedListener listener) { }
    public void setOnCompletionListener(OnCompletionListener listener) { }
    public void setOnErrorListener(OnErrorListener listener) { }
    public void prepareAsync() { throw new UnsupportedOperationException("No asset playback"); }
    public void start() { throw new UnsupportedOperationException("No asset playback"); }
    public void pause() { }
    public void release() { }
    public int getCurrentPosition() { return 0; }
    public int getDuration() { return 0; }
}
