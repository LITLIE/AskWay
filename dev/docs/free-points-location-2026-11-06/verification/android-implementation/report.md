# Android G2 implementation and validation

Status: DONE_WITH_CONCERNS after the R3 POI wire-contract correction. Current handoff: 225 standard tests / 28 suites, 243 independent JVM tests, and APK SHA256 `1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16`. The R3 appendix below supersedes earlier artifact/count summaries; R2 and all prior checks remain archived. Scoped review and actual device/search acceptance are coordinated by root. Existing G1 before-images and APK remain preserved. No commits, ADB, instrumentation execution, dependency downloads, key-content reads, additional agents, or external write commands were used by this worker.

## Implemented behavior

- `RouteStopEditState` owns a local copy of the G1 route array, stable `stopId` targets, session/scope/pref identity and sequence fences. Candidate preview does not modify the draft; explicit confirmation changes the local draft; only Apply calls `PlanningRepository.editField("routeStops", entireArray)`. Endpoint identity/roles and waypoint stop/stay/note survive replacement and reorder. Endpoints cannot move/delete; up to five waypoints may be added. Manual library edits follow the original downgrade rule. Invalid/unresolved/duplicate routes fail before a condition request.
- Cancel writes nothing. Failed or uncertain apply retains the local draft. The modal exposes the original `PlanningRepository.retry()` read/reconciliation flow, displays the recovered server route separately, and requires explicit user review/application; it never automatically resubmits. Concurrent apply and stale scope/pref/session/sequence completions are rejected.
- `RouteStopEditorDialog` / `RouteStopAdapter` provide target selection, 48 dp Material controls, RecyclerView/ItemTouchHelper waypoint drag, up/down alternatives, local library/manual coordinate fallback, search, real AMap long press, and my-location candidate acquisition for all three roles. Unverified disclosure remains visible. Planning origin/destination actions now open this editor; no legacy scalar origin/destination write remains in that UI.
- The planning map is in its own card and available before a generated plan. AMap long press alone provides GCJ02 map candidates. The schematic never manufactures geographic coordinates. Failed/unconfigured map use keeps library/search/manual options.
- Typed `AskWayApi.searchPlaces` uses existing authenticated POST `api/map/poi`. DTO response retains `{total,items,searchStatus,reasonCode}`. `UNCONFIGURED` displays no-key, `RATE_LIMITED` rate-limit, and normal empty/local/network/degraded states remain distinguishable. Search data stays in memory. The selected projection contains only name, coordinate, source and a validated real library identity. Amap supplier IDs/addresses/telephone/rating/openTime are never projected. Estimate results must match downloaded catalog ID + exact name + GCJ02 coordinate. Incomplete or text-valued provider coordinates use the existing strict coordinate adapter, so they cannot silently become zero; explicit numeric (0,0) remains valid.
- Search defaults to 300 ms debounce, cancels prior requests, guards scope + prefId + edit session + stable target + sequence, and rejects stale result selection. The Android IME dispatch rechecks composing spans after the debounce delay, covering IMEs that attach spans after the text callback. Reorder, target change, close and pause cancel pending dispatch/results.
- `ForegroundLocationController` reuses the system `LocationManager` 3-second stream and the existing unique WGS84→GCJ02 boundary. Start/stop are idempotent; only a visible page subscribes. Pause/hide/logout/destroy stop subscriptions; generation fences reject old callbacks. Permission requests are independent of map privacy consent. Display accepts valid positive accuracy up to 30 seconds without a 50 m display ceiling; precise selection additionally requires Android fine permission and <=50 m. Original `LocationFixGate` guide threshold remains unchanged.
- The planning and trip pages have location preview, one-shot recenter and follow controls. Map controls never enable automatic voice guide; the trip page shares the one stream with guide only when the original explicit guide toggle is active and strict permission/fix checks pass. Follow defaults/reset to off on page hiding; gestures exit follow, program camera operations do not. Overview and pick mode exit follow. Stopping preview clears location layers and follow state.
- `AmapViewWrapper` has independent candidate marker, blue location dot, meter-based accuracy circle and route layers. Candidate/fix updates do not recreate the SDK or clear/refit route geometry. SDK long-click/touch interfaces were checked with read-only `javap` against the installed AMap 10.0.600 jar. Actual emulator/phone gesture and location acceptance remains a device-level observation, not inferred from JVM tests.

