# G2 Web / Server R2 final independent review

Review date: 2026-11-06, 10:24 Asia/Hong_Kong. This report supersedes the open-finding verdict in `web-server-review.md` for the R2 snapshot below; the original report remains the historical record.

## Verdicts

- **Specification: PASS within the reviewed Web/server implementation scope.** G2-WS-01, G2-WS-02 and G2-WS-03 are closed. The repairs implement the original requirements without weakening the G1 selected-fact, condition-update or persistence boundaries. No remaining actionable P1/P2 was found in the R2 delta.
- **Quality: PASS within the reviewed Web/server implementation scope.** The fixes address the actual failing adapter/component paths and now have focused production-logic checks plus actual browser interaction evidence. No new P1/P2 was identified in the added PlanPage/AppContext scope or changed location/rendering code.
- **Whole-stage acceptance: not certified by this review.** Real AMap SDK/road-tile/physical GPS/phone behavior is still outside this browser evidence and requires the separate acceptance owned by the root task. This review makes no new claim about Android device or Room completion.

## Original finding closure

### G2-WS-01 — native timestamp ordering — CLOSED

**Inspected source:** `dev/askway-web/src/features/map/location-state.ts:49`, `:61`, `:85–94`.

The adapter now retains `lastNativeTimestamp` and rejects non-finite, equal or older native timestamps before coordinate conversion and elapsed-time rebasing. It advances this value only after the existing display gate accepts the complete sample. The existing lifecycle stop resets both gates and increments the generation, so callbacks from a stopped watch cannot use that reset to become current. Freshness, future-sample rejection, finite coordinates, positive accuracy, and the independent ≤50 m precise-selection limit remain in place.

**Focused evidence inspected:** `dev/askway-web/tests/location-state.cjs:23–30` drives the actual `ForegroundLocationSession` callback with separate wall/elapsed clocks, the reported fractional-drift trigger, and repeated/backward native timestamps. Browser probe **23** in `browser/g2-final-r1-attempt4/result.json` reports `acceptedReplays: 0`, unchanged draft/preference, unchanged per-map counters, and a later fresh native sample moving the camera once. Its replay is explicitly labelled controlled callback replay after a real Chromium watch is established; it is not presented as a physical GPS fault reproduction.

### G2-WS-02 — itinerary/editor duplicate location watches — CLOSED

**Inspected source:** `dev/askway-web/src/features/plan/PlanPage.tsx:13`, `:25–27`; `features/condition/ConditionCard.tsx:200–208`; `features/itinerary/ItineraryPanel.tsx:49`, `:255`; `features/map/MapView.tsx:25–42`; `features/map/useForegroundLocation.ts:25–29`.

The planning page owns the editor-visibility state. The condition card reports opening, closing and cleanup; the itinerary passes `enableLocation=false` while the editor is visible. This runs the existing hook cleanup, clears the old watch/timer and closes its generation. The map immediately excludes hidden position data from rendering/follow decisions through `showLocation`/`visibleFix`, and resets follow on suspension. The SDK/route remains mounted. Closing the editor restores the controls with follow off and requires an explicit location request for the new itinerary session, so it does not restart a background follow or steal the view.

**Focused evidence inspected:** `dev/askway-web/tests/point-selection.cjs:36–40` checks the page-level handoff. Browser probe **21** starts and follows the generated itinerary first, opens and locates in the editor, changes the location, cancels, restarts explicitly and then changes page. Recorded counts are: active before editor **1**, editor open before request **0**, editor locating **1**, maximum active **1**, after close **0**, explicit restart **1**, after page unmount **0**. The original map counters remain unchanged and `originalMapCameraQuiet: true`. These steps cover the original integration trigger, rather than testing only an isolated session.

### G2-WS-03 — false success after failed condition reread — CLOSED

**Inspected source:** `dev/askway-web/src/state/AppContext.tsx:102`, `:391–409`; `features/condition/RouteStopEditor.tsx:20`, `:60–63`; `features/condition/ConditionCard.tsx:274`.

`refreshCondition()` now returns whether the current authoritative read returned a view. Rejected or superseded reads still return `null` from the existing coordinator and therefore become `false`. The editor only shows “已重新读取条件” for a true result. False results and thrown exceptions display a failure message while leaving the draft intact; the mounted guard still suppresses closed-editor feedback. This adds no overwrite or automatic retry of server state.

**Focused evidence inspected:** `dev/askway-web/tests/point-selection.cjs:25–34` checks the actual coordinator's false return and the editor's failure notice/draft retention. Browser probe **22** uses real editor buttons and controlled HTTP 503 responses for one apply and one authoritative GET. It records `falseSuccessNotice: false` and `draftAndPreferencePreserved: true`. The inspected read-condition revision/session guard also returns false for superseded reads; that specific branch is established by source inspection here, not claimed as an additional browser probe.

## Additional delta review

The R2 Web package contains 20 files. Relative to the first reviewed package, the changed sections are ConditionCard, RouteStopEditor, ItineraryPanel, MapView, location-state, the two focused test files, and the newly included PlanPage/AppContext changes. The remaining selected-fact/search/map implementation sections are unchanged from the earlier reviewed snapshot.

