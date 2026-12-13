# AskWay 0.4.1 Mobile UI Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development to implement and independently review Task 1. Follow the checkbox steps and record evidence.

**Goal:** 完成用户已批准的海蓝与暖白手机界面首轮改造，并交付已验证的 0.4.1 安装包。

**Architecture:** 保留原生 Android 三端架构和业务层，只整理 XML、共用样式与 Fragment/Adapter 呈现。原生日期时间组件通过现有 editField 提交。现有离线缓存与播放器生命周期继续由当前实现负责。

**Tech Stack:** Kotlin, XML, Material3, Android SDK 34, JDK 21, Gradle 8.5, Python 静态检查。

**Spec:** ../specs/2026-10-29-mobile-ui-design.md

## Global Constraints

- 所有生成、修改、缓存与临时文件只写入 D:\AAA大三上\软件工程及子目录；外部工具及缓存只读。禁用下载/安装依赖。不得修改注册表、系统环境变量或全局配置。
- 不改后端协议、Repository 的保存/修订语义、账号隔离、离线恢复、坐标与触发规则、音频生命周期及现有签名身份。
- 使用已有 Material3/Android 组件，不引入第三方依赖。技术配置与诊断不进入主要产品流程。
- 消息输入与播放器固定区域不能覆盖滚动内容。触控区至少 48dp，正文使用 sp；优先纵向布局兼容小屏与大字体。
- 不提交凭据、数据库、APK、本机配置或缓存；不覆盖其他成员现有改动。

## Task 1: Three-page mobile presentation

**Requirements brief:** 2026-10-29-mobile-ui-work/task-1-brief.md

**Files:** dev/askway-android/app/src/main/res/values{,-night}/colors.xml, values/themes.xml, layout/fragment_planning.xml, layout/fragment_trip_list.xml, layout/item_trip_card.xml, layout/fragment_trip_detail.xml; planning/PlanningFragment.kt; trip/TripCardAdapter.kt, TripDetailFragment.kt; focused XML layouts/drawables when needed.

**Interfaces:** Consume existing PreferenceDto, PlanningState, JourneyCard and TripSession. Produce the same binding IDs and existing event handlers; new UI controls must be wired to render or toggle with view lifetime cleanup.

- [x] Read brief, project contribution rules and page code; identify real interaction gaps before edits.
- [x] Unify palette/style and implement planning stages, grouped fields, DatePickerDialog/TimePickerDialog, timeline and expandable informational notices. Keep blocking validation visible.
- [x] Polish trip overview and current-stop guide hierarchy; preserve fixed player and all fallback actions.
- [x] Run existing XML check and review all dynamic enabled/visible state. Do not add tests mirroring low-impact styling; meaningful interaction helpers require behavioral checks if introduced.
- [x] Write implementation report and independent review package; fix actionable findings and re-review amended scope.

## Task 2: Version, verification and delivery

**Files:** dev/askway-android/app/build.gradle, dev/README.md, dev/交付/AskWay-0.4.1/*, dev/docs/mobile-ui-2026-10-29/*.

**Interfaces:** Use existing build-android-workspace.ps1 and package-delivery.mjs, with ASKWAY_EVIDENCE_DIR=docs/mobile-ui-2026-10-29. Preserve current signing keys.

- [x] Change versionCode 5 to 6 and versionName 0.4.0 to 0.4.1 after Task 1 review.
- [x] Run the existing pure JVM regression script with read-only existing dependencies, and check-layout-structure.py with -B.
- [x] Build :app:assembleDebug and :app:assembleRelease sequentially using dev/scripts/build-android-workspace.ps1; retain workspace build evidence.
- [x] Package both APKs using dev/scripts/package-delivery.mjs; verify embedded version, signature, audio count, ABI and copied-file SHA256.
- [x] Write Chinese install/trial notes, a fresh-device acceptance checklist and final report; update dev/README.md to the new delivery.
- [x] Review final diff and artifact metadata; report actual completion plus new-package device verification limits, retaining all work inside the workspace.
