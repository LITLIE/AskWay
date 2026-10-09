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
