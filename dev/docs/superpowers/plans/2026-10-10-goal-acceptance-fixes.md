# AskWay 0.3.1 Goal Acceptance Fixes

> **For agentic workers:** Use subagent-driven development with disjoint platform ownership. Root alone integrates, versions, stages, commits and pushes. The user explicitly authorized deep acceptance and continuing repairs, and separately authorized scoped ADB operations on the connected Redmi.

**Goal:** Close demonstrated gaps in itinerary truth, understandable changes, offline execution and accessible controls, then verify them through independent probes, real browser workflows and the authorized phone.

**Architecture:** Keep the current three applications. Bind displayed plans to user and confirmed conditions using short-lived signed receipts, without storing provider routes on the server. Preview adjustments before adopting; require explicit confirmation when fresh traffic changes a save. Preserve independent owned offline snapshots and last successfully downloaded content. Keep the Android player outside the scrolling route content.

**Tech Stack:** Existing Node22/TypeScript/SQLite, React/MUI and Kotlin/Room; existing toolchains only.

**Spec:** User's original priorities and `09_产品体验审计与下一阶段改进方案_2026-10-09.md`; verified counterexamples in `docs/upgrade-2026-10-09/deep-audit-2026-10-10/{server-report,web-audit,android-independent-audit}.md`.

## Global Constraints

- Baseline `75a64ca`, branch `feat/askway-0.3-experience`; main remains unchanged.
- All computer writes, caches, keys and temporary files stay under `D:/AAA大三上/软件工程`. External runtime/SDK paths are read-only. No installs or global configuration changes.
- The user additionally permits ADB access to the connected Redmi, same-signature AskWay installation and app operation, temporary reverse forwarding, and `/sdcard/Download/AskWayAgentTest/` files. Do not uninstall, clear pre-existing app data, alter unrelated apps or device-wide settings. Root owns ADB; auditors/build workers do not use it.
- No real business database modifications. Acceptance uses isolated SQLite and synthetic accounts; no keys/tokens or raw provider payloads in published evidence.
- All previously verified boundaries (account isolation, no provider payload persistence, full terminal legs, unknown cost semantics and additive migration) remain required.
- Ship fixes as 0.3.1 / Android versionCode 4. Root performs version changes and creates a separate 0.3.1 delivery directory; preserve the 0.3.0 baseline.

## Task 1 — Server accuracy and trustworthy plan operations

**Owner:** server worker, entire `askway-server/`. Other workers must not edit server/shared contracts. Publish the final JSON contract to root/Web before implementation consumers change.

**Files:** planner service/order/candidate and a focused receipt/proposal helper; tripplan service/routes; shared types/validation/errors; map provider/amap/transit; dialog rules/intent extraction; meaningful new service/HTTP regressions.

