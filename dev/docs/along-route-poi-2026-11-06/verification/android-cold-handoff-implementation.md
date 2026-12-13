# Cold planning handoff completion repair

Root observed a visual cold/warm contrast on the old approved f05 build: a cold Tour→current-draft selection returned to Planning with no insertion dialog and no HTTP writes; a warm repeat showed the insertion-position dialog with three positions and cancel. This report cites `review/android-cold-handoff-root.md`; it does not claim device observations of internal inbox fields. The independent source closure is `review/android-cold-handoff-closure-independent.md`.

The cause was the existing perform finally rendering while its Job was still active. consumeAlongRouteSelection correctly blocked that active operation, and no post-completion notification retried consumption. The repair starts the existing coroutine lazily, registers one completion lease before start, and posts one callback only after successful Job completion. Before acting it checks the captured view, same repository/session, current operation generation, resumed state, UI/repository idle and non-uncertain conditions. Old/cancelled operations cannot clear or consume a newer operation. The callback directly consumes, without extra map rendering, polling, location collectors or fit/follow changes.

The explicit new-draft branch now uses the same afterCompleted fence rather than its former weak binding.root.post. It additionally checks the returned new pref and journey, plus the original 120-second intent age. Hidden views, another account/draft, expired choices and uncertain writes remain blocked. Current-draft delivery performs no condition writes; selecting a new draft uses only the original explicitly authorized newPlanning request, then the existing insertion/name/stay confirmation and G2 editor. No automatic confirmation/generation retry was added.

The phase's current originals for PlanningFragment, AlongRouteSelectionIntent and JVM runner, plus new-path manifest, were captured at `workspace/.agent_tmp/askway-g3/android-cold-handoff-before-001`; prior authoritative images were reused without overwrite. Current combined changed scope is 11 files listed with full SHA256/bytes in `android-cold-handoff-source-audit.json`.

Evidence:

| Attempt | Actual scope/result |
| --- | --- |
| cold-handoff-red-1 | Compile failure, 0 tests: new completion API absent and initial fixture typing errors, retained |
| cold-handoff-red-2 | Corrected fixture, new completion API absent, compile failure/0 tests |
| cold-handoff-green-1 | Initial real-production JVM317/317 |
| cold-handoff-standard-green-1 | Failed test compilation across main/test modules; 294 old tests/35 XML all stale, never claimed passing for cold fix |
| cold-handoff-standard-green-2 | **299/299, 36 suites, exit0, failure/error/skip/stale0**, fresh XML |
| cold-handoff-behavior-red-1 | **317 tests / 3 failures**, compileable isolated old no-completion-notification semantics; production remained correct |
| cold-handoff-green-2 | **Actual production JVM317/317, 0 failures/skips**, after the negative control |

The isolated old control retains the arm API but omits the post-completion notification, matching the original active-finally-render/no-notify behavior. Its source SHA, mutation and commands are in `workspace/.agent_tmp/askway-g3/cold-no-completion-control-001/control.json` and corresponding run evidence. It fails cold current-draft delivery, newer-completed-operation delivery and new-draft insertion; this is behavioral proof rather than treating compile0 as an executed red. Standard and JVM runs are serial and overlap, so counts are not added.

Four new async tests use actual PlanningRepository.loadDraft/newPlanning, synthetic HTTP responses, the real completion lease and inbox, and the existing G2 RouteStopEditState. They demonstrate: zero delivery while cold load is active; exactly one after completion, original conditions unchanged/no writes until confirmation; stale view/owner/cancelled job rejection; newer busy operation and wrong-pref/expired rejection; and the explicit new-draft path waiting for its own completed creation before local insertion. Existing 18 intent tests, five publication tests and prior G1/G2/G3 suites are preserved. The final standard run includes the last publication permission-counter test as well.

All caches/temp/user profiles remain workspace-local; existing JDK/SDK/dependency cache are read-only, offline, no installation/download. All 16 protected source hashes match. Root handles the eventual package approval and device test. The interim P2 package and aapt failure remain preserved; final host APK reconstruction/checking follows only after the independent closure. No new device installation, actual positioning or vendor request is claimed by these host tests.
