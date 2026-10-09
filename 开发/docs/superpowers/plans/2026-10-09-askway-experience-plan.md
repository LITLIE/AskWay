# AskWay 0.3 experience implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Track all completed work in the matching progress ledger. Each task owns its specified files; root integrates and commits.

**Goal:** Improve accurate AMap-first planning, controlled edits, saved/live route semantics, and usable Web/Android execution, then verify and push a feature branch.

**Architecture:** Retain React/MUI, modular Node/SQLite, and native Kotlin. Add optional route detail fields without breaking old data. Persist self-owned selections/estimates; online route information is refreshed and displayed separately, never silently substituted for the selected execution version or persisted as provider content.

**Tech Stack:** Node22, TypeScript, React18, MUI5, Express, SQLite; Kotlin, Room, Android SDK34/JDK21/Gradle8.5.

**Spec:** ../../../09_产品体验审计与下一阶段改进方案_2026-10-09.md; user approved implementation and pushing a new feature branch on 2026-10-09.

## Global Constraints

- All writes/cache/temp within D:/AAA大三上/软件工程. Existing tools and external dependencies are read-only. No installs, external profiles, system changes or credential persistence.
- Branch feat/askway-0.3-experience; leave main unchanged. Root alone stages/commits/pushes.
- Preserve accounts/history, existing signing keys and unknown-information policy. No public AMap data cache/raw payload persistence.
- Existing public modes WALK/BIKE/BUS remain backward compatible. BUS represents a public-transit result when returned by AMap; do not assume a sightseeing day ticket for online transit.
- Coordinate/time units remain GCJ02, meters, seconds, UTC ISO with Asia/Shanghai display.
- Root owns shared contract additions, map/provider implementation, tripplan integration, build scripts and final docs. Server worker owns dialog/condition/planner/validator. Web worker owns askway-web. Android worker owns askway-android except release version bumps coordinated with root.
- Meaningful regressions must fail before fixes, then pass. No new dependency required.

## Shared interfaces

Optional RouteEstimate/TripLeg fields: `walkingMeters?: number`, `fare?: { amount: number; scope: 'PER_PERSON' | 'PER_GROUP'; source: 'amap' | 'estimate' }`, `steps?: { instruction: string; road: string; distanceMeters: number; durationSeconds: number }[]`, `transitLines?: { name: string; departureStop: string; arrivalStop: string; viaStops: number }[]`, `queriedAt?: string`.

`MapRequestOptions` gains `tripDate?: string; departTime?: string`. AMap public-transit results already include waiting in duration; count transfer walking and actual returned fare. Local fallback retains explicit provenance and unknown fee semantics.

Recompute request gains `baseActivities?: PlannedActivity[]` plus `basePreference?: Preference` (only canonical condition comparison, not permission to change arbitrary user state); root and worker may reduce to trusted whitelisted selection fields. The worker must send finalized contract to root/Web before client integration. Default current clients submit their displayed activities to preserve order; old callers retain compatibility.

Trip detail gains optional `onlineJourney` containing a fresh journey plus `summary`, `validation`, `warnings`, `queriedAt`; root retains existing detail as owned offline baseline. Routes support `?refreshRoute=true`; online failure returns explicit warnings with the owned baseline, not loss of saved selection. No external route result written to SQLite/Room. Clients keep online display separate from offline snapshot.

## Task 1 — Server user intent and local edits

Files: modules/dialog/{rules-engine,service,extractor}.ts, modules/condition/{service,conflict}.ts, planner/{service,order,routes}.ts, validator/service.ts, shared/validation.ts; additive db migration only if needed for unresolved intents; tests/product-experience.test.mjs.

- [ ] Write failed service tests for cancellation/clear/negation and unchanged origin/destination. Example: `assert.deepEqual((await handleMessage(id,'取消所有必去景点')).preference.mustVisit,[])` and assert destination remains 野狸岛.
- [ ] Represent add/remove/clear/replace distinctly; exact names/aliases cannot match generic fragments. Persist unresolved must/avoid intent and require resolution before confirmation.
- [ ] Write failed local-edit regression: remove one stop from submitted base; `assert.deepEqual(after.activities.map(a=>a.attractionId),beforeIds.filter(id=>id!==removed))`. Rebuild authoritative metrics and validate; do not trust client metrics, do not fill freed time automatically.
- [ ] Support undo by submitting the prior selection and prior must/avoid state under condition consistency guards; reject stale/invalid base. Preserve old API compatibility.
- [ ] Consume optional AMap transfer walking/fare in complete-route validation; when source is actual public transit, do not apply sightseeing busReachable/day-pass assumptions. Pass trip date/time into route queries.
- [ ] Change unknown shade copy to unknown, not a fact. Keep all established hard-constraint regressions.
- [ ] Run tsc and affected server tests; root reviews changes.