## Test-first evidence

All JVM commands use the existing JDK and workspace dependency jars only:

```powershell
$env:TEMP='D:\AAA大三上\软件工程\.agent_tmp'
$env:TMP=$env:TEMP
$env:PSModuleAnalysisCachePath='D:\AAA大三上\软件工程\.agent_cache\ps-cache'
# Working directory: D:\AAA大三上\软件工程\问途立项\dev\askway-android
.\scripts\run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName <run-name>
```

| Run name | Exit | Executed tests | Result |
|---|---:|---:|---|
| g2-location-red | 1 | 189 | Expected 1 failure: old <=50 m policy rejected coarse display. |
| g2-editor-red | 1 | 195 | Expected 7 failures: no-op editor API shell and coarse display. |
| g2-lifecycle-red | 1 | 200 | Expected 4 failures: follow/recenter and missing foreground source start behavior; editor/display now green. |
| g2-search-red | 1 | 203 | Expected 3 failures: debounce/publication, state classification and selection projection missing in API shell. |
| g2-pure-green-1 | 0 | 207 | All pass, including shared synthetic fixture. |
| g2-input-reconcile-red | 1 | 210 | Expected 2 failures: incomplete provider coordinate manufactured zero; reconciliation shell did not read. |
| g2-pure-final | 0 | 212 | All pass; includes late noncooperative transport, exact whole-array repository submission and reconciliation without another write. |
| g2-pure-final-cross | 0 | 212 | All pass with actual G1 browser export: TripLatestDto → TripRepository → OwnedSnapshotCodec → TripCacheRepository → restore, four ordered anchors checked. |

Full per-run `tests.log`, `compile.log`, and stub compilation logs are copied beneath this report's `jvm/<run-name>/`. Original isolated classes/logs are under `askway-android/.agent_tmp/pure-jvm-tests/<run-name>/`. API shells were replaced with production behavior only after observing their functional assertion failures. Initial shell warnings are retained in red evidence. Final JVM compile has no Kotlin diagnostic warnings; JVM launcher environment notices are not test failures.

`PointSelectionSharedContractTest` reads root-owned `dev/fixtures/point-selection-location.json` directly. It exercises all 3 roles × 3 selection sources, selected identity/stay/note/source, location 30-second/50-meter/coarse/future/zero boundaries, NaN/Infinity/duplicates, camera events and the shared coordinate conversion examples. New production/test classes are registered in the explicit pure-JVM runner source/class lists. The standard Android suite and independent JVM suite overlap and must not be added together.

## Android verification and artifact

Gradle was run only after root granted an exclusive slot, via the audited offline workspace wrapper:

```powershell
# Working directory: D:\AAA大三上\软件工程\问途立项\dev
.\scripts\build-android-workspace.ps1 -Task ':app:assembleDebug'
.\scripts\build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
```

