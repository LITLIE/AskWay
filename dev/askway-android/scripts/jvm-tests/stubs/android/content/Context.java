package android.content;

import android.content.res.AssetManager;
import android.database.DatabaseErrorHandler;
import android.database.sqlite.SQLiteDatabase;
import java.io.File;

/** Test-only platform boundary: lifecycle tests deliberately select the TTS fallback. */
public class Context {
    public static final int MODE_PRIVATE = 0;
    public static final int MODE_ENABLE_WRITE_AHEAD_LOGGING = 8;
    public File getFilesDir() { return new File(System.getProperty("java.io.tmpdir"), "android-stub-files"); }
    public File getDatabasePath(String name) { return new File(getFilesDir(), "databases/" + name); }
    public SQLiteDatabase openOrCreateDatabase(String name, int mode, SQLiteDatabase.CursorFactory factory) {
        return SQLiteDatabase.openOrCreateDatabase(getDatabasePath(name), factory);
    }
    public SQLiteDatabase openOrCreateDatabase(String name, int mode, SQLiteDatabase.CursorFactory factory, DatabaseErrorHandler handler) {
        return SQLiteDatabase.openOrCreateDatabase(getDatabasePath(name).getPath(), factory, handler);
    }
    public boolean deleteDatabase(String name) { return SQLiteDatabase.deleteDatabase(getDatabasePath(name)); }
    public String[] databaseList() { return new String[0]; }
    private final SharedPreferences preferences = new SharedPreferences();
    public Context getApplicationContext() { return this; }
    public SharedPreferences getSharedPreferences(String name, int mode) { return preferences; }
    private final AssetManager assets = new AssetManager();

    public AssetManager getAssets() {
        return assets;
    }
}
