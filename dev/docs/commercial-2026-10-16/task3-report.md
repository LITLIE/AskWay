# Task 3 主导航、我的与旅行卡片

日期：2026-10-16。按已批准的 mobile-commercial-design 和计划 Task 3 实施。

## 实现与契约

- 一级导航为「问途｜行程｜我的」。MainActivity 提供 showPlanning/showTripList/showAccount/showTripDetail；根页面按 tag 保留，隐藏页停在 STARTED，活动页为 RESUMED。游览页压入返回栈，返回原入口。规划模块约定在 onResume 检测 scope/epoch 变化后重新读取草稿，同一会话切换页签保留内存方案。
- 我的页集中登录、注册、退出、服务地址、离线资料状态和帮助说明。认证结果检查请求代数、服务地址与 epoch；同账号续登失败保留原本机行程入口。缓存状态在页面恢复和认证结果后重新读取。
- 行程页先恢复当前 scope 的 Room 历史与执行选择，再读取 JourneyApi.journeys。TripCardAdapter 每旅行一张卡，卡片内选择保存安排，展示本机下载状态。集合刷新仅更新可选卡片，不自动改变执行修订。
- 选择未下载安排时使用现有 TripRepository.fetchLatest(versionId)，再次核对版本与账号。切换游览前读取当前版本进度并确认；Room select 成功后才发布 TripSession 执行选择。离开行程页会取消尚未完成的打开操作并关闭选择对话框，避免迟到响应在其他入口自动打开游览。
- JourneyGrouping 按旅行为单位合并云端和本机版本；云端归属优先处理旧本机标识，J-history-* 明确标记历史组，输出的执行标记也校验账号归属。
- 游览 XML 保留所有既有绑定 ID；突出当前站、下一站、到达/完成、导航、讲解；地图 220dp；定位和手动操作可展开。route_scroll 使用剩余空间，player_bar 在滚动区外固定参与布局，播放/停止按钮为 48dp。新增 location_details/btn_location_details 对接集成者的游览逻辑。
- 全局浅色 Material3、浅灰背景、海蓝按钮统一。夜间资源与当前 Light 主题一致，避免白色卡片出现浅色文字。

## 验证证据

- 初始分组测试 RED：docs/commercial-2026-10-16/android/journey-grouping-red.log。
- 新增两项分组回归 RED：Android .agent_tmp/pure-jvm-tests/commercial-red/tests.log，93 项运行，失败为 cloudJourneyIdentityKeepsCachedRevisionOnOneCard 与 migratedHistoryGroupIsExplicitlyMarkedLegacy。之后实施对应分组合并和历史标签修正。
- 账号边界回归 RED：Android .agent_tmp/pure-jvm-tests/commercial-edge-red/tests.log，foreignExecutionNeverMarksAnOwnedCardActive 期望 null、实际 v1；之后增加执行输出归属校验。该次日志也含规划模块当时正在处理的独立回归失败。
- python -B scripts/check-layout-structure.py：退出码 0，24 个 XML 解析通过；行程卡片滚动区、规划固定输入区和游览固定播放器结构检查通过。
- 独立 XML/绑定核对：activity_main/account/trip_list/item_trip_card/trip_detail 分别有 2/12/7/7/32 个代码引用绑定，均在对应 XML 中存在。git diff --check 退出码 0。
- GREEN、Android 标准单测与 debug/release 构建由集成者统一执行。上述静态检查不能证明实际屏幕排版、定位、地图授权或音频播放已在真机通过。

## 文件与约束

修改/新增位于 MainActivity、account/*、trip/TripListFragment/TripCardAdapter/JourneyGrouping、JourneyApi/JourneyDto、JourneyGroupingTest 及对应 layout/menu/color/drawable/values；ApiClient 和 TripDetailFragment 逻辑由集成者维护。未运行 Gradle、安装、下载、浏览器、adb 或 Git 写操作；所有文件写入在工作区内。

## 最终集成补充（2026-10-17）

上述实施与验证是阶段交接记录。最终集成已执行标准 Gradle 单测和构建。审查发现登录响应在切换页签后返回时，可见页不会重新绑定会话；现已通过 `AppPrefs.sessionEpoch` 与 `repeatOnLifecycle(RESUMED)` 更新规划和行程页，替换阶段设计中的单次 `onResume()` 检查。同一会话保留规划仓库，行程收到新会话时关闭旧选择对话框并取消旧请求。独立修复复核见[最终代码审查记录](final-code-review.md)，当前自动验证与安装包状态以[交付与验证报告](交付与验证报告.md)为准；设备运行仍待验收。
