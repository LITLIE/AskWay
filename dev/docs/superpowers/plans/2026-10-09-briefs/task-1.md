# AskWay 0.3 experience implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Track all completed work in the matching progress ledger. Each task owns its specified files; root integrates and commits.

**Goal:** Improve accurate AMap-first planning, controlled edits, saved/live route semantics, and usable Web/Android execution, then verify and push a feature branch.

**Architecture:** Retain React/MUI, modular Node/SQLite, and native Kotlin. Add optional route detail fields without breaking old data. Persist self-owned selections/estimates; online route information is refreshed and displayed separately, never silently substituted for the selected execution version or persisted as provider content.

**Tech Stack:** Node22, TypeScript, React18, MUI5, Express, SQLite; Kotlin, Room, Android SDK34/JDK21/Gradle8.5.

**Spec:** ../../09_产品体验审计与下一阶段改进方案_2026-10-09.md (resolved from project root: 09_产品体验审计与下一阶段改进方案_2026-10-09.md); user approved implementation and pushing a new feature branch on 2026-10-09.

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