- `assemble-1.log`: exit 0, 52 seconds. First review APK SHA256 `2BD3820077B1E75259DE82B5AC6C6EDA4998F6E7034C3930418B0DF07DD41C96`, 47,232,990 bytes; superseded by final delivery below.
- `standard-1.log` and `standard-1/summary.json` / archived XML: exit 0, all 31 tasks executed, 192 tests / 23 suites / 0 failures / 0 errors. This was freshly executed, not a count from stale XML.
- `assemble-final.log`: exit 0, 50 seconds after reconciliation and coordinate fixes; `assemble-final-ime.log`: exit 0, 47 seconds after IME dispatch hardening. Both are retained as intermediate build evidence.
- `standard-final.log` and `standard-final/summary.json` / archived XML: exit 0, 79 seconds, all 31 tasks executed, **197 tests / 23 suites / 0 failures / 0 errors**. Original G1 real browser export is set through `ASKWAY_ROUTE_STOPS_EXPORT=.../docs/route-stops-2026-11-05/browser/final-2/cross-end.json`, preserving cross-end regression. Existing nullable-platform-type warnings remain in three pre-existing G1 test source lines; the pre-existing PlanningFragment unnecessary-safe-call warning also remains. No new final-source compiler warning was introduced.
- `assemble-delivery.log`: exit 0, 13 seconds. Final APK `D:\AAA大三上\软件工程\问途立项\dev\askway-android\app\build\outputs\apk\debug\app-debug.apk`, **SHA256 `d67b4510c6b82bc5c8b5eab86c0c4dc9dbc8667bea5763a8ca0c5df031512a1a`**, **47,583,445 bytes**, last write **2026-11-06T00:42:40.4593252Z**. `delivery.json` records these exact artifact values. Root was notified and the exclusive Gradle slot released after successful completion. Source was frozen at this handoff.

Package `com.askway.app`, version `0.4.2`/7, signing configuration, proof/idempotency paths, Room version/migrations and the existing single coordinate transform were not changed.

## Actual Room instrumentation source and device gap

`app/src/androidTest/java/com/askway/app/trip/RouteStopRoomRecoveryTest.kt` uses only already-declared Android test dependencies. It creates a real isolated disk DB through a ContextWrapper, production `RoomTripCacheStore`, `TripCacheRepository` and `OwnedSnapshotCodec`; writes selected facts, closes the actual AppDatabase, resets only the test-owned singleton reference through test-only reflection, reopens from disk, and asserts exact selected route fields, stay events, owner/server scope and version isolation. It restores the original singleton after the test and deletes only its exact test-created DB directory. No production reset or test-backdoor API was added.

Execution is **not claimed**: root confirmed the required offline androidTest dependency jars are absent from both workspace and external read-only Gradle caches. No dependencies were downloaded. Root owns the authorized MuMu production-app/Room disk acceptance alternative and the user retains physical-phone acceptance. Real SDK map/gesture/location, Chinese IME, permission-system-off scenarios, process death/offline/cover-install and G2 cross-device persistence must be reported using root's actual device observations; this worker performed no ADB or UI tool operations.

## Touched/new files and recovery