## Task 2 — Web usable planning workbench

Files: askway-web/src/state/AppContext.tsx, api/{types,endpoints,client}.ts, features/{plan,condition,itinerary,map,trips,dialog}, components, styles; tests/*.cjs.

- [ ] Add regressions proving modifying/regenerating makes current plan unsaved, failed condition load has retry, and warnings/no-feasible do not show success notification.
- [ ] Implement route-centered responsive workbench after generation, compact conditions/dialog, semantic status, clear primary action, consistent typography and mobile navigation. Keep MUI.
- [ ] Share selected attraction between map and timeline; show must/locked identity. Recompute sends displayed base; keep previous plan and support undo with server contract.
- [ ] Display route steps, transit stops/lines, duration/distance/transfer walk/fare and query provenance; unknown costs never zero.
- [ ] History page separates viewing and draft saving. Saved receipt offers same-account/server/version instructions; local-only instructions do not expose tokens.
- [ ] Consume optional onlineJourney for current traffic view; preserve explicit offline baseline and execution identity. No provider results in localStorage/sessionStorage.
- [ ] Provide operation-specific cancellation/retry without weakening late-result guards; at least dialog cancellation and condition/list retries.
- [ ] Run existing state/UI/map tests, add focused tests, typecheck/build; root reviews.

## Task 3 — Android execution continuity and controls

Files: askway-android app source in trip/data/guide/location/map and XML/resources/tests.

- [ ] Reproduce failed same-account reauthentication losing offline execution, then preserve old local identity on renewal failure. Changed accounts/servers remain isolated; explicit logout still hides old identity.
- [ ] Add local snapshot enumeration, selection UI and independent version progress restoration.
- [ ] Support arrived/visiting/completed semantics and reversible progress using additive Room migration; integrate navigation target and meaningful JVM/SQL regression tests.
- [ ] Make current-stop actions/player reachable without scrolling all stops; clean visual hierarchy, theme-aware colors and scalable text. Keep full route/details expandable.
- [ ] Update only location marker on GPS updates; preserve camera after user movement. Clarify coarse/precise permission and provide settings action; stationary startup can collect fresh quality fixes.
- [ ] Display new transit steps/fares/query time and onlineJourney separately; encode only owned offline baseline to Room.
- [ ] Show guide text; avoid using mismatched prebundled audio after guide edits by matching bundled narration identity/hash, otherwise TTS current text.
- [ ] Run pure JVM/SQL/XML checks; root performs full Gradle tests/build and reviews.

## Task 4 — Root AMap and saved-route integration

Files: modules/map/{amap,provider}.ts, shared/types.ts, modules/tripplan/{service,routes}.ts, integration tests.

- [ ] Add AMap v5 transit fixture tests before implementation: parse cost.duration/transit_fee, walking_distance, nested bus lines and steps; missing costs stay unknown; no-route never masquerades as a zero journey.
- [ ] Query actual transit using supported city/date/time/show_fields. Preserve walking/biking versions, add provenance and sanitized instructions.
- [ ] Fresh online query for saved selection with `refreshRoute=true`; original owned saved detail remains accessible and unchanged. Saved snapshot does not receive provider geometry or metric fields.
- [ ] Online saves validate the authoritative online selection, then store independent owned offline estimates. Offline estimate exceeding bounds is explicitly labeled in offline view and cannot invalidate an online-confirmed selection silently. Local-provider saves keep existing validation behavior.
- [ ] Tests prove client metric tampering rejected/ignored, no AMap payload persisted, fresh view uses same user/version/selection and failures retain baseline. No silent endpoint identity conversion.

## Task 5 — Release verification and Git

- [ ] Full server/Web regression and build; Android JVM/SQL/XML/Gradle tests, debug/release build and signature validation. Keep current evidence under docs/upgrade-2026-10-09.
- [ ] Small live AMap smoke check without raw payload persistence; browser/phone tests only where workspace-only runtime is assured. Report untested device behavior honestly.
- [ ] Bump compatible release to 0.3.0/versionCode3, preserve signatures, generate new delivery directory/hash manifest; update README/install notes/report with actual results.
- [ ] Independent final review, resolve material findings, inspect diff and staged files for secrets/build outputs.
- [ ] Commit coherent units on feature branch and push only that branch using existing authorization without persisting external credentials. Verify remote SHA; do not merge main.
