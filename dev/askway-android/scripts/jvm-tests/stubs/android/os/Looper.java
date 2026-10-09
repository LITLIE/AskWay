package android.os;

import java.util.Comparator;
import java.util.PriorityQueue;

/** Test-only monotonic clock. Posted work never runs synchronously inside post(). */
public final class Looper {
    private static final Looper MAIN = new Looper();
    private final PriorityQueue<Task> tasks = new PriorityQueue<>(
            Comparator.comparingLong((Task task) -> task.when).thenComparingLong(task -> task.order));
    private long now;
    private long order;

    private record Task(Handler owner, Runnable action, long when, long order) { }

    public static Looper getMainLooper() { return MAIN; }
    public static Looper myLooper() { return MAIN; }
    void enqueue(Handler owner, Runnable action, long delayMillis) {
        tasks.add(new Task(owner, action, now + Math.max(0, delayMillis), ++order));
    }
    void remove(Handler owner, Runnable action) {
        tasks.removeIf(task -> task.owner == owner && task.action == action);
    }
    public static void idle() { advanceBy(0); }
    public static void advanceBy(long millis) {
        if (millis < 0) throw new IllegalArgumentException("The test clock cannot move backwards");
        long target = MAIN.now + millis;
        while (!MAIN.tasks.isEmpty() && MAIN.tasks.peek().when <= target) {
            Task task = MAIN.tasks.remove();
            MAIN.now = task.when;
            task.action.run();
        }
        MAIN.now = target;
    }
    public static void reset() {
        MAIN.tasks.clear();
        MAIN.now = 0;
        MAIN.order = 0;
    }
}