- [x] Reproduce S01–S06 using the independent probe. Keep expected/actual evidence before repairs.
- [x] Add a signed `planReceipt` to feasible plans from generation, accepted changes and undo. Bind receipt purpose, user, condition fingerprint, exact selected IDs/order/modes, displayed metric/route fingerprint and expiry. Keep it in client memory, never database or server provider cache. Reject tampering, cross-user use, stale conditions and expiry with a recoverable regeneration message.
- [x] Recompute must compare against the signed displayed baseline, not re-query the old route and call that the user's before state. Rebuilding only the proposed selection must not fill or reorder unrelated stops.
- [x] Make an adjustment preview leave persisted conditions unchanged. Return a `proposalToken`, proposed plan, truthful changes and proposed preference. Add `POST /api/plan/adopt` to accept that signed proposal after checking the original condition still matches, then return actual preference, usable plan receipt and undo token. The original plan stays active until adoption. Proposal cancellation needs no server mutation.
- [x] Saving requires a receipt that matches the current user/condition/selection. A fresh route query that changes meaningful displayed metrics, source, mode or route requires `REVIEW_REQUIRED`; create no version before the user accepts. Return refreshed plan, concrete changes, a signed review token only when the new plan is valid, and `canSave`. Accepting that short-lived review must not immediately re-query into another unseen quote. Use signed validated choices/metrics for authorization and rebuild only the owned offline reference for persistence. Keep version conflict and repeat-save idempotency.
- [x] Coordinate exact types with Web: `Itinerary.planReceipt`; recompute request `basePlanReceipt`; proposal result `proposalToken`; adopt result `{afterPreference, planReceipt, undoToken}`; save `SAVED` or `REVIEW_REQUIRED` discriminator with `{refreshedPlan, changes, reviewToken?, canSave}`. Final names may be refined once before consumer implementation, then freeze them in this file and notify Web/root.
- [x] Reject unsafe receipt-less mutation from older Web drafts with a clear reload/re-generate instruction; do not silently keep a bypass. Android read APIs stay compatible. Update tests and documented verification callers to use the new flow through root coordination.
- [x] Preserve useful AMap transit alternatives through constraint selection, not only fastest/cheapest. Consider time, walking and fare jointly, including combinations across legs within the existing deadline. Test fast600m/slow50m under150m and a case where an early lower-walking alternative is needed to leave capacity for a later leg. Do not claim exhaustive infeasibility after a bounded search.
- [x] Prevent optional filling from adding the departure/arrival attraction again midway. If explicitly requested as a visit, schedule origin first/destination last and account for its stay once. Treat identical trusted coordinates as no movement without relying on an external route API's empty-path behavior.
- [x] Separate facts about a location/transport from user constraints. A POI containing “情侣” must not change party size; “距离起点2公里/打车20元/下午3点关门” must not become walk limit/total budget/departure. Preserve valid explicit corrections and the existing 72 rule assertions.
- [x] Add real service/HTTP regressions covering mutation-free previews/cancel, adopt race, stale/tampered receipts, changed save quote, invalid fresh quote, explicit acceptance, idempotent retry, truthful before/after and data persistence boundaries. Run affected checks then final server regression/build.

Representative acceptance assertions:

```js
assert.equal((await previewSave(oldPlanReceipt)).status, 'REVIEW_REQUIRED');
assert.equal(listTrips(userId).length, 0);
assert.equal(review.refreshedPlan.summary.totalMinutes, 30); // displayed before was 12
assert.equal(change.minutes, 7); // displayed 23 -> proposed 30, never re-queried 50 -> 30
assert.equal(getPreference(userId).updatedAt, before.updatedAt); // preview/cancel
await assert.rejects(() => saveWithReceipt(staleReceipt), /条件|重新生成/);
assert.equal(feasible.validation.passed, true); // two 50m transit legs under150m
```

## Task 2 — Web truthful comparison and accessible interaction

**Owner:** Web worker, `askway-web/`; evidence/probes under the audit directory. Root owns general verification scripts.

- [x] Fix the three browser-proven defects: late latest response cannot override a user-selected history version; at390px/200% root text input and send remain reachable; every editable field has a meaningful associated label/accessibility name.
- [x] Integrate the server's frozen receipt/proposal/save-review contracts. Keep the displayed baseline and its receipt together through all state transitions; invalidate pending work on condition/account changes.
- [x] Present adjustment before/after with “采用调整 / 保留原方案”. Do not mutate the active itinerary or displayed conditions until adopt succeeds. On failure preserve original selection and a retry path; no misleading reduction based on re-querying before.
- [x] Present fresh-save differences before acceptance; invalid fresh routes show actual violations and disable commit. Cancelling preserves the unsaved original, acceptance uses the review token, expiry and condition conflicts offer a clear recovery. Preserve idempotent save receipts and account/server handoff.
- [x] Keep history waits separate from user intent; unrelated reads must not silently reset planning or selected history. Preserve existing cancellation/request-generation guards and improve action-specific waiting where safe.
- [x] Add targeted regressions and run real independent browser flows from the audit, including enlarged text, saved versions and delayed latest. Coordinate the root's canonical browser/HTTP scripts when endpoint behavior changes.