`files.json` lists only Android G2 changes compared with T0 before-images (not all uncommitted G1 Git differences), with before/current SHA256 and status `modified` or `new`. It is the exact new-path/touched-path manifest. Every modified existing file retains its original under `D:\AAA大三上\软件工程\.agent_tmp\askway-g2\before\files\`; new paths are explicitly identified for G2-only rollback. No G1 archive, baseline source, rejected-cleanup directory or external cache was removed.

The generated JVM/Gradle products remain inside the authorized workspace. This report, file manifest, red/green evidence and standard XML are under the assigned Android evidence directory. Root should integrate these results into global docs rather than count unexecuted instrumentation or device scenarios as passed.

The T0 comparison records **14 modified existing files and 15 new Android files**. Existing G1-only uncommitted files are excluded from this count. The new paths, all beneath `dev/askway-android/`, are:

- `app/src/main/java/com/askway/app/data/dto/PlaceSearchDto.kt`
- `app/src/main/java/com/askway/app/location/ForegroundLocationController.kt`
- `app/src/main/java/com/askway/app/location/LocationDisplayGate.kt`
- `app/src/main/java/com/askway/app/map/MapFollowState.kt`
- `app/src/main/java/com/askway/app/planning/PlaceSearchRepository.kt`
- `app/src/main/java/com/askway/app/planning/RouteStopAdapter.kt`
- `app/src/main/java/com/askway/app/planning/RouteStopEditState.kt`
- `app/src/main/java/com/askway/app/planning/RouteStopEditorDialog.kt`
- `app/src/test/java/com/askway/app/location/ForegroundLocationControllerTest.kt`
- `app/src/test/java/com/askway/app/location/LocationDisplayGateTest.kt`
- `app/src/test/java/com/askway/app/map/MapFollowStateTest.kt`
- `app/src/test/java/com/askway/app/planning/PlaceSearchRepositoryTest.kt`
- `app/src/test/java/com/askway/app/planning/PointSelectionSharedContractTest.kt`
- `app/src/test/java/com/askway/app/planning/RouteStopEditStateTest.kt`
- `app/src/androidTest/java/com/askway/app/trip/RouteStopRoomRecoveryTest.kt`

Modified files are AskWayApi, LocationManager, PermissionHelper, AmapViewWrapper, RouteMapHost, PlanningFragment, TripDetailFragment, both planning/detail XML layouts, PlanningRepositoryTest, three existing AskWayApi test fakes (TripRepositoryTest / ContentRefreshTest / RouteStopCacheRoundtripTest), and the Android pure JVM runner. Exact paths and hashes are in `files.json`.

No implementation blocker remains in this slice. The concerns are explicit evidence limits: Android instrumentation source has not been compiled/executed because required offline test artifacts are absent; root must finish authorized actual-app emulator acceptance and the user retains physical-phone acceptance. Search/position/camera tests establish production state logic and request/selection fences, not successful live provider/SDK/device behavior. Final proof/signature and cross-platform/device reports are integrated by root under the agreed ownership split.

## Review round 1: F1–F5 corrections and final handoff

The independent review identified integration defects not established by the initial isolated state tests. All five were addressed individually with functional red→green evidence; prior evidence remains archived as the initial handoff. `delivery-initial.json` and `files-initial.json` preserve its artifact and 29-file hash manifest. The current `delivery.json` and `files.json` are the corrected handoff.

- **F1 — guide continuity:** the production foreground controller emits typed REJECTED / FAILED / EXPIRED events, independently of successful display status. `GuideLocationConsumer`, used by TripDetailFragment with the original `LocationFixGate`, consumes these events and resets the actual TriggerEngine observation run. Source failure also reaches the original fallback/guide-status path. A silent gap is checked before a subsequent fix as well as by F2's timer. `ForegroundGuideIntegrationTest` drives the real controller → real guide consumer → TriggerEngine composition: two hits followed by duplicate, backwards, invalid/future/stale/nonpositive-accuracy fixes, source failure, silent expiry or lost fine permission cannot make the next fix trigger; three ordinary fresh precise observations still trigger. Coarse fixes still reach the map; map-only use never enables guide.
- **F2 — visible expiry:** `CallbackScheduler` is required by the controller and both production pages supply `ViewCallbackScheduler`. Accepted samples schedule expiry at their monotonic timestamp + 30,001 ms, preserving the inclusive 30,000 ms validity boundary. Timer cancellation and stream-generation/expiry-sequence/sample checks reject superseded, paused, stopped or old-scope work. Both pages and the open editor remove the old location layer and show “位置已过期，等待新位置”; expired events reset guide continuity and clear follow state. Clock-controlled tests deliver cancelled callbacks deliberately and verify they cannot clear a replacement fix.
- **F3 — native gesture recognition:** `RouteMapHost.dispatchTouchEvent` now feeds native action/position/time/pointer count into production `MapTouchGestures`, configured from Android ViewConfiguration. Stationary double-tap, drag and two-pointer pinch/rotation all emit the user-gesture exit from follow. Single taps, long press and programmatic camera events do not. Touch history resets on cancellation, pause and clear. Tests exercise the recognizer's touch sequences rather than only directly sending a MapFollowState event. They do not claim live SDK gesture acceptance.
- **F4 — input ownership:** production `RouteStopInputController` owns delayed EditText dispatch, composition polling, and the network search session together. Alternate my-location/library/manual/map/stay acquisition cancels pending work before beginning a new identity. A generation guard blocks already-dequeued old callbacks from obtaining a new identity. Source changes also exit prior map pick mode. Tests exercise pending debounce and composition timers followed by each acquisition, cancelled callbacks, and a late noncooperative transport. Current candidate/ticket survives and no superseded query is issued.
- **F5 — test-only database isolation:** `IsolatedRoomTestContext` validates its canonical test directory and the sole accepted filename before directory creation or SQLite open, overrides both `openOrCreateDatabase` overloads, validates the returned path, and overrides delete/database-list operations. The instrumentation source checks the actual writable database path before selected-data inserts and after reopen. Its data now matches four synthetic anchors / two waypoints / 15-minute stop, including the arrival-stage-0 stay event used by the real export. Production AppDatabase, schema, migrations and singleton APIs are unchanged. A test-only singleton reflection reset remains confined to the instrumentation test. JVM routing tests use documented ContextWrapper delegation and path-only platform stand-ins, and demonstrate that both overloads/delete stay inside the test directory and preserve a controlled target sentinel. **These three JVM-only tests are not SQLite/Room or instrumentation execution.**

### Focused red→green runs

Each command uses the exact existing pure-JVM runner/dependency/JDK command documented above, with the following `-RunName`. Full compile/test logs and available clock records are under `jvm/<run-name>/`.

| Finding / run | Tests | Failures | Exit |
|---|---:|---:|---:|
| g2-r1-f1-red | 217 | 3 | 1 |
| g2-r1-f1-green | 217 | 0 | 0 |
| g2-r1-f2-red | 222 | 4 | 1 |
| g2-r1-f2-green | 222 | 0 | 0 |
| g2-r1-f3-red | 227 | 1 | 1 |
| g2-r1-f3-green | 227 | 0 | 0 |
| g2-r1-f4-red | 232 | 3 | 1 |
| g2-r1-f4-green | 232 | 0 | 0 |
| g2-r1-f5-red | 235 | 3 | 1 |
| g2-r1-f5-green | 235 | 0 | 0 |
| g2-r1-final | 236 | 0 | 0 |
| g2-r1-final-export | 236 | 0 | 0 |

`r1-runs.json` records run-specific counts/exits/UTC times; `timing.json` records exact command-wrapped start/end times from F2-green onward. For the first three focused runs only, exact evidence directory creation / test-log write timestamps are retained in `r1-early-evidence-times.json`; those are explicitly not claimed to be separately captured command wall-clock boundaries. No missing time was invented.

### Final export and fresh full verification

The inspected final browser export is `D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final\cross-end.json`, SHA256 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729`. Its selected V1 has four ordered anchors with MAP_PICK / POI_SEARCH / MY_LOCATION / USER_TEXT sources, two waypoints and 15-minute stay; it contains seven actual activities, ten estimate legs, and a stage-0 stay event. The export is from controlled synthetic Web UI/provider/location inputs, not physical GPS or a live vendor SDK.

