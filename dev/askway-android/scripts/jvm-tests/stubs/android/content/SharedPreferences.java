package android.content;

import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** In-memory Android persistence boundary; production AppPrefs controls all session transitions. */
public class SharedPreferences {
    private final Map<String, Object> values = new HashMap<>();
    public String getString(String key, String fallback) { return (String) values.getOrDefault(key, fallback); }
    public boolean getBoolean(String key, boolean fallback) { return (Boolean) values.getOrDefault(key, fallback); }
    public Editor edit() { return new Editor(); }
    public class Editor {
        private final Map<String, Object> changes = new HashMap<>();
        private final Set<String> removals = new HashSet<>();
        public Editor putString(String key, String value) { changes.put(key,value); return this; }
        public Editor putBoolean(String key, boolean value) { changes.put(key,value); return this; }
        public Editor remove(String key) { removals.add(key); return this; }
        public void apply() { removals.forEach(values::remove); values.putAll(changes); }
    }
}
