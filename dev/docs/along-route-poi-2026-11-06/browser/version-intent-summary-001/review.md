# Fresh version intent browser verification

All six fresh browser suites completed with exit 0 and page errors 0. The total is 97/97 behavior checks: prior G1 13, legacy 19, G2 controlled 23, official SDK 8, and G3 controlled/official 17 each. Each G3 run retains all original 11 checks and adds six groups exercising actual page controls and request observers: passive latest/page/row reads with no prepare/query intent; explicit empty-JSON prepare then same-version GET and failed GET preserving the version; identical issued token on retry; actual storage/saved-version exclusion and old-version immutability; unsupported preparation falling back to the readable main route; delayed preparation discarded after a version change with no old intent GET or condition write. The opaque token was compared only in memory; evidence contains booleans and counts.

| Suite | Passed | Exit | Seconds | Started UTC |
| --- | --- | --- | --- | --- |
| g1 | 13/13 | 0 | 10.387 | 2026-11-06T17:46:25.901Z |
| legacy | 19/19 | 0 | 9.620 | 2026-11-06T17:46:50.122Z |
| g2 | 23/23 | 0 | 37.502 | 2026-11-06T17:46:50.122Z |
| sdk | 8/8 | 0 | 23.045 | 2026-11-06T17:47:14.918Z |
| g3 | 17/17 | 0 | 15.534 | 2026-11-06T17:47:14.919Z |
| g3real | 17/17 | 0 | 22.036 | 2026-11-06T17:48:11.442Z |

The launcher in .agent_tmp/askway-g3/browser-version-intent/launch.mjs binds the original import URL while loading audited scripts in memory. No original product/test script or previous evidence was changed. Each attempt records the original script SHA, adapted source SHA, launcher SHA, times, command, counts and before/after SHA of six Web files and two server dist files. These eight source SHA remained unchanged in every run. Root built the current server/Web beforehand; this agent did not run a build or touch a device.

Database/profile/cache/temp paths are inside the authorized workspace, with DB_PATH set before application imports. Chromium and Playwright dependencies outside the workspace are existing read-only binaries; no installation/download occurred. Controlled suites block external traffic. Official SDK suites use external official SDK/map domains, while route/provider/location inputs remain synthetic. Each run creates fresh evidence/profile paths; no completed attempt was overwritten. G1/legacy remove only their new guarded scratch paths; G2/SDK/G3 retain their new scratch paths. Earlier/refused cleanup paths were untouched.

Official SDK visual limits: G2 SDK8 loaded official constructors, observed complete events, and both inspected screenshots visibly show roads/labels; its domain diagnostics include two failed data requests and NETWORK_ERROR. G3 SDK17 also observed complete in all three screenshots and passed the interaction/intent checks, but its classified-map screenshot remains a gray grid and 118 data-domain requests failed. Real base-map or visible route rendering is not confirmed for G3. The 17 checks must not be presented as successful real-road rendering, real provider routes/POI, or physical GPS/device acceptance.

The authoritative Web before manifest now has the new version-route-refresh.ts existed=false/original=null entry, derived from the actual phase-before snapshot. This agent did not capture current G3 source as a pre-G3 original.

Privacy audit scans only the six new evidence folders, excluding runtime profile/cache, isolated SQLite and images. It compares configured credential values privately and emits only counts. Export scans exclude along-route collections/context/raw geometry; explicit selected synthetic name/coordinates and owned snapshots are valid cross-end user facts. Summary/source SHA and exact domain-only counts are in summary.json, scalar privacy results in privacy-audit.json. Main delivery documents remain Root-owned.
