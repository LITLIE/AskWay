package android.content;

import android.database.DatabaseErrorHandler;
import android.database.sqlite.SQLiteDatabase;
import java.io.File;

/** Only the documented delegation boundary is modeled. This is not an Android or SQLite runtime. */
public class ContextWrapper extends Context {
    private final Context base;
    public ContextWrapper(Context base) { this.base = base; }
    @Override public Context getApplicationContext() { return base.getApplicationContext(); }
    @Override public File getFilesDir() { return base.getFilesDir(); }
    @Override public File getDatabasePath(String name) { return base.getDatabasePath(name); }
    @Override public SQLiteDatabase openOrCreateDatabase(String name, int mode, SQLiteDatabase.CursorFactory factory) {
        return base.openOrCreateDatabase(name, mode, factory);
    }
    @Override public SQLiteDatabase openOrCreateDatabase(String name, int mode, SQLiteDatabase.CursorFactory factory, DatabaseErrorHandler handler) {
        return base.openOrCreateDatabase(name, mode, factory, handler);
    }
    @Override public boolean deleteDatabase(String name) { return base.deleteDatabase(name); }
    @Override public String[] databaseList() { return base.databaseList(); }
}
