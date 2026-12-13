# Windows 小字号浅色原图复核（限定四张）

已完成本分工的 4/4 张原图目视。budget、modes、route-points、revisions 在 small-light-fs10 当前静态可见内容中未发现文字重叠、异常省略、字形裁切或固定操作文字裁切。此结论只覆盖本分工四张原图及本帧可见内容。

候选：012；APK SHA-256：3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d。API32 由父任务给定，未重新连接设备核验。矩阵四行均匹配候选 SHA 与 display=6、tier=SMALL、fontScale=1、uiMode=17（浅色）。四张 PNG IHDR 均为 1080×1920，逐张通过 view_image(detail=original) 展示并目视，没有生成缩略图、拼图或裁剪替代原图。

## budget — REVIEWED

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\screen-windows-baseline-current012-001-budget-small-light-fs10\screen.png
SHA-256：f3cdf38682a9ac105044f25b5a20049f8777b416bd7014c5325214a3fbe78d9d

- 白色预算弹窗位于灰色遮罩之上；“修改预算金额”单行完整，标题四周留白可见，未见贴边或字符切口。
- 输入值“1000”及底部横线完整；输入区域与标题、按钮区分开，未见文字重叠。
- “取消”和“更新”上下分列，文字完整并位于弹窗内，周围留白足够；静态原图未见操作文字裁切或省略。
- 背景表单受弹窗遮罩覆盖；下方“预算口径”行在背景滚动视口边缘部分可见，属于本帧边界，不能据此判为永久不可达。

无障碍关闭证据：既有矩阵 closedByNormalUi=true；对应 ui-safe.json 的“取消”节点为 android:id/button2，bounds=[111,949][969,1093]，enabled/clickable=true。仅引用既有无障碍树与正常 UI 关闭记录；本次没有点击、读屏、触摸关闭或无障碍服务开关操作。

局部滚动可见边界：预算输入与两操作均完整可见；本图未展示弹窗内滚动过程。  完整滚动可达性为 NOT VERIFIED；本记录不判任何视口外项永久不可达。

## modes — REVIEWED

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\screen-windows-baseline-current012-001-modes-small-light-fs10\screen.png
SHA-256：b05c80c54b580ab5c88171db27bd95f2b626d313f6ff0117d427310a09ee445c

- “可接受的交通方式，可多选”标题单行完整可见，与列表之间留白明显。
- 步行、骑行、公共交通、驾车、打车五项均可见；步行、骑行、驾车说明自然换成两行，行内字形和行末均完整，未见重叠、字形切口或省略号。
- 步行复选框为蓝色勾选，其余四项未选轮廓清楚；复选框列与文字列有可辨间距。
- “取消”“更新”在列表下方上下分列，均在弹窗边界内完整可见；背景表单、输入框和发送按钮被遮罩/弹窗覆盖，不能用该遮挡判背景操作不可达。

无障碍关闭证据：既有矩阵 closedByNormalUi=true；对应 ui-safe.json 的“取消”节点为 android:id/button2，bounds=[111,1269][969,1413]，enabled/clickable=true。仅引用既有无障碍树与正常 UI 关闭记录；本次没有点击、读屏、触摸关闭或无障碍服务开关操作。

局部滚动可见边界：当前列表视口中五个选项与两个操作完整可见；不证明列表所有潜在滚动状态或滚动手势。  完整滚动可达性为 NOT VERIFIED；本记录不判任何视口外项永久不可达。

## route-points — REVIEWED

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\screen-windows-baseline-current012-001-route-points-small-light-fs10\screen.png
SHA-256：35d1e02773c7f8936b101c317c13e1c81f95723bc26eb4988bab542e0ae77329

- “路线点 · 先确认候选，再应用”标题单行完整，弹窗顶部和左右均有可见留白，未见字符切口或横向挤压。
- 浅蓝模式区的“手动/自动建议/混合”三项完整，混合选中圆点清楚；下方固定锚点与重新生成说明自然换行，句尾“生成。”完整可见。
- 起终点与最多 5 个途经点的说明完整可见；起点、途经 1 和途经 2 的名称及“仅经过 · 未核验”均可读，未见省略号、文字重叠或字形裁切。
- 途经 1 的“上移/下移/删除”横向三个操作完整可见、彼此有间距；底部固定“取消编辑”完整并与内容区分开。
- 当前自定义内容视口止于 y=1704；途经 2 文字在底部可见，但其后操作、终点、其他途经点/应用项和内滚动过程未展示。只能记录本帧局部列表边界，不能判它们永久不可达。