The external-export regression now compares the independent `expectedRouteStops` against the server's persisted routeStops, then checks every selected field through DTO/repository/codec/cache/reopen. Owner/version/activity identity, full owned activity and leg data, and full owned stay events are checked. Static G1 zero/one/five/same-name tests and fixed G1 assertions were preserved. No test count was reduced. No assertion incorrectly assumes this exported G2 plan has zero activities.

The attempt7 export was initially tested and passed 218 standard / 236 JVM. Root then supplied the fixed final export after its full browser run. Both full suites were rerun because the external data changed; the earlier `r1-standard.log`, `r1-standard-attempt7/` and `g2-r1-final` evidence were preserved.

Final commands, all from existing tools with TEMP/TMP/PSModuleAnalysisCachePath redirected inside the workspace:

```powershell
# From dev, with the final export environment variable set:
$env:ASKWAY_ROUTE_STOPS_EXPORT='D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final\cross-end.json'
.\scripts\build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
# From dev/askway-android, with that same export:
.\scripts\run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName g2-r1-final-export
# Artifact build, from dev:
.\scripts\build-android-workspace.ps1 -Task ':app:assembleDebug'
```

- **Final standard:** `r1-standard-final.log`, `r1-standard-final-timing.json`, and `r1-standard-final/summary.json` + 27 archived XML files. UTC **2026-11-06T01:19:21.1642688Z → 01:20:46.5927554Z**, exit **0**, all **31/31 tasks executed**, **218 tests / 27 suites / 0 failures / 0 errors / 0 stale XML**. Existing G1 nullable-platform-type and unnecessary-safe-call warnings remain; no new final-source warning appeared.
- **Final JVM:** `jvm/g2-r1-final-export/`, UTC **2026-11-06T01:19:21.1640626Z → 01:19:51.6961127Z**, exit **0**, **236 tests**. Output confirms final browser export → TripLatestDto → TripRepository → OwnedSnapshotCodec → TripCacheRepository → restore, four ordered anchors checked. This includes three JVM-only path-routing tests; the overlapping suites are not added together.
- **Artifact build:** `r1-assemble.log` / `r1-assemble-timing.json`, UTC **2026-11-06T01:14:54.4225523Z → 01:15:54.9265704Z**, exit **0**. Final APK SHA256 **`b07dfd447ed26632a1f521c0b4a773911bd51f039c051727433d2377de9cd798`**, **47,365,869 bytes**, file time **2026-11-06T01:15:54.6139627Z**. Package/version/signing configuration remain unchanged. Main application source was frozen for this APK and both final-export suites. The unexecuted instrumentation fixture's stay event was aligned to arrival-stage 0 after inspecting the real export; this test-only data is not part of the APK or standard suite.

