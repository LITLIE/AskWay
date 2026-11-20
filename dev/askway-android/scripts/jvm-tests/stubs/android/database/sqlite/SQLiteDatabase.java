package android.database.sqlite;

import android.database.DatabaseErrorHandler;
import java.io.File;

/** Path-only stand-in: never creates or queries a database. Actual Room verification remains device-only. */
public class SQLiteDatabase implements AutoCloseable {
    public interface CursorFactory {}
    private final String path;
    private SQLiteDatabase(String path) { this.path = path; }
    public String getPath() { return path; }
    public static SQLiteDatabase openOrCreateDatabase(File file, CursorFactory factory) { return new SQLiteDatabase(file.getPath()); }
    public static SQLiteDatabase openOrCreateDatabase(String path, CursorFactory factory, DatabaseErrorHandler handler) { return new SQLiteDatabase(path); }
    public static boolean deleteDatabase(File file) { return file.delete(); }
    public boolean enableWriteAheadLogging() { return true; }
    @Override public void close() {}
}
