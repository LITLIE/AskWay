package android.content.res;

import java.io.IOException;
import java.io.InputStream;
import java.io.ByteArrayInputStream;
import java.util.HashMap;
import java.util.Map;

public class AssetManager {
    public final Map<String, byte[]> files = new HashMap<>();
    public int descriptorAttempts = 0;
    public String[] list(String path) {
        return files.keySet().stream().filter(key -> key.startsWith(path + "/"))
            .map(key -> key.substring(path.length() + 1)).toArray(String[]::new);
    }

    public InputStream open(String path) throws IOException {
        if (!files.containsKey(path)) throw new IOException("Missing test asset");
        return new ByteArrayInputStream(files.get(path));
    }

    public AssetFileDescriptor openFd(String path) throws IOException {
        descriptorAttempts++;
        throw new IOException("This lifecycle harness has no bundled audio assets");
    }
}