### Current manifest and remaining evidence limits

The corrected T0 comparison is **45 Android paths: 15 modified existing files and 30 new files**. `files.json` contains exact before/current hashes and every new path. R1 adds the guide consumer/integration tests, callback scheduler/Android view adapter/manual-clock utility/expiry tests, production touch recognizer/tests, input controller/tests, test-only Room context and path-routing tests, and the JVM-only platform boundaries. Every class exercised by the JVM runner is registered in its explicit source/class list.

Ready for scoped independent re-review of F1–F5. Android instrumentation compilation/execution remains unclaimed because the offline dependencies are absent; no download or device operation was attempted. Actual Room/SQLite behavior, API-24–26 device execution, live SDK gestures, IME behavior and phone/emulator acceptance remain root/user-owned device evidence. The new path-only tests must not be described as real Room recovery. No G1 before-image, archive, migration, production singleton API, proof/idempotency code, package/version/signature configuration or rejected-cleanup directory was reset or deleted.

## Review round 2: recover only location-owned status text

The scoped R1 re-review confirmed F1/F3/F4/F5 and identified one remaining F2 display issue: after silent expiry, accepted fixes resumed the blue dot and guide but did not replace the expired text in TripDetail's `tvTrackStatus` or the route editor's shared status label. This R2 patch changes status ownership only.

`LocationStatusOwner` records whether the displayed message belongs to location or another operation. TripDetail and the editor route all writes to these two shared labels through this production owner. Location wait/expiry/failure messages are recoverable; search, apply, manual-input and idle messages transfer ownership away from location. An accepted fix updates only a location-owned message, using accurate/coarse/permission/guide-off wording as appropriate. Thus an intervening search error or failed-apply message is not erased by a background location update. No draft, candidate, selection source, stop identity, repository request, location gate, expiry scheduling or guide observation logic was changed.

Only **five Android paths** differ from the reviewed R1 source: `TripDetailFragment.kt`, `RouteStopEditorDialog.kt`, the explicit JVM runner, new `location/LocationStatusOwner.kt`, and new `location/LocationStatusRecoveryTest.kt`. `r2-delta.json` contains their before-R2/current hashes. The overall G2/T0 manifest is now **47 Android paths: 15 modified existing and 32 new**. `files-r1.json` and `delivery-r1.json` preserve the previous handoff; current `files.json` and `delivery.json` identify this R2 handoff.

