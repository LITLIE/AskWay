# Android session and audio checks on the JVM

The regular JVM runner compiles the production AudioPlayer.kt and PlaybackSequence.kt against the small Java platform doubles in stubs/. The tests control initialization callbacks, utterance-start callbacks, and the main Handler clock. Production timeout, cancellation, request generations, state transitions, and cleanup all execute unchanged.

These files are outside app/src and are never included in Gradle's unit tests or APKs. They require no extra dependencies. The harness does not emulate Android's TTS binder, the system audio engine, MP3 decoding, or device lifecycle delivery; those still require device testing. In-memory assets exercise text/file identity matching and reject edited narration before opening the MP3 decoder.

SessionContinuityTest executes the real AppPrefs against an in-memory SharedPreferences boundary. It checks failed same-account renewal, stale request rejection, changed accounts, registration, server changes, and explicit logout. This harness does not replace device persistence/process recreation testing.

RouteStopCacheRoundtripTest executes the production TripLatestDto, TripRepository, OwnedSnapshotCodec schema 4, and TripCacheRepository. Only HTTP and the DAO/transaction boundary use in-memory doubles; this is not evidence of Android Room disk persistence or process recreation. The production Context constructor still uses RoomTripCacheStore and the original Room transactions. JVM Room annotations and the fail-fast RoomTripCacheStore declaration only provide the compilation boundary; they are outside app/src and never enter the APK. The shared synthetic route-stops.json covers 0/1/5 waypoints and two equal names at different coordinates. Set ASKWAY_ROUTE_STOPS_EXPORT to a browser saved-trip whitelist JSON export to require the same production pipeline to consume that file; a configured missing or malformed file fails. An unset variable runs the shared fixture regression and prints its narrower evidence scope.

Run from askway-android with an existing JDK and dependency cache:

    ./scripts/run-pure-jvm-tests.ps1 -RunName tts-check

The runner uses its existing -JavaExecutable and -ReadOnlyDependencyRoot overrides. All compiler outputs, temporary files, Java user directories, and logs remain under .agent_tmp/pure-jvm-tests/<RunName>/ in this Android project.


## 0.5.0 content and real HTTP contracts

The runner now includes `ContentPrivacyContractTest` and the discovery application repository checks. To also execute production Retrofit/Gson against a real isolated server, build the backend, then run `node dev/askway-android/scripts/start-content-contract-server.mjs` from the repository root with an existing Node 22 runtime. This helper creates a fresh synthetic DB and media directory below the workspace `.agent_tmp`, binds a random loopback port, prints the origin and stop marker paths, and never opens the business database. Set the process environment `ASKWAY_CONTENT_HTTP_BASE` to the printed origin before running `run-pure-jvm-tests.ps1`. Write the printed stop marker (or press Ctrl+C in that helper terminal) afterward; the helper closes and removes only its own temporary directory. It also expires after 15 minutes.

`ContentHttpContractTest` checks the real editorial DTO and directory stops, unchanged draft after browsing, favorites, structured apply and idempotent retry, owner-only pending posts, edits, deletes and role data. It does not emulate Android Views, a real image picker, device storage, GPS, or playback.