## Task 3 — Android offline integrity and always-reachable audio

**Owner:** Android worker, `askway-android/`; sole Gradle operator after root coordination, no ADB.

- [x] Reproduce A01–A04 with the three independent boundary probes and capture failure assertions against intended behavior.
- [x] Distinguish optional content-fetch failure from authoritative empty content. On same-version partial refresh preserve previously complete guides/attractions/cache, surface a partial-content warning and allow retry. Never erase offline material merely because a request failed; never mix accounts/servers or incompatible versions.
- [x] When the same selected version refreshes successfully, adopt the fresh content/view without losing progress or execution identity; do not re-cache an old `current` after showing new `latest`.
- [x] Put player controls in a fixed layout region outside the route's scrolling view; current guide, pause/resume/stop and failure retry remain available at any route scroll position. Respect system insets, sp text and small screens; keep full route expandable.
- [x] Guard every queued TTS segment with a bounded start watchdog, not only the first. Timeout/cancel/error must release busy state and permit retry; late callbacks cannot stop a newer playback.
- [x] Preserve 20 text/audio fingerprints and owned/live serialization boundaries. Add genuine regressions for data retention, same-version refresh, later-segment timeout and player ancestry. Run targeted tests then standard/JVM/SQL/XML and rebuild both signed variants when root bumps version.

## Task 4 — Root real-service/phone acceptance and delivery

- [x] Keep the clean0.3.0 baseline and independent failure evidence. Record the user-authorized device boundary and device-reported Android version, without personal identifiers or credentials in public reports.
- [ ] **Deferred by the user after INSTALL_FAILED_USER_RESTRICTED; do not retry.** On the phone, establish baseline with the existing verified APK, isolated backend, temporary account and workspace-controlled ADB server. Observe actual install, launch, scroll/player, content/offline/force-stop restore, permission and navigation behavior. Do not fabricate on-site GPS arrival or listening quality from stubs/hashes.
- [x] Exercise bounded live AMap/LLM and data sanity scenarios through the real application where configured; keep raw provider responses and keys out of artifacts. Distinguish controlled-provider proofs from online evidence.
- [x] Re-run independent acceptance after fixes; use fresh reviewers for material contract/lifecycle changes. Update acceptance coverage and remaining hardware/site limitations rather than just test totals.
- [x] Version0.3.1/code4; build and verify matching APK signatures/metadata/hashes, update install guide/report, commit and push only the existing feature branch. No phone forwarding or test files were created; pre-existing application data was preserved.

## Progress

Baseline audit found concrete goal failures despite the earlier green regression suite. All three audits were independent and read-only on product code. Phone authorization was explicitly granted; ADB port5048 used only workspace paths. Connected device reports model M2104K10AC, Android13, and no existing com.askway.app package. Installation of the verified 0.3.0 release was rejected with INSTALL_FAILED_USER_RESTRICTED. The user then explicitly said installation is temporarily unavailable and to continue repairs. Do not retry installation or change installation methods. The isolated ADB server and baseline backend were stopped; no reverse mapping or phone test files were created.

## Additional evidence-driven repairs

- Real AMap diagnostics revealed kilometre-scale errors in the old demo coordinates. Six core entities now have independently retrieved, open-licensed OpenStreetMap reference records, original WGS84 coordinates, explicit conversion to GCJ02, source URLs and retrieval dates. Reject same-name bus stops and the ambiguous Love Post Office tower result. These are public reference positions, not certified entrances.
- Server owner will publish the six-record ODbL dataset with attribution; use it for fresh seed data and a one-time guarded migration of exact original unverified rows only. Preserve manually maintained data, existing journey snapshots, guides, fees and opening information. Compare owned facts for repeat-save equality so corrected places can create a new version. Old-version online refresh must report changed place information instead of overlaying new routes onto old navigation targets.
- Independent Android review found that a same-version content refresh updated navigation targets while leaving map markers unchanged. Synchronize both map implementations and player labels, invalidate accumulated location observations when coordinates/radii change, and preserve camera/user selection on location-only updates.
- When an adopt/save response is lost after the server commits, the Web must not continue promising that cancellation retains the original server state or that no version exists. Show the uncertain outcome and reconcile using the same idempotent token, or close with a truthful refresh/history action.