无障碍关闭证据：既有矩阵 closedByNormalUi=true；对应 ui-safe.json 的“取消编辑”节点为 android:id/button2，bounds=[84,1716][996,1860]，enabled/clickable=true。仅引用既有无障碍树与正常 UI 关闭记录；本次没有点击、读屏、触摸关闭或无障碍服务开关操作。

局部滚动可见边界：途经2：珠海渔女；仅经过 · 未核验，bounds=[96,1546][984,1704] 途经2 后续操作、终点、更多途经点/应用项，以及任何内滚动过程。 完整滚动可达性为 NOT VERIFIED；本记录不判任何视口外项永久不可达。

## revisions — REVIEWED

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\screen-windows-baseline-current012-001-revisions-small-light-fs10\screen.png
SHA-256：9683a228f45709ad4cb7f880133347a11201c1e6e4b6a1f12e77230640ffdb33

- “2026-11-09 G4合成起点至G4合成终点旅行”长标题换成两行，第二行“终点旅行”完整，标题与选择列表之间留白可见。
- 保存安排 3、2、1 三项及各自 2026-11-12 13:00、0 个景点信息完整；第一项显示“正在游览 · 本机已保存”，其余两项显示“联网读取”，均未见文字切口、重叠或省略号。
- 第一项单选圆点蓝色选中，第二、第三项未选轮廓清楚，圆点与文字有稳定间距。
- 底部“取消”和“查看并游览”上下分列，均完整位于弹窗内；列表下方有较大空白，当前三项没有触及下方操作区。

无障碍关闭证据：既有矩阵 closedByNormalUi=true；对应 ui-safe.json 的“取消”节点为 android:id/button2，bounds=[111,1312][969,1456]，enabled/clickable=true。仅引用既有无障碍树与正常 UI 关闭记录；本次没有点击、读屏、触摸关闭或无障碍服务开关操作。

局部滚动可见边界：当前安排列表三项完整可见；列表视口下部空白，本帧未展示滚动动作或更多安排。  完整滚动可达性为 NOT VERIFIED；本记录不判任何视口外项永久不可达。

## 来源 SHA 核对与既有机器引用

目视前后重新计算四张原图及矩阵 SHA-256 均一致。矩阵 result.json SHA-256：cdbdb90910e17f0906ef60abfd0b51bbaa922e3ab65b63f724db7690f4ac5893。

- 严格机器来源：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\windows-baseline-current012-001\actual-audit.json
  SHA-256：f53b26b4c470c1542ff608134a41950f22941766e4b22bd1bd58c4a2dbd8e4b8
  既有 48 窗口、4254 checks passed；本次只读引用，没有重跑。
- 像素来源：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\visual\windows-baseline-current012-001-pixel-contrast.json
  SHA-256：ba54f32344a77eb39c20eb6ccb5b0e1aef9c88224266122f369644032da0fe17
  既有 282 checks、0 failures、0 collection failures；本次只读引用，没有重跑。
- 每张对应 ui-safe.json 的 SHA-256、可见关闭节点边界与复核状态详见 result.json。

进度按两张一批保存：先 2/4（未看的 route-points、revisions 标为 NOT REVIEWED），后 4/4。本次仅写入专属复核目录 result.json/report.md。

## 结论边界

本分工的四张静态可见原图复核通过；route-points 是局部列表视口，途经 2 后续操作和更下方内容未展示，需要其他滚动证据。本次没有设备、浏览器、构建、下载、安装、产品修改、点击或读屏操作。无障碍服务开关状态为 NOT VERIFIED。

不证明全 T5、完整触摸路径、真实 IME、GPS、所有关闭方式、完整滚动可达性、完整 SDK/API 矩阵或全面无障碍体验。fullT5Passed=false 表示本复核没有给出该证明，fullT5Status=NOT ASSESSED。