The new test composes the real ForegroundLocationController, manual monotonic scheduler and the same production status owners used by both consumers. It verifies silent expiry → fresh precise/coarse fixes, source failure → explicit restart → fresh fix, intervening search/apply/manual errors, and idle/search text that location never owned. The missing recovery initially failed two functional assertions; after the minimal guarded recovery implementation all tests passed. No string search is used as the regression proof.

| Evidence | UTC start → finish | Tests / failures | Exit |
|---|---|---|---:|
| `jvm/g2-r2-status-red/` | 2026-11-06T01:46:01.8113599Z → 01:46:24.2894305Z | 240 / 2 expected failures | 1 |
| `jvm/g2-r2-status-green/` | 2026-11-06T01:47:14.314032Z → 01:47:36.3092201Z | 240 / 0 | 0 |
| `r2-standard-final.log` / `r2-standard-final/` | 2026-11-06T01:50:24.3354681Z → 01:51:37.5044246Z | 222 / 0; 28 suites; 0 errors; **0 stale XML** | 0 |
| `r2-assemble.log` | 2026-11-06T01:48:43.3088130Z → 01:49:30.7405547Z | APK built | 0 |

Exact command arguments are unchanged except the JVM run names above:

```powershell
$env:ASKWAY_ROUTE_STOPS_EXPORT='D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final\cross-end.json'
# dev/askway-android, with workspace TEMP/TMP/PSModuleAnalysisCachePath:
.\scripts\run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName g2-r2-status-green
# dev:
.\scripts\build-android-workspace.ps1 -Task ':app:assembleDebug'
.\scripts\build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
```

