# Corrected mutation ledger, prepared only

This helper has not listened on any port, touched ADB or connected to a device/backend. The original running ledger and all zero-count evidence remain unchanged. `prepared-001.mjs` is the exact old source with SHA3a5e12c6d03e046d41025ad7a90d9e710eba2a055caec89d799004ce5597825c.

The corrected classification covers Android's actual POST `/api/dialog/field`, condition confirmation, generation, save, server-issued refresh intent and auth separately. Every other API POST/PATCH/PUT/DELETE is counted as otherMutation, so an unrecognized field write cannot disappear into a zero. API GET requests record HTTP success only; business success remains null rather than an inferred zero/true. The proxy records no URL, body, response body, header, token, context, POI ID or coordinate. Requests are forwarded through a loopback-only upstream; only mutation response envelope.code is read in bounded memory.

`selfcheck-002.json` contains actual command times and hashes: the same13 contract tests run against the exact pure classifier extracted from the pinned old helper fail10/pass3; corrected helper passes13/13, exit0. These are local classification tests, not transport/server/device evidence. The earlier red record was a missing-module preparation check; its record timestamp was approximate and is not used as a precise command time. No old result was rewritten.

Start only after Root supplies an authorized fixed-backend loopback port and the revised package has its specific installation approval:

```powershell
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:TEMP='D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\http-ledger-002'
$env:TMP=$env:TEMP
& 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' 'D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\http-ledger-002\ledger.mjs' '<fresh-safe-run-name>' '<authorized-fixed-backend-port>'
```

The helper chooses a fresh loopback listener port and writes ready.json in the new run directory. Do not assume or reuse52281. Root must bind the new explicit reverse and actual App backend config through approved UI, then derive a new scope/identity before Room checks. Do not start another backend/import newdist in this preparatory step.

stdin `phase before_cancel`, `phase after_cancel`, `phase before_apply`, `phase after_apply`, `phase after_save` writes sequential CREATE_NEW phase snapshots plus append-only events.jsonl opened wx. Wait for request_complete/inFlight0 before computing a window delta; do not interpret an in-flight zero. Other mutation count must also be considered. `quit` closes gracefully and writes stopped.json once. Private details never belong in phase labels. Keep the f05 beforefix ledger coverage gap and expected-before-apply original file distinct from a future corrected run.

Current corrected source SHA7ed284404a94128b85cb68a60f4b14b3f7e6f9d2f6110ed9e7f854e34aebc29e. No dependency installation, externalvendor call or global setting change is included.
