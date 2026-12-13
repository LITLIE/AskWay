# Anchor SDK reference observer, prepared only

Current implementation is `AnchorSdkObserver` with `AnchorProjection`, **classes-004**. No helper in this directory has connected JDI, used ADB, invoked a target method or written target fields. Device execution against new09a83 still requires explicit payload permission and a usable actual AskWay window. The f05 observer/source/classes/events remain untouched.

Pinned host APK SHA09a83e9f96672ad6bf35e48b07148c22731e1e6fdf29d44a15aaaf565830e001 defines the exact safe reference path:

```
RouteMapHost.online -> AmapViewWrapper.scene -> MapScene.markers
  HashMap/LinkedHashMap size + table
  bucket entry value + next only (key/hash never read)
  AmapViewWrapper$init$4$add$1.$marker
  com.amap.api.maps.model.Marker.uniqueID
```

Static javap and actual host DEX confirm MapScene.markers descriptor `Ljava/util/Map;`, the exact anonymous class and captured `$marker` descriptor `Lcom/amap/api/maps/model/Marker;`. DEX further confirms Marker extends BasePointOverlay, which extends BaseOverlay. Thus its BasePointOverlay view is the **same Java SDK object and same JDI uniqueID**, not a second delegate or a native address. `sdk_anchor_base_shape_ids` is explicitly marked `same_sdk_object_via_inheritance`; `native_shape_handle_read=false`. No MarkerOptions, geoPoint, position, overlayName/SDK ID, WeakReference referent, Spot/routeStopId/name/coord/vendor or native fields are read. No renderer/native lifetime claim is made.

Exact route snapshot boundary remains RouteMapHost.setAlongRoutePois `(List,String)V`, source86. Runtime resolves valid actual `locationsOfLine(86)` and reports the actual index; no JVM/Dex numeric index is a runtime filter. Already-loaded and ClassPrepare resolution are supported. Existing safe object/count/Polyline/turn-gap decorator snapshots and fit/path counters are retained. The new anchor IDs fill the earlier missing route-pin reference scope; `routeMarkers` still denotes only turn/gap decorations.

Known HashMap/LinkedHashMap field shapes are validated dynamically. Field metadata caches are isolated by actual ReferenceType mirror identity. Only whitelisted entry variants and the exact anonymous SDK wrapper are accepted. Unsupported maps/fields/signatures, size changes, cycles, bounds or base-type metadata produce an explicit incomplete projection with unknown counts/IDs null, never a fabricated0. A known validated empty map legitimately gives0 and empty lists.

Limits: at most32 map entries,64 table slots,64 node visits and64 distinct reference objects, including conservative16 root/collection/follow/location reference reservation plus observed Polyline/decorator references. These bounds can stop a larger graph before32 entries; current seven-anchor scenes fit. Both overlay lists are capped32. Read60ms/event-thread watchdog70ms; resume precedes JSON/logging, and actual resume_ms is measured. New helper timing and real anchor identities remain **unexecuted** until the approved device run.

Final25 positive/negative local JDI-proxy tests pass, exit0. They prove SDK/closure identity extraction, inheritance view, known empty/unknown map distinction, entry/bucket/reference bounds, no Spot contents, no key/SDK field/target method access, bad capture-signature rejection, same-name different-ReferenceType isolation, size mismatch, unknown base metadata, cycle rejection, duplicate reference counts and JSON privacy-key rejection. Original selfcheck001 caught the class-name cache problem; its old source/classes and compile/selfcheck records remain preserved. The first red compile also contained an ambiguous Field import, corrected without deleting the failure. These are preparation tests, not actual SDK evidence.

Final hashes: Observer66330b28e0d6966f26773751e6bfe68a6a58b71c49093632eb216285ea8f0973; Projection6a30d707340e48c21381eb4f519147c36087edd29cd2e460805e4c95cd491361; tests2928007a3f920222a7dafd96651c447396899334ece6eda1fc7315668c03e8b2. compile004 exit0 with no stderr and selfcheck004 contain actual command times. Existing JDK21 is read-only; all classes/temp/cache/logs stay in this workspace; UsePerfData is disabled.

After Root confirms the exact approved installed APK/hash, current app PID and exclusive65072 forward:

```powershell
& 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' '-XX:-UsePerfData' '-Djava.io.tmpdir=D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\anchor-sdk-observer-001' '--add-modules' 'jdk.jdi' '-cp' 'D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\anchor-sdk-observer-001\classes-004' AnchorSdkObserver '--port' '65072' '--log' 'events-anchor-001.jsonl'
```

stdin is phase safe_label / quit. Log is CREATE_NEW. Require actual resolved metadata, `anchor_projection_complete=true`, SDK anchor count/IDs and unchanged comparison within one connection; preserve partial first frames and measured resume times. Do not connect simultaneously with another JDI helper, compare IDs across sessions, or call a prepared result an actual acceptance pass.
