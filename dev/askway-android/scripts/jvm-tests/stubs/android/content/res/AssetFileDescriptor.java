package android.content.res;

import java.io.Closeable;
import java.io.FileDescriptor;

public class AssetFileDescriptor implements Closeable {
    public FileDescriptor getFileDescriptor() { throw new UnsupportedOperationException("No asset playback in this harness"); }
    public long getStartOffset() { return 0; }
    public long getLength() { return 0; }
    public void close() { }
}
