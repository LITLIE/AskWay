package android.os;

public class Handler {
    private final Looper looper;

    public Handler(Looper looper) { this.looper = looper; }
    public boolean post(Runnable action) { return postDelayed(action, 0); }
    public boolean postDelayed(Runnable action, long delayMillis) {
        looper.enqueue(this, action, delayMillis);
        return true;
    }
    public void removeCallbacks(Runnable action) { looper.remove(this, action); }
}
