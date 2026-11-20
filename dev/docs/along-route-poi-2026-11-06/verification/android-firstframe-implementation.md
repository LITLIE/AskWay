# Root-first-frame-before-SDK candidate

This is an authorized integration-timing candidate, not a closed native root cause. Root/sole operator linked the 09 SDK Surface and root ViewRoot, with one pending Surface/root draw report despite GL completion, and no natural finish/traversal events during the observation window. Current configure reached SDK MapView before any completed root frame. The candidate changes that single boundary: keep ordinary root/business/schematic drawable, latch a real root/window frame early, then attach the existing SDK path only for a current visible foreground owner with natural window focus.

## Actual API and ownership

MainActivity now creates its Window/Decor observer after super.onCreate and **before any content/page inflation or showPlanning**. Each Decor attachment generation owns a single early registration. Completion evidence is Activity-local, does not depend on map configuration, consent, focus or hidden state, and replays to late Host subscribers. A root that rendered and became idle before configure therefore does not require another frame. Detach/new root invalidates old generation notifications; Activity destroy unregisters observers.

- API29+ hardware rendering uses the public ViewTreeObserver.registerFrameCommitCallback. The level is **renderer commit**, not presentation or WMS HAS_DRAWN. A main-thread post only dispatches an already observed commit; it is not completion evidence itself.
- API24–28 hardware rendering uses the public Window.OnFrameMetricsAvailableListener / addOnFrameMetricsAvailableListener and a valid TOTAL_DURATION from that same Window/Decor generation. Its level is **Window rendered metrics**, not compositor commit. Natural window focus is an additional activation prerequisite.
- Real software/no-HWUI or unavailable registration is explicit UNSUPPORTED, not SDKgatePassed. No layout/pre-draw/post/SDK-loaded signal is accepted as a completed root frame. An unsupported/never-completed frame leaves normal root and schematic available and the native/G3 item unmet; it cannot close the Goal.

RouteMapHost binds actual current session scope+epoch and captured page view predicates from Planning/Tour. Attached/shown/resumed/current/focused conditions control activation independently of the retained frame evidence. No SDK Surface is introduced while waiting. Configuration updates coalesce; repeated root events/configuration do not create another SDK. Scope change/clear/destroy invalidates requests and tears down only the prior view as the original lifecycle did. The old SDK factory/MapLoadGate/MapScene code in AmapViewWrapper is unchanged.

## Buffered original behavior

The Host retains latest route/geometry, POIs and selected item, candidate/pick state, layers, map-only saved Bundle and highlight until activation. Refit requests combine with OR and are consumed once; later false updates do not erase a true request and POI changes do not request fitting. Deferred blue dot/recenter only replays a still-valid 30-second fix/current sample; pause cancels stale deferred camera intent and preserves original follow-hidden behavior. Waiting saved-state capture retains the current layers even before SDK initialization.

SDK construction/init failure keeps schematic and business UI. A later SDK load failure explicitly marks the attachment attempt failed; only the original explicit user retry can retry, using the already-latched root evidence. There is no automatic recreation loop, SDK replacement/version/global-mode change, extra location subscription/polling, HTTP/planning/save/POI-budget/Room change. This candidate does not count Root schematic availability as successful SDK/G3 delivery.

## Before images and scope

Actual 09-phase originals/new paths are in `workspace/.agent_tmp/askway-g3/android-firstframe-before-001/manifest.json`. All six existing source originals match their captured bytes. Existing G3 files reuse authoritative pre-G3 entries. MainActivity was a clean unchanged tracked file and not in protected16; its current bytes matched the tracked blob, were captured without any HEAD restore, and were appended as the actual original. Original inventory therefore grows dynamically by one; no fixed count or mid-G3 image is substituted.

Changed paths are MainActivity, RouteMapHost, PlanningFragment, TripDetailFragment, RootFirstFrameGate, RootWindowFrameObserver, RootFirstFrameGateTest and the existing JVM runner. AmapViewWrapper is included in phase provenance but unchanged. `android-firstframe-source-audit.json` has complete hashes/bytes, 8 changed / 9 phase-source paths, original verification and all 16 protected source matches. New root state contains only generation/evidence/support; no provider geometry, credentials, proof or context is persisted by the gate.

## Test evidence and limits

All prior standard299/JVM317 and old225/243 assertions remain. Fifteen new meaningful scheduling tests cover no init before real frame, natural focus, hidden/unfocused latching, idle late configure replay, cancellation/wrong owner, latest route/POI/candidate/layers/follow/saved state at activation, layout/post/SDK-loaded rejection, separate API24 evidence level, unsupported software, Decor generation, detach/destroy, SDK failure/no auto-recreate, refit OR/single consumption, subscriber removal and explicit retry after later SDK load failure.

- `android-firstframe-red-1` and `android-firstframe-latefail-red-1`: new API/file missing compile failures, 0 executed tests. They are engineering red attempts, not behavioral proof.
- `android-firstframe-standard-green-1`: Host status-string else syntax compile failure, old299/36 XML all stale. It is retained and never counted passing.
- `android-firstframe-standard-green-2`: intermediate14-test standard313/37 fresh pass; superseded by the last added SDK-load-failure regression.
- `android-firstframe-behavior-red-1`: **332 tests / 9 failures**, a compileable isolated source copy representing the original eager configuration timing, bypassing the real-root/focus/foreground barrier. Production was never changed back. Control source/hash and exact mutation are `workspace/.agent_tmp/askway-g3/firstframe-eager-control-001/control.json`.
- `android-firstframe-green-3`: **real production JVM332/332**, failures/skips0, after the control.
- `android-firstframe-standard-green-3`: **standard314/314, 37 suites**, failures/errors/skips/stale XML0, actual fresh full Android compilation.

Commands/UTC/time/exit/counts and safe logs remain in each run directory. Current source matches the final audit. All Gradle/JVM/cache/temp/user profiles stayed in workspace, with existing JDK/SDK/dependencies read-only/offline; no install or download was performed. The two fixed Node workers and their POI budgets were not changed by this phase.

The new frame signals in tests are controlled semantic events, so these host results prove scheduling/API compatibility and regressions only. They **do not prove natural Root HAS_DRAWN, compositor presentation, focus, SDK readiness, GL/Surface completion or actual G3 behavior on MuMu**. Root reviews these source changes before a new distinct debug package is built/signed/audited. Its concrete bytes need a new human installation approval; the old 09/f05 approvals do not cover it.

Native validation must show the ordinary root/schematic naturally completes and becomes focused before the one SDK attachment, then verify the original SDK/geometry/POI/lifecycle behavior. If root cannot complete without SDK, or the post-root SDK still blocks, the hypothesis is falsified or incomplete and must return to diagnosis. No permanent SDK disabling or reduction of original G3/device requirements is claimed.
