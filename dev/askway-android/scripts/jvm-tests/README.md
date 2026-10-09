# Android session and audio checks on the JVM

The regular JVM runner compiles the production AudioPlayer.kt and PlaybackSequence.kt against the small Java platform doubles in stubs/. The tests control initialization callbacks, utterance-start callbacks, and the main Handler clock. Production timeout, cancellation, request generations, state transitions, and cleanup all execute unchanged.

These files are outside app/src and are never included in Gradle's unit tests or APKs. They require no extra dependencies. The harness does not emulate Android's TTS binder, the system audio engine, MP3 decoding, or device lifecycle delivery; those still require device testing. In-memory assets exercise text/file identity matching and reject edited narration before opening the MP3 decoder.

SessionContinuityTest executes the real AppPrefs against an in-memory SharedPreferences boundary. It checks failed same-account renewal, stale request rejection, changed accounts, registration, server changes, and explicit logout. This harness does not replace device persistence/process recreation testing.

Run from askway-android with an existing JDK and dependency cache:

    ./scripts/run-pure-jvm-tests.ps1 -RunName tts-check

The runner uses its existing -JavaExecutable and -ReadOnlyDependencyRoot overrides. All compiler outputs, temporary files, Java user directories, and logs remain under .agent_tmp/pure-jvm-tests/<RunName>/ in this Android project.
