# Android firstframe 重入 P2 修复记录

本次修复初始化期间同步 SDK 失败、销毁或 owner 变化后，旧 initialize 返回值覆盖最新 Gate 状态的问题。源码与主机测试已冻结；首次帧接入仍为待设备验证的候选。未构建或安装新 APK，不据此关闭 09 实机启动根因，也不宣称 SDK、真实定位或设备验收通过。

Gate 保存每次尝试的代次与 owner；initialize 返回后仅在同代次、同 owner、仍 INITIALIZING、请求未取消且 current 条件有效时提交结果。SDK 失败、销毁、取消、切 owner 均使旧提交失效。Host 捕获 owner/current，并在 init、onResume 后核对 wrapper 身份、可用状态、会话、附着、前台、可见与自然窗口焦点；同步 onResume 失败不会返回成功并覆盖 FAILED。显式重试可复用已有根帧证据，普通 configure 不自动重新创建 SDK。

PlanningFragment 原 plan 分支的直接 configure 已统一到 configurePlanningMap 会话与视图门控，与登录初始配置和显式重试入口一致。未修改 AmapViewWrapper、保护文件、服务端预算、Node workers、定位订阅或设备。

新增三个实际可编译行为测试：初始化内部 sdkFailed 后返回 true，初始化内部 destroy 后返回 true，旧 owner 返回 true 期间新 owner 初始化失败。首红 335 项中 3 项失败；生产修复后 335 项 JVM 全通过。测试使用真实纯 Gate 的重入回调，标准 Gradle 编译真实 Host/Observer/Activity；未将其称为 SDK onResume 的设备实测。

| 执行 | UTC 开始 / 结束 | 秒 | exit | 实际结果 |
| --- | --- | ---: | ---: | --- |
| firstframe-reentrant-red-1 | 02:00:32.619 / 02:01:00.148 | 27.529 | 1 | 335 tests，3 failures；可编译旧语义行为红 |
| firstframe-reentrant-green-1 | 02:02:53.280 / 02:03:19.882 | 26.602 | 0 | 335 tests，failures/skipped 0 |
| firstframe-reentrant-standard-green-1 | 02:04:28.791 / 02:05:52.337 | 83.546 | 0 | 317 tests，37 fresh suites，failure/error/skip/stale XML 0 |

日期均为 2026-11-07 UTC。实际命令、G2/G3 export 哈希与计数保存在三个 run.json。JVM 与标准套件重叠，不相加。旧 299 标准、317 JVM 范围及原 15 个帧测试保留，当前帧测试共 18 个。前阶段编译红、eager-init 行为红及旧绿证据保留，上一 source-audit 由本次新审计接续，不覆盖旧报告。

四个修改前当前候选完整原件保存于 workspace .agent_tmp/askway-g3/android-firstframe-reentrant-before-001。authoritative pre-G3 原件只校验复用，未用候选覆盖；两个新报告路径先登记 existed=false。最新所有 9 个相关源、4 个阶段原件、authoritative 原件及 16 个受保护文件的实际哈希在 android-firstframe-reentrant-source-audit.json。

API29+ 的公有 FrameCommitCallback 表示 renderer commit，仍不能等同 present/WmHasDrawn。API24–28 的公有 hardware Window FrameMetrics 表示窗口已渲染，与 compositor commit 的证据等级不同。Window/Decor 代次早登记并锁存帧证据，门控另查焦点/可见/前台；layout、post、SDK MapLoaded 不算根帧证据。software/noHWUI 或无法观测公开事件时为明确 UNSUPPORTED，不能作为 G3 成功。仍需独立 closure 与具体新 APK 的人类安装批准后，由唯一设备代理验证根帧已完成再接入 SDK 是否消除启动阻塞。