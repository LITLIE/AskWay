# SDD ledger — plan: 2026-10-09-askway-experience-plan.md

User approved implementation and commit/push to a new feature branch. Main remains at 6fd5e39.

Ruling: Use the current workspace on feat/askway-0.3-experience rather than create a managed checkout outside workspace; reuse existing installed dependencies and preserve configuration. Cost: workers must respect file ownership.
Ruling: Parallel workers own separate platform directories; root owns integration/contracts. This follows session parallel-delegation instruction and avoids conflicting file edits.
Ruling: Raw/provider-derived route data remains online-only; store self-owned offline reference estimates separately. Online-confirmed user choices and latest route queries are separate views, as in approved audit.
Ruling: Root alone commits, stages and pushes, preventing concurrent index changes and credential persistence.

| Boundary | Check |
|---|---|
| Root route fields → planner validator | Optional fields preserve old fixtures; transit fare and walking override sightseeing assumptions only for source=amap |
| Planner → Web | Worker finalizes base-selection/undo contract before client integration; actual displayed selection is base |
| Root tripplan → Web/Android | onlineJourney optional; baseline remains owned/offline; no silent version replacement |
| Android persistence → new routes | Never serialize onlineJourney geometry/fare/steps into owned Room snapshot |
| All → release | Single root verification after isolated worker tests, no concurrent Gradle build |
| Task1 internal | Test input is actual Chinese intent, not just structural removeMust; local edits must assert unchanged other stops |
| Task2 internal | State tests cover identity and dirty state; visual changes have responsive production build |
| Task3 internal | Additive migration preserves old progress; explicit logout distinct from failed renewal |
| Task4 internal | Online validity and local fallback validity not conflated; independent provenance in response |
| Task5 internal | Only verified outcomes reported, no binary/secrets committed |

Baseline: all server77 + rules72 + Web37/typecheck/build pass (docs/upgrade-2026-10-09/baseline). Real Chromium original UI registration/dialog/confirm/generate/save passes, 390/768/1366 no horizontal overflow; screenshots captured. Temporary profile/database removed.

Remote integration: origin/main had advanced to d570425 (repository entry points, token/cache untracking). Feature branch fast-forwarded to that commit before our changes; local main unchanged. GitHub authenticated read/fetch succeeds via existing Windows credential read with helper/store disabled; no credentials written.

Task4 first verification: AMap transit tests initially 4 failures/2 passes, now 6/6. Online save tests initially 4 failures/1 pass, now 6/6 including owned-selection-only fallback. Legacy terminal/idempotency 14/14 after tightening fallback mode provenance. Final integrated review remains pending.

Task1 ownership update: root completed dialog/rules/condition unresolvedPlaces migration (server schema3), 9 intent regressions pass after initial 7/8 failed. Planner worker owns local edits/undo/validator; shared validation belongs to planner worker.

Worker recovery: initial three implementation agents showed no filesystem changes or contract replies for over 25 minutes; all were interrupted before writes. Reassigned scoped platform work to fresh gpt-6-astra agents (web_implementation_v2, android_implementation_v2, planner_implementation_v2). New workers responded and began failed regressions immediately; no overlapping writers.

Task4 live check: production WALK/BIKE/BUS adapters all returned AMap responses. Live v5 revealed nested polyline objects; added failed test then parser fix. AMap now 8/8 including cheap preference; live bus includes geometry, instructions, fare, walking, lines and timestamp. No raw provider payload persisted.

Integrated interim: 106 tests, 104 pass; remaining2 are planner worker's newly added transit/actual-mode regressions under active implementation. Original77, root dialog9, map8 and online-save6 pass. Root stopped shared compilation pending planner completion.

Tasks1/2/3 running as disjoint platform workers. Task4 implemented, integration/review pending. Task5 release/build/docs/push pending.

## Continuation in the current chat

Recovered the interrupted conversation and existing files on 2026-10-09. The previous three workers are idle; their partial changes are preserved. The current `finish_server`, `finish_web` and `finish_android` workers each own their platform directory and will finish focused validation; root owns browser/HTTP acceptance, Gradle builds, release documentation and Git. No platform work is restarted from scratch.

Remote read check: `origin/main` remains d5704250e46cab07285e79248a7816df22f094c3; the feature branch does not yet exist remotely. Existing credentials were read in memory with credential storage disabled. Existing Gradle dependencies were copied into the workspace cache for offline builds.

## Second continuation — delivery completion

Recovered both previous chats and the user's explicit branch-push authorization. Work remains on `feat/askway-0.3-experience` at base `d570425`; local `main` is `6fd5e39` and remote `main` is `d570425`. No feature branch exists remotely at this checkpoint.

Current ownership: `finish_server` owns server completion and its tests; `finish_web` owns Web completion and its tests; `finish_android` owns Android completion and is the sole Gradle operator. Root owns browser/HTTP/live API integration, packaging, documentation, independent review and Git. These workers review the preserved implementation rather than restart it.

Root added a real-browser narrow-screen navigation reachability check to catch the previously observed clipped history tab. Final browser and HTTP checks wait until server/Web builds are stable. Android device validation remains pending and will not be filled from desktop results.

Remaining checkpoints: final server/Web evidence; Android tests/build/signature metadata; browser/HTTP/live API acceptance; independent review and any fixes; accurate release report and manifests; inspect staged content; commit/push feature branch and verify remote SHA. All generated files stay inside the workspace.

Visual review of the preserved desktop/narrow screenshots confirmed two gaps for `finish_web`: the history tab is clipped at 390px, and two expanded warning containers keep the map below the entire 900px first screen. The approved route-centered design requires a compact combined disclosure while retaining all warning details. Root will verify both changes in fresh screenshots.

Worker recovery: `finish_server`, `finish_web`, and `finish_android` returned no acknowledgements or filesystem changes despite direct status requests. All three were explicitly interrupted before edits; ownership transferred to `server_delivery`, `web_delivery`, and `android_delivery`, which acknowledged immediately. Android remains the sole Gradle writer. Web's first verification found state 20/20 and UI 19/22; the three failures are the still-present hidden-draft save controls on the history page. Web also confirmed the new undo contract had not been connected.

Implementation checkpoint: server fresh compile/assets and 113 regressions plus 72 rules passed. Android 45 Gradle, 55 independent JVM, 5 SQLite and 14 XML checks passed, then debug/release/vital lint succeeded. Root packaged both APKs and verified embedded metadata, signatures, ABI/audio contents, SHA-256 and certificate continuity with 0.2.0. A later scoped Android review fix will require a new package pass.

Web review round 1: W1 condition refresh retained stale plan/receipt/undo; W2 online validation violations were omitted; W3 selection recreated AMap and reset its camera. `web_delivery` fixed all three with failed-then-passing regressions. Current Web checks are 33 state + 26 UI + 5 map = 64; typecheck/build passed. Scoped review by `web_review` is pending.

Server/Android independent review: S1 nested names/foreign museum alias mis-match, S2 long or replacement unknown places omitted, S3 negated visit intent added to must. `server_delivery` is fixing these with full service regressions. Android A1 raw UTC timestamps and A2 omitted online conflict messages are assigned to `android_delivery`; preserve snapshot/progress identity while fixing display.

Root integration: first concurrent HTTP/browser run revealed Vite 5 treating port 0 as 5173. The browser test now chooses an explicit free port and uses strictPort; the local launcher rejects port substitution and the HTTP check waits for its own Web startup. Both checks now pass concurrently: browser 17 checkpoints including 360/390/768/1366 widths, remove 7→6 and undo 6→7, save/dirty state, history baseline; HTTP 4 scenario groups. Fresh live WALK/BIKE/BUS adapters all pass. Screenshots were inspected; navigation and compact disclosures are visible. Browser screenshot capture now waits for the closing snackbar to disappear.

All source work remains uncommitted. Pending: scoped fixes/review, final Android repack, final evidence/report refresh and branch-only Git push. No new dependencies or system changes. One manual cleanup of the old inactive browser profile was rejected by automatic policy; retained without retrying through another tool.

Final platform reviews closed W1/W2/W3, S1/S2/S3 and A1/A2. A direct colon-boundary regression found during S1 review was fixed in three extraction patterns and independently closed; final server 157/157, rules 72/72, Web 64/64, Android 49 standard / 59 independent JVM / 5 SQL / 14 XML. Rebuilt debug/release/vital passed; final package and signatures verified. Real browser now has 18 passing checkpoints, including the labelled must-visit message; HTTP 4 groups passed. Whole-branch review found no Critical/Important issue, only the remote-main reference to update.

New upstream state: remote `main` advanced to `04a4d41`, renaming `开发/` to `dev/` and updating collaboration documentation. Its runtime version remains 0.2.0. Local main remains `6fd5e39`.
Ruling: preserve the verified feature in a commit, then adopt the upstream `dev/` layout on the feature branch and merge the upstream documentation. Move the whole directory within the verified workspace so ignored dependencies, local settings, databases and APKs remain with their code. Cost: path-dependent scripts/configuration need a fresh check after the move. No main ref is modified.

Feature committed as `3994bcd`; identical-content directory rename committed as `06287f3` (339 R100 entries). During merge of `04a4d41`, eight source/test rename conflicts were resolved only after verifying their upstream blobs exactly matched the pre-feature base; the reviewed 0.3.0 contents were retained. README conflicts combine upstream `dev/` links with current 0.3.0 delivery. No product source or script differs from the reviewed rename commit.

2026-10-10 final layout verification: all nine server/Web verification steps passed under `dev/` (157 server, 72 rules, 64 Web); browser 18 and HTTP 4 passed; Android release rebuilt from `dev/` with vital lint clean. Repackaged current release SHA begins `d0c98072`; both signer certificates remain identical to 0.2.0. Final scoped layout review reports no new source/path issue. Main refs remain local `6fd5e39`, remote `04a4d41`. Merge commit, push and remote SHA recording are the only remaining delivery operations at this checkpoint.

## Delivery complete — 2026-10-10

Task 1: complete (feature commit `3994bcd`; S1/S2/S3 and colon-boundary reviews closed; 157 server and 72 rules pass).
Task 2: complete (feature commit `3994bcd`; W1/W2/W3 reviews closed; 64 Web checks and real browser workflow pass).
Task 3: complete (feature commit `3994bcd`; A1/A2 reviews closed; 49 standard and 59 independent JVM checks, SQL/XML, APK builds and vital lint pass; physical device checks remain explicitly pending).
Task 4: complete (feature commit `3994bcd`; AMap contract/live checks and owned/online separation reviewed; no provider payload persistence).
Task 5: complete (integration commit `6f6ce35` pushed to `feat/askway-0.3-experience`; authenticated remote read confirms the same SHA; main refs unchanged; final delivery and signature/hash manifests are under `dev/交付/AskWay-0.3.0/`).

Final branch verification is recorded in ignored `dev/docs/upgrade-2026-10-09/git-delivery.json`. Subsequent delivery-record commits only update plan/ledger completion, leaving verified production source and APK contents unchanged. No GitHub Release or physical-device test was claimed. All requested feature work, local packaging and authorized branch publication are complete.
