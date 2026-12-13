# AskWay 0.4.2 map visualization fix

用户要求修复规划地图和路线无法有效可视化的问题，使用高德卫星/交通地图，并再次检查技术处理漏洞。依据当前 0.4.1 工作区（含此前未提交 UI 改动）继续，不覆盖此前成果或其他成员文件。

## Root causes confirmed

- Planning XML hardcodes SimpleMapView, so no AMap is ever created there. No Android map-type or traffic-layer control exists.
- TripLegDto already receives live polyline, but Android map rendering receives only Spot and draws a solid line between attraction coordinates.
- MapView.map is read before onCreate; camera fit runs before map loaded/layout; loading timeout includes paused time; host does not forward map-only saved state.
- Server flattens only present polyline chunks across missing steps/railway, potentially drawing unprovided gaps as real road geometry.

## Binding scope and constraints

- All writes/temp/cache stay under D:\AAA大三上\软件工程. Outside tools/caches read-only. No dependency installs, system/user global config, registry or default device tools.
- Preserve prior uncommitted changes, Android applicationId/signing identity, backend route/proof/owner contracts, selection/undo/save, offline cache, GPS coordinate conversion and audio.
- Existing SDK only. User controls ordinary/satellite map and independent live-traffic overlay. SDK is created only after existing onlineMapConsent.
- Real geometry uses GCJ-02, input lng,lat, output LatLng(lat,lng), finite/range checks. Source estimate/invalid/missing geometry is a clearly described dashed schematic; never invent roads. Provider geometry remains in process memory and outside OwnedSnapshotCodec.
- UI geometry is independent of activity/progress/guide targets. Updating routes must refresh polyline even with same spots; preserve GPS/selection/view during metadata updates, while new planning routes can fit actual route bounds.

## Task A: Android map repair

Brief: amap-visualization-work/android-brief.md. One implementer owns Android map/controller, planning/detail integration and meaningful JVM tests. Independent review covers initialization, pause/destroy/late callbacks, gesture handling, geometry and privacy. Controller runs standard tests and both APK builds.

- [x] Reproduce lack of road rendering using meaningful failing geometry/state regression tests.
- [x] Fix SDK create/ready/layout/resume/pause/destroy and bounded rendering state.
- [x] Integrate planning and displayLegs in detail, map type/traffic controls, full-route viewport and explicit fallback status.
- [x] Run focused regression, XML checks and independent review/fix verification.

## Task B: Conservative server geometry integrity

Independent server implementer may work in parallel: files do not overlap Android and no API change is required. Brief: amap-visualization-work/server-brief.md.

- [x] Add red tests for omitted geometry between provided chunks / rail transfer.
- [x] Suppress unsafe whole-leg polyline when any known required section lacks geometry or pieces do not join; keep route metrics/fare/details.
- [x] Green targeted provider/transit tests and build; independently review data provenance and no persistence.

## Task C: Delivery and verification

- [x] Version 0.4.2/code7; standard Android tests, relevant server tests/build, debug/release builds and package verification.
- [x] Confirm signing identity/metadata/SHA, update delivery/readmes and technical report including original root causes and device limits.
- [x] No claim of actual satellite tiles/device rendering without device evidence. No preview illustration used to prove SDK rendering.

## Final delivery record — 2026-10-30

- Source/tests/build/package work complete. Final standard Android run: 109 tests, 31 tasks actually re-executed with the optional `-RerunTasks`; independent JVM: 124; server: 221. Android sets overlap and are not added together.
- Real WALK/BIKE geometry restored with 2m metric join budget; missing pieces and the observed ~15m BUS gap remain rejected. BUS alternatives retain complete geometry.
- Final read-only map/server review and the build-switch follow-up found no confirmed Critical/Important issue. Prior camera-rotation and hidden-session findings were checked against the source fixes.
- Both APKs contain the new map classes, version 0.4.2/code7, corresponding unchanged 0.4.1 signatures, ARM64/ARMv7 and 20 MP3s. Copied-file SHA256 checked.
- [Delivery and verification report](../../amap-visualization-2026-10-30/交付与验证报告.md); device checks remain pending in the delivery acceptance record. No actual satellite/traffic rendering is claimed.
