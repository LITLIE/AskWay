# 独立展示修复代码审查（2026-11-12）

审查对象是本轮 Web 原生 disclosure 最小补丁，以及 Android `tv_map_location` 圆角内容内边距最小补丁。审查读取指定 patch、报告、修改前快照和当前产品源，并以只读 `git diff --no-index` 确认当前源差异与审查 patch 一致；另核读当前 MUI FocusTrap 的候选选择逻辑和现有结果元数据。未运行设备、浏览器、构建或测试；只新增本审查文件。

| 补丁 | Spec verdict（规格符合性） | Quality verdict（实现质量） |
| --- | --- | --- |
| Web 原生 summary 触摸区与焦点候选修复 | **PASS** | **PASS** |
| Android 地图状态 TextView 圆角内边距修复 | **PASS** | **PASS** |

在这两份指定最小差异中，没有发现需要修改的具体规格违例或实现缺陷。以上 verdict 限定于本轮代码差异及下述已有证据范围。

## Web 核对

输入为 [web-disclosure-review.patch](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/verification/continuation-2026-11-12/web-disclosure-review.patch) 和 [web-disclosure-fix.md](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/verification/continuation-2026-11-12/web-disclosure-fix.md)。相对于 `web-pre-disclosure` 五份完整源快照，当前产品差异确实只有一段 8 行 CSS 和六处 `tabIndex={0}`。

- `summary` 采用 `box-sizing: border-box`、`min-width/min-height: 48px`、`padding-block: 12px`。最小尺寸作用于 summary 本身的点击盒；文字较长时可以自然增高，没有固定高度或缩字。源内六处 summary 均处于指定新流程。
- 六处仍是 `Box component="summary"`，并仍位于原生 `details` 中。补丁没有改变 display/list-style，没有隐藏 marker，也没有新增 `onClick`、`onKeyDown`、`preventDefault` 或手工 open 状态逻辑。浏览器继续负责原生 Enter/Space 展开与收起。
- 当前 MUI FocusTrap 的 `candidatesSelector` 包含 `[tabindex]`，但没有 `summary`。显式 `tabIndex={0}` 使这些元素进入原有候选集合并保持文档顺序；没有使用正 tabIndex、替换 FocusTrap、关闭焦点限制或覆盖焦点恢复。该实现直接对应本轮根因。
- 五份前后完整 diff 没有 callback、Dialog Escape 接线、请求、保存/采用/撤销逻辑或地图 props/key 的修改。静态审查支持这些接线保持原样；实际闭环行为采用下列已有 GREEN。

现有 [web-special-dialogs-004/result.json](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/browser/web-special-dialogs-004/result.json) 的元数据为 `passed: true`、132 checks、0 failed checks、0 pageErrors，13 份 production source 的 before/after 完全一致。指定报告记录 466 可见文字样本、108 稳定焦点观察、每个窗口正向/反向各至少两轮 Tab 闭环，以及原生 marker、Enter/Space、Escape 和取消/刷新 callback 的 GREEN。本审查未重复这些观察，也未将所有原帧称为本审查逐张目视通过。

现有 [regression-disclosures-001/acceptance.json](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/browser/regression-disclosures-001/acceptance.json) 的总 `passed` 为 true；报告中的 Web 342、原六组 97、独立 G4 37 为既有重放结果。本审查没有增加测试计数。特殊窗口的上游旅行 proof/callback 为合法合成边界，其结果用于展示、键盘与呈现接线判断。

## Android 核对

输入为 [android-source-diff.patch](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/verification/rounded-map-header-green-001/android-source-diff.patch) 和 [REPORT.md](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/verification/rounded-map-header-green-001/REPORT.md)。当前完整 XML 相对于 `rounded-map-header-before-001/fragment_trip_detail.xml` 的实际差异与 patch 一致：仅展开目标 TextView 的起始标签并增加四项 padding。

- 当前 `AskWay.Card` 是 20dp 圆角和 1dp 描边；引用的 `space_16/space_12/space_8` 分别为 16/12/8dp。`tv_map_location` 的 start/end 16dp、top 12dp 将内容起点移入卡片上角的安全区域；bottom 8dp 保留文字与后续动作的间距。start/end 对称也保留布局方向适配。
- 原文、BODY text appearance/role、颜色、`accessibilityLiveRegion="polite"` 和目标 TextView 的 `match_parent/wrap_content` 属性均保持。补丁没有固定文字高度、设置 ellipsize、缩小字体或删减事实。
- Card、父 LinearLayout、三个地图控制按钮及 `RouteMapHost` 的布局属性没有修改；MapHost 仍为 `match_parent/220dp`。补丁没有地图类、相机或业务代码修改。内边距会自然减少文字内容宽度并增加该行的测量高度，报告已把受此影响的实际界面复核留给候选 010 验收。

现有 [geometry.json](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/verification/rounded-map-header-green-001/geometry.json) 明确限定为资源内容框起点相对圆弧/描边的保守几何检查，两上角均 passed。报告已有 7 项几何 GREEN、资源检查、候选 010 构建和 191 份输入绑定；本审查没有重跑。旧候选 009 真实 RED 图与修改前原件保留为历史证据。

现有 [final-check.json](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/verification/rounded-map-header-green-001/final-check.json) 记录 `mapHostTagUnchanged: true`，候选 010 为 47,946,022 bytes，SHA-256 为 `11c3bcfebdf03fe60034ae0473eafda2c25542faf98360f1edf84d6531de97b4`。本审查的 Android PASS 是源代码与资源几何规格判断，**不代表候选 010 实际字形、行数、点击区或设备截图已通过**。

## 审查时当前源绑定

| 当前源 | SHA-256 |
| --- | --- |
| [Web index.css](D:/AAA大三上/软件工程/问途立项/dev/askway-web/src/styles/index.css) | `012a4a6f836583327d19d8972492b2b399574e9ed609d6366af76602f924b797` |
| [PlanComparison.tsx](D:/AAA大三上/软件工程/问途立项/dev/askway-web/src/features/itinerary/PlanComparison.tsx) | `5fb9b676f5ee3eec2ff145fb71d3a5540c66f5c0e4dcc401bb02353c5abc38cd` |
| [ValidationNotice.tsx](D:/AAA大三上/软件工程/问途立项/dev/askway-web/src/features/itinerary/ValidationNotice.tsx) | `2232570afd4196358dd756bb3fc47e5baf3361f6f5639a1baf92cbeaf611e1d1` |
| [ItineraryPanel.tsx](D:/AAA大三上/软件工程/问途立项/dev/askway-web/src/features/itinerary/ItineraryPanel.tsx) | `2891086464f63081482c27d13f4de0bb06bf43ce898cbdc8c63374ed568fe761` |
| [Timeline.tsx](D:/AAA大三上/软件工程/问途立项/dev/askway-web/src/features/itinerary/Timeline.tsx) | `de5eab2cfbcf905d7ec7da44839b059ce72464554fe7c7600418d71d38530700` |
| [fragment_trip_detail.xml](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/res/layout/fragment_trip_detail.xml) | `37a81055b137e282a46834d262284937a4e3aa58acfbb9783a80f26b8899b216` |
| [Android themes.xml](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/res/values/themes.xml) | `b7c27fb25701fda16c95bff5e3400fe2e30a0cefaa053c6c29fd0a6c32dd63b9` |
| [Android dimens.xml](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/res/values/dimens.xml) | `04183cf4682f7c94bea1c893e65609c84f2665f45a764417ed8f8ac080871e4e` |

具体 findings：**0**。本审查没有修改上述产品文件、旧快照、验证结果或恢复入口。
