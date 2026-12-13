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