## Frozen API details

- `POST /api/plan/recompute` takes `basePlanReceipt` and existing adjustment operations; returns a mutation-free `{before, after, changes, beforePreference, afterPreference, proposalToken}`.
- `POST /api/plan/adopt` takes `{proposalToken}`; returns `{after, afterPreference, planReceipt, undoToken}`. Lost-response retries must reproduce the accepted result.
- `POST /api/plan/undo` takes `{undoToken, basePlanReceipt}`; returns `{before, after, changes, beforePreference, afterPreference, planReceipt}`. An identical committed request can recover its original result while the restored condition revision remains current; unrelated later actions cannot be undone by replay.
- `POST /api/trips/save` takes `{planReceipt, expectedVersionNo?}` or `{reviewToken, expectedVersionNo?}`. The discriminated result is `SAVED` or `REVIEW_REQUIRED`; review-required is HTTP200/code0 with `{refreshedPlan, changes, canSave, reviewToken?}`. Invalid refreshed routes never receive a review token. Acceptance must not re-query unseen online numbers.
- Invalid/expired/stale/cross-user receipts are HTTP409/code4001, `data.reason=PLAN_REGENERATION_REQUIRED`. Only optimistic saved-version conflict uses `data.reason=VERSION_CONFLICT`.
- Authenticated receipt payloads are size-bounded and validated after signature verification and bounded decompression. They live in client memory. Adopt/undo retry metadata may store owned preferences and token hashes; save retry metadata may store hashes and an owned version ID. No provider routes or token payloads are stored. A committed save retry recovers the existing version before a new traffic query; a newer different saved version remains a conflict.

## Final continuation verification — 2026-10-10

Tasks 1–3 are implemented and verified. Fresh root verification: server186/186, rules72/72, Web41state+29UI+5map, both production builds, local HTTP4groups and general Chromium19checks all pass. Independent deep Chromium adds29controlled and22local substantive assertions, including four committed-but-lost response cases; seed/zoom capability diagnostics are not counted as passing assertions. Standard Android61, independent JVM72, SQLite5 and14XML structures pass; overlapping JVM sets are not added.

Both0.3.1/code4 APKs were force-built after the final source change, vital lint passes, packaged metadata/hash/signature checks pass, and each signature matches its0.3.0 counterpart.123Android source/resource/test/script hashes remain unchanged since the final build. Source-and-delivery evidence is under the ignored continuation-final directory.

Continuation review closed three additional defects: undo retry, direct-save retry before quote refresh, and online-summary leakage into selection-only persistence. Web now exposes an uncertain undo outcome before allowing further mutations. `summary.walkComplete?:boolean` distinguishes a known subtotal from complete walking distance on all three clients; legacy BUS summaries without the flag are treated cautiously, explicit complete zero remains valid.

A fresh scoped server review and final whole-branch review approved spec compliance and code quality with no new P1/P2. One non-blocking P3 remains documented: noMovement BUS segments still show fare-unknown copy and a Web navigation link, while zero movement totals/validation/persistence are correct. Software acceptance, local packaging and authorized feature-only Git publication are complete. Phone installation/runtime remains deferred by the user; no device test is claimed.

Code and delivery metadata committed as `2153186d995af38e1740d5df09935032b97ccc2f` and pushed to `feat/askway-0.3-experience`; authenticated remote read confirmed that exact commit. Main remains local `6fd5e39` and remote `04a4d41`. The follow-up record commit only closes this ledger and documents delivery; it does not alter tested source or APKs.