- The PlanPage/ConditionCard visibility callback handles close and cleanup. Its state does not change routeStops, selected candidates, condition state, proof or saved versions. Suspending location does not recreate the map or route layer. Returning resets follow and uses a new explicit location intent.
- `MapView` additionally validates a visible fix at render time through `canDisplayLocation`. Hidden or stale samples cannot drive the newly affected map/camera path. Recenter and precise selection retain their action-time `currentFix` checks.
- The AppContext change is limited to the refresh result type and the null-to-boolean return. Existing bootstrap/login/refresh callers that await or discard the return continue to use the same authoritative read, session epoch, revision and error handling. The G1 saveField/invalidate-plan path is unchanged.
- Stable stop identity, source projection, candidate-to-draft-to-apply, failed-apply retention, composition/cancellation, route/position/candidate layering and provider whitelist conclusions from the first review remain applicable. No new persistence or raw provider-data export was introduced by these repairs.

## Final server delta

The supplied R2 server package has the same content as the server package already inspected in the first review; a line comparison found no changed lines. It still contains the five files `amap.ts`, `local.ts`, `provider.ts`, `routes.ts` and `poi-search-status.test.mjs` relative to the actual T0 G1 before-image. The main provider/status changes were reread in this pass.

No server P1/P2 was identified. The resulting behavior remains:

- Legacy `poiSearch()` and `{total, items}` consumers remain compatible with the optional status adapter.
- Successful empty online searches remain ONLINE; intentional local operation is LOCAL; unconfigured/network/timeout/quota/parse failures preserve DEGRADED reasons. Canonical optional fields remain strings and malformed POI containers trigger parse degradation.
- Only actual owned-catalog results carry `attractionId`; online IDs are kept distinct from application identity. Search lists have no new business persistence path.
- Authentication, bounded input validation, the original rate/operation limits, process-local LRU and no-store HTTP header remain. Disconnect cancellation is retained, and logging uses event/reason metadata rather than raw POI responses.

## Existing verification checked

The reviewer read these saved results and their relevant test/probe source; **the reviewer ran zero tests/builds/browser sessions/provider requests** during this pass.

| Evidence | Recorded result |
|---|---|
| `verification/node-final-1/run.json` | exit 0, 30.437 s, 2026-11-06 02:17:09–02:17:39 UTC |
| `verification/node-final-1/verification.json` — server | 353/353, failed 0, cancelled 0, skipped 0 |
| same — rules | 72/72, failed 0, skipped 0 |
| same — Web | 231/231 across state/UI/map/route/route-stops/point-selection/search/location suites, failed 0, skipped 0 |
| same — build/type checks | server build/assets, Web typecheck and Web build all exit 0 |
| `browser/g2-final-r1-attempt4/run.json` and `result.json` | 23/23, failed 0, skipped 0, pageErrors 0, exit 0; outer duration 51.469 s |

The browser source identifies actual Chromium UI/native watch/clearWatch with controlled positions, a controlled SDK/POI layer and isolated local server estimates. Probes 21/22/23 are labelled at their actual evidence boundaries. No real vendor SDK, road tiles, external POI service or physical GPS was exercised by that browser run. It also explicitly does not claim a same-account new-prefId UI race, because the inspected Web UI has no new-trip control.

## Scope and provenance

The normative inputs remain the approved G2 plan §3/T1–T5/minimum matrix and G2 contract, with the G1 route-stop contract preserved. The review baseline is `.agent_tmp/askway-g2/before/files/`, as represented by `web-final-r2-package.txt` and `server-final-r2-package.txt`; old HEAD `fa29d3f` was not used as a substitute G1 source baseline.

Only source, the supplied review packages and existing evidence were read. No `.env`, `local.properties`, key/config payload, backend process, browser process, ADB, build, production edit or extra agent was involved. The only new file from this pass is this report under the D: workspace. No cleanup, commit, push or merge was performed.

## SHA-256 snapshot

| File | SHA-256 |
|---|---|
| web-final-r2-package.txt | `1FDECD986AD390205ACC9E358A2E33C115F76E62B7C8434101836D180010D1B1` |
| server-final-r2-package.txt | `1A7153581A3D8DF4CD6F801F2C0014A7EDAF342C70D8A12AB26973ED8177AD2D` |
| ConditionCard.tsx | `B1209B1DBF33C2CEC2E66A97DE3CFE588066FECFDD27DE22DC1D9F54A2AC4EDD` |
| RouteStopEditor.tsx | `A40AEE598798C381858ACB63E56FDD7CAAEC39A63626CA7A78A6496D21EED8E5` |
| ItineraryPanel.tsx | `03EB76652F6D045C4A5D50006E8C584221DF8468357E0CDA24FE398EE3845105` |
| location-state.ts | `827C80C09DB47BFF1E4CEA434B5A691BDCF654B2FF9A37379C08D6B4B7C14C6D` |
| MapView.tsx | `7E3D6A6FEEF27EC93134E80A42FF8647EED5D81E2F6B9BA06317AC785C9E7A84` |
| PlanPage.tsx | `DBADA5D5F5E45CDF747211B795F44A9B227482D025A62CA8FDC0BF80B1BA36D6` |
| AppContext.tsx | `18EB07FC2EE7384B542215049EF2A8DC77DE57A054A92E195AEC1819CA76C830` |
