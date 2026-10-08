package android.content.res;

import java.io.IOException;

public class AssetManager {
    public String[] list(String path) {
        return new String[0];
    }

    public AssetFileDescriptor openFd(String path) throws IOException {
        throw new IOException("This lifecycle harness has no bundled audio assets");
    }
}