`r2-runs.json`, per-JVM `timing.json`, `r2-assemble-timing.json`, and `r2-standard-final-timing.json` contain command-wrapped UTC times and exits. All **31/31 standard tasks executed freshly**. Both suites used the fixed `g2-final/cross-end.json` export (SHA256 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729`) and retain the exact selected-fact / activity / owned-leg / stay-event assertions. R1 and G1 regression checks remain present and pass. The standard/JVM suites overlap and are not added together. Only the previously documented G1 compiler warnings remain.

**Current APK:** `D:\AAA大三上\软件工程\问途立项\dev\askway-android\app\build\outputs\apk\debug\app-debug.apk`, SHA256 **`26801ffc01c68fb972d821c1810b7487c9325b391e9335447a93a964a6c137bd`**, **47,366,269 bytes**, file time **2026-11-06T01:49:30.4634188Z**. Package/version/signature configuration remains `com.askway.app`, 0.4.2 / 7, unchanged. Source was frozen for the artifact and final fresh suites; all current manifest hashes are checked before handoff.

R2 is ready for final scoped review and root's cover-install verification using this exact hash. This worker still performed no ADB, instrumentation, key reads, additional agents or external writes. Missing offline androidTest dependencies and the distinction between JVM-only F5 path routing and actual Room execution remain as documented. Root owns its separate actual-Room/MuMu evidence and the user's physical-phone acceptance; no device success is inferred from these unit results.

## Review round 3: POI rating is a wire-format string

Root found a real MuMu search failure and traced it to response decoding. Read-only source inspection confirmed the existing contract: `askway-server/src/modules/map/provider.ts` declares `Poi.rating: string`, the local provider returns `rating: ''`, and AMap maps `biz_ext.rating ?? ''`. Android incorrectly declared `PoiDto.rating: Double?`, so Gson rejected an empty or nonnumeric string before the otherwise valid search item could be selected; the repository then exposed its generic connection-failure state.

The only production change in R3 is **`PoiDto.rating: Double?` → `String?`**. The only other changed file is the existing `PlaceSearchRepositoryTest.kt`. `r3-delta.json` records exactly these two paths and before/current hashes. No lifecycle, gate, guide, status ownership, draft, identity, API method, schema or signature logic was changed. The full T0/G2 manifest stays at 47 Android paths (15 modified existing / 32 new). `files-r2.json` and `delivery-r2.json` preserve the intermediate R2 handoff.

Three regressions construct full synthetic JSON API envelopes and run **real Gson generic deserialization → PlaceSearchRepository → selected PointCandidate → explicit RouteStopEditState confirmation**:

1. A local item with empty-string rating remains LOCAL and selectable only after catalog ID/name/GCJ02 matching.
2. An online item with string rating `"4.7"` remains ONLINE and selectable, preserving the already-valid decimal-string case.
3. An online item with a nonnumeric synthetic rating sentinel remains selectable without exposing supplier data.

All cases assert coordinates/source, exact candidate whitelist keys, legitimate catalog identity only for LIBRARY, stable application stopId/role, candidate-before-confirm isolation, and absence of rating/address/tel/openTime/provider-id fields and synthetic supplier sentinels from the selected route array. No real raw provider response was exported or committed. Server malformed-array normalization is owned separately by root.

| Evidence | UTC start → finish | Tests / failures | Exit |
|---|---|---|---:|
| `jvm/g2-r3-rating-red/` | 2026-11-06T01:55:37.3586286Z → 01:55:58.9858677Z | 243 / 2 expected failures (empty/sentinel rating became FAILURE) | 1 |
| `jvm/g2-r3-rating-green/` | 2026-11-06T01:57:09.1753631Z → 01:57:36.4405884Z | 243 / 0 | 0 |
| `r3-standard-final.log` / `r3-standard-final/` | 2026-11-06T01:58:32.0880508Z → 01:59:50.2425952Z | 225 / 0; 28 suites; 0 errors; **0 stale XML** | 0 |
| `r3-assemble.log` | 2026-11-06T01:57:09.1738336Z → 01:58:01.2469019Z | APK built | 0 |

Exact commands remain the existing offline workspace commands, with the fixed final export:

```powershell
$env:ASKWAY_ROUTE_STOPS_EXPORT='D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final\cross-end.json'
# dev/askway-android, using workspace TEMP/TMP/PSModuleAnalysisCachePath:
.\scripts\run-pure-jvm-tests.ps1 -ReadOnlyDependencyRoot 'D:\AAA大三上\软件工程\.agent_cache\askway-gradle\caches\modules-2\files-2.1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName g2-r3-rating-green
# dev:
.\scripts\build-android-workspace.ps1 -Task ':app:assembleDebug'
.\scripts\build-android-workspace.ps1 -Task ':app:testDebugUnitTest' -RerunTasks
```

Per-command times and exits are in `r3-runs.json`, the JVM timing files, `r3-assemble-timing.json`, and `r3-standard-final-timing.json`. All 31/31 standard tasks executed freshly. Both final suites used the unchanged G2 final export, SHA256 `a660ccae9f7659a20026d3b59c81f4621bdc5f8d912787e4b35c368b87817729`, and passed its exact four-anchor/owned-activity/leg/stay recovery assertions. G1, R1 and R2 regressions remain present and pass; suite counts overlap and are not added. Existing G1 compiler warnings remain unchanged.

**Current APK:** `D:\AAA大三上\软件工程\问途立项\dev\askway-android\app\build\outputs\apk\debug\app-debug.apk`, SHA256 **`1fec7b439ca896911175d178491cf1dd2abb9e136e45a50c1f797bd7ec614c16`**, **47,366,269 bytes**, file time **2026-11-06T01:58:00.9724408Z**. Package/version/signing configuration remains `com.askway.app`, 0.4.2 / 7, unchanged. This supersedes the R2 APK for final actual-search and cover-install acceptance.

R3 is ready for root's real UI/search verification. No actual device success is claimed by this worker. Android instrumentation remains uncompiled/unexecuted because required offline dependencies are missing; root owns its separate actual Room/MuMu evidence. All current source hashes and the APK hash are checked against the updated `files.json` / `delivery.json` before releasing the exclusive Gradle slot.
