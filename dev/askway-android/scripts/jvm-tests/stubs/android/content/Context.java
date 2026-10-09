package android.content;

import android.content.res.AssetManager;

/** Test-only platform boundary: lifecycle tests deliberately select the TTS fallback. */
public class Context {
    public static final int MODE_PRIVATE = 0;
    private final SharedPreferences preferences = new SharedPreferences();
    public Context getApplicationContext() { return this; }
    public SharedPreferences getSharedPreferences(String name, int mode) { return preferences; }
    private final AssetManager assets = new AssetManager();

    public AssetManager getAssets() {
        return assets;
    }
}
