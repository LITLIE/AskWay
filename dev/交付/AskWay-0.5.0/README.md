# AskWay 0.5.0 Android candidates

Both APKs use application ID `com.askway.app`, version code 8, minSdk 24 and targetSdk 34. `artifacts.json` records embedded metadata, verified signing certificates, ABI targets, file sizes and SHA-256 values; `SHA256SUMS.txt` contains the file checksums.

- `AskWay-0.5.0-debug.apk` targets the MuMu/x86_64 emulator. Its native libraries are deliberately stripped and its map uses the emulator fallback path. It was installed on the Android 12 MuMu instance for the UI checks listed in `docs/release-hardening-2026-12-10/verification.md`.
- `AskWay-0.5.0-release.apk` contains ARM64 and ARMv7 native libraries for Android devices. Its signature and embedded metadata were verified on the build host; it has not been installed on an ARM device. Static APK comparison shows the 0.4.2 and 0.5.0 Room schemas match, but package-upgrade and cached-data persistence have not been device-tested.
