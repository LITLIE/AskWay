# Explicit-version refresh publication acknowledgement repair

Independent review found a P2: TripDetail marked the operation complete immediately after HTTP success, before sameSelection validation and cache.select/UI publication. Rejection or local store failure could discard the original nonce, so a later retry could prepare a new event. The finding and independent closure are in `review/version-intent-end-to-end-independent.md` and `review/android-publication-closure-independent.md`.

The current repair removes HTTP-level completion. `VersionOnlineRefreshOperation.publishSelection` owns accept → local store → current view/session check → complete UI publish → current check → acknowledgement. TripDetail finally closes the operation only when publicationAcknowledged is true. Rejection, Room-boundary failure, cancellation/stale view and UI publication failure retain the same operation permission for retry. The operation's acknowledgement field is transient and no proof/Room/Preference/SDK fields changed.

Three current-G3 originals were captured separately in `workspace/.agent_tmp/askway-g3/android-publication-before-001`; original pre-G3 images are unchanged. The already-built P2 package is retained there as a superseded artifact, not delivered or installed. Its build evidence remains `android-version-intent-apk-001`; the first package badging check failed because the old native aapt rejects Chinese absolute argv. No final delivery copy occurred. Later checks use an ASCII basename with the workspace working directory.

Evidence retains all attempts:

- `android-version-intent-publication-red-1`: missing new publication API compile failure, 0 executed tests; this alone is an engineering red, not a behavioral proof.
- `android-version-intent-publication-behavior-red-1`: **313 tests / 5 failures**, a compileable isolated copy with original early-HTTP acknowledgement semantics. Current production remained correct throughout. Control source/SHA and exact mutation are in `workspace/.agent_tmp/askway-g3/publication-early-ack-control-001/control.json`. Rejection and local-store failure cause a retry's prepare counter to become 2 under the old semantics.
- `android-version-intent-publication-green-2`: actual production **313/313**, 0 failures/skips.
- `android-version-intent-publication-standard-green-1`: **294/35 fresh suites** covered the repaired production and first four new tests, but preceded the last permission-counter assertion; it is not claimed as full 313-source standard verification.
- Final combined cold/intent verification is **317 JVM / 299 standard, 36 fresh suites**, all failures/errors/skips/stale XML 0. `android-cold-handoff-source-audit.json` freezes all 11 changed paths and 16 protected matches; it includes every publication assertion.

Five meaningful publication tests cover rejected selection, failed local store, stale view/UI publication exception, acknowledgement only after the complete sequence, and rejected/failed publication retries not preparing another permission. Existing 18 intent tests and prior G1/G2/G3 assertions remain. These tests use real production operations and synthetic API/local-store boundaries; they do not claim physical Room or device behavior.

The stage's three hashes and references are in `android-version-intent-publication-source-audit.json`; final source and APK delivery are governed by the later combined cold audit. Root coordinates concrete new-package approval. No new APK was installed and the Goal was not marked complete by this repair.
