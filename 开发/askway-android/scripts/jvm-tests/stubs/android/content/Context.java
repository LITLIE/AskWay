package android.content;

import android.content.res.AssetManager;

/** Test-only platform boundary: lifecycle tests deliberately select the TTS fallback. */
public class Context {
    private final AssetManager assets = new AssetManager();

    public AssetManager getAssets() {
        return assets;
    }
}
