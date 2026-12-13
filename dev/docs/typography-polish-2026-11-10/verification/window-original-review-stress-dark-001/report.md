# large-dark-fs20 原图目视记录

指定 large-dark-fs20 八张原图已逐张 view_image(detail=original) 目视；完整可见的标题、按钮及正文未见省略号、叠字、按钮或父面板裁断。帮助、模式、路线点与修订包含未完整显示的滚动内容；服务的单行 URL 输入字段仅显示值的前段。所有未显示部分保持 NOT REVIEWED，无实际滚动/点击/关闭/读屏/触摸。wholeT5=false。

配置来源：current012；APK SHA256 3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d；API32 / display6 / LARGE / system fontScale 2.0 / uiMode33 深色，按既有 matrix 和每张 Views 记录核对。未访问设备或浏览器，未运行构建，也未修改产品或原图。

本轮新机器测试数：0。既有 1396 strict、70 pixel 检查只作来源引用；矩阵 closedByNormalUi=true 仅为既有结果。wholeT5=false。

| Surface | 目视状态 | 原图 SHA256 |
|---|---|---|
| help | REVIEWED | 2f221cee4f493ac7f5864df527646ef24860201db82cee9014f1990074749926 |
| service | REVIEWED | a0f28635b02e86925cd4292427595c3aafc066f173debd868979c38956e06c1b |
| date | REVIEWED | 497035f8cb19c79fca8d624259d20b05a1bc21c838f3570a7077f5b11d30d0f2 |
| time | REVIEWED | afb28f1d2055d7e095a5a2a25c13da0ddee7e0c45a4ceebabcc68919dbb15cd4 |
| budget | REVIEWED | 8f4d410658c79f641efbbaf7901c07c24332e365b3b39b1d1d6280e907d3daf7 |
| modes | REVIEWED | 4e928b1a9049ed4a0466d9bc66565093f923933aad3fc4590b0fa933189d27cb |
| route-points | REVIEWED | 3ab898a40b1fb1832534cb66e0e0093b39beb8fb91a58b817953c3a558bffd87 |
| revisions | REVIEWED | 665b6776eca0ca292a9e92de7d9eb2fa0f92975829c6887cd436df8c0f2aa31e |

## help — REVIEWED

原图：[help screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-help-large-dark-fs20/screen.png>)，1080×1920。

标题：帮助与反馈

深灰面板上的浅色标题、正文和青色动作文字清楚可辨。 标题完整为一行；已完整显示的正文自然换行，无省略号、横向溢出、叠字。按钮固定在内容视口下方，知道了完整可见，未见按钮或其父面板裁断。

框架/字段视口：框架 NestedScrollView 内容视口到 y=1667；正文继续行在视口下缘只显示上部，这与内容视口边界一致。没有实际滚动。

动作文字（仅可见状态）：知道了。

限制：只判断当前可见正文和按钮；视口下缘的继续行及后续帮助正文 NOT REVIEWED，未判断永久不可达。

- NOT REVIEWED：离线段当前视口下缘之后的内容
- NOT REVIEWED：遇到问题时的后续段落
- NOT REVIEWED：滚动、点击知道了、关闭、触摸与读屏

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## service — REVIEWED

原图：[service screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-service-large-dark-fs20/screen.png>)，1080×1920。

标题：连接服务

深灰面板、浅色标题和输入字、较深浅灰说明文字、青色取消/保存均可辨识。 标题单行完整；长说明完整换为五行。取消、保存上下排列，文字完整，按钮及父面板没有可见裁断。输入框单行值在右侧字段边缘出现视口裁切；没有省略号。

框架/字段视口：Views 记录 et_input 为单行布局、layoutWidthPx=1048576、contentWidthPx=810、maxLineWidthPx≈974.12，internalScrollX=0；当前 URL 尾段超出字段视口，未执行字段内横向滚动。buttonPanel 是 ScrollView，但当前两按钮均完整可见。

动作文字（仅可见状态）：取消、保存。

限制：当前字段值仅审查可见前段；右侧未显示尾段 NOT REVIEWED。单帧不足以认定字段尾段永久不可达或输入功能缺陷。

- NOT REVIEWED：URL 字段右侧未显示的尾段
- NOT REVIEWED：输入框横向滚动或光标移动
- NOT REVIEWED：保存、取消、关闭、触摸与读屏

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## date — REVIEWED

原图：[date screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-date-large-dark-fs20/screen.png>)，1080×1920。

标题：修改出行日期

深灰面板上的浅色标题、正文和输入日期、青色取消/更新都可辨识。 六字标题单行完整；说明换为三行，日期 2026-11-09 全值完整可见。取消和更新上下排列，无省略号、叠字、横向溢出、按钮或父面板裁断。

框架/字段视口：既有 Views 显示 custom 内容 ScrollView 与 buttonPanel ScrollView，均记录 internalScrollY=0；当前说明、字段全值及两按钮均完整可见，未实际滚动。

动作文字（仅可见状态）：取消、更新。

限制：仅当前日期弹窗帧；没有改动日期或点击更新/取消，也没有读屏、触摸或关闭。

- NOT REVIEWED：日期编辑与键盘
- NOT REVIEWED：取消、更新、关闭、触摸、读屏与滚动后的状态

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## time — REVIEWED

原图：[time screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-time-large-dark-fs20/screen.png>)，1080×1920。

标题：修改出发时间

深灰面板上浅色标题、正文、08:00 和青色取消/更新可辨识。 标题单行完整；说明完整换为四行，时间输入值全值可见。取消和更新上下排列，无省略号、叠字、横向溢出、按钮或父面板裁断。

框架/字段视口：既有 Views 显示 custom 内容 ScrollView 与 buttonPanel ScrollView，均记录 internalScrollY=0；当前说明、字段全值及两按钮均完整可见，未实际滚动。

动作文字（仅可见状态）：取消、更新。

限制：仅当前时间弹窗帧；没有改动时间或点击更新/取消，也没有读屏、触摸或关闭。

- NOT REVIEWED：时间编辑与键盘
- NOT REVIEWED：取消、更新、关闭、触摸、读屏与滚动后的状态

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## budget — REVIEWED

原图：[budget screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-budget-large-dark-fs20/screen.png>)，1080×1920。

标题：修改预算金额

深灰面板上浅色标题和预算值、青色取消/更新可辨识。 六字标题单行完整；1000 全值和下划线完整可见；取消、更新上下排列且文字完整。没有省略号、叠字、横向溢出、按钮或父面板裁断。

框架/字段视口：既有 Views 显示 buttonPanel 是 ScrollView，internalScrollY=0；当前两按钮完整显示。预算字段当前全值可见，未进行编辑或滚动。

动作文字（仅可见状态）：取消、更新。

限制：仅当前预算弹窗帧；未改动预算或点击更新/取消，没有触摸、关闭或读屏。

- NOT REVIEWED：预算编辑、键盘与校验提示
- NOT REVIEWED：取消、更新、关闭、触摸、读屏与滚动后的状态

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## modes — REVIEWED

原图：[modes screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-modes-large-dark-fs20/screen.png>)，1080×1920。

标题：可接受的交通方式，可多选

深灰面板上浅色两行长标题和选项说明、青色选中框和动作文字可辨识。 长标题完整换为两行；步行和骑行完整换行。公共交通当前只显示说明前段，末尾行未显示在列表视口内。取消、更新固定在下方并完整可见；已完整显示的标题、选项和按钮无省略号、叠字、横向溢出或父面板裁断。

框架/字段视口：当前列表视口在 y=1486 前结束，公共交通条目是部分可见条目；既有 ui-safe 虽记录整条语义文字，截图没有显示末尾“行”，不能用树文本补足目视。buttonPanel 是 ScrollView 且当前两按钮完整显示；没有实际滚动列表。

动作文字（仅可见状态）：取消、更新。

限制：仅当前交通方式弹窗视口；公共交通尾段和列表未展示内容 NOT REVIEWED。没有实际滚动或认定永久不可达。

- NOT REVIEWED：公共交通说明未显示的末尾行
- NOT REVIEWED：当前列表视口之后的其他选项或内容
- NOT REVIEWED：选项切换、列表滚动、取消、更新、关闭、触摸与读屏

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## route-points — REVIEWED

原图：[route-points screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-route-points-large-dark-fs20/screen.png>)，1080×1920。

标题：路线点 · 先确认候选，再应用

深灰外面板、蓝灰模式说明区域；浅色两行标题、模式名称和说明、青色混合单选标记与取消编辑可辨识。 长标题完整换为两行；模式名称和第一段说明完整换行。第二段第一行在内容视口下缘被边界截到下部，后续内容未显示。取消编辑位于下方固定动作面板内，文字完整，没有按钮或父面板裁断；已完整可见区域没有省略号、叠字或横向溢出。

框架/字段视口：当前内容视口下缘 y=1667；应用时说明的首行只显示上部，视口以下是未检查内容。未滚动，路线起终点和途经字段及编辑动作当前均未显示。

动作文字（仅可见状态）：取消编辑。

限制：只覆盖当前标题、模式选择和完整第一段说明及取消编辑；当前视口之后路线字段与动作 NOT REVIEWED。不能据此断言永久不可达，未执行任何编辑、应用或关闭。

- NOT REVIEWED：应用时说明下缘部分行及后续
- NOT REVIEWED：起终点、途经字段与未核验/移动/删除等路线内容
- NOT REVIEWED：未展示的应用动作与其他后续内容
- NOT REVIEWED：内容滚动、模式切换、取消编辑、关闭、触摸与读屏

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## revisions — REVIEWED

原图：[revisions screen.png](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-stress-current012-001-revisions-large-dark-fs20/screen.png>)，1080×1920。

标题：2026-11-09 G4合成起点至G4合成终点旅行

深灰面板上的浅色长标题、安排说明和时间信息、青色单选标记与动作文字可辨识。 长标题完整换为四行，末行是行字；保存安排 3 的说明与日期/时间/景点数完整显示。保存安排 2 第一行在列表视口下缘只显示上部。取消和查看并游览上下排列，文字完整；完整可见区域没有省略号、叠字、横向溢出或按钮/父面板裁断。

框架/字段视口：当前修订列表视口在 y=1486 结束，安排 2 部分行被内容边界裁切；后续安排及详细内容没有显示。buttonPanel 是 ScrollView，两动作当前均完整可见。没有实际滚动列表。

动作文字（仅可见状态）：取消、查看并游览。

限制：仅当前修订列表视口；安排 2 部分行及后续条目 NOT REVIEWED，未判断永久不可达。未切换修订或执行查看并游览/取消。

- NOT REVIEWED：保存安排 2 下缘部分行及条目详情
- NOT REVIEWED：保存安排 1 或其他未展示的修订条目
- NOT REVIEWED：列表滚动、切换修订、查看并游览、取消、关闭、触摸与读屏

来源核对：ui-safe / capture / Views / Views run / identity / matrix / actual-audit / pixel 均见 result.json。API32/LARGE/fontScale2/uiMode33/display6 与 candidate012 APK SHA 均按文件核对；交互和测试结果只引用既有记录。

## 证据引用

- [result.json](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/windows-stress-current012-001/result.json>) SHA256 4d43934a2a6eb2fb2bcd74c76d9fa44770d2ba6f5392e2ef6b1836def54e5567
- [actual-audit.json](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/windows-stress-current012-001/actual-audit.json>) SHA256 68db9d1e59cd3de6b189b7bcbb6050432750c539bda5c29889f0cf6cbbe53785
- [windows-stress-current012-001-pixel-contrast.json](<D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/visual/windows-stress-current012-001-pixel-contrast.json>) SHA256 23e9fd1e7502e7d3822340d1449898be35d4c30fc4967a2be7dc961a5bcfc115

来源复核：52 个唯一证据文件 SHA256 全部一致；原图 1080×1920、8 个标题与动作 ui-safe 对应、Views API32/LARGE/fontScale2/uiMode33/display6、matrix/run APK SHA 与 strict/pixel 选择器均按文件核对。

## 检查边界

- 本轮只新增原图目视记录；无点击、关闭、触摸、读屏、字段编辑或实际滚动。
- 既有 closedByNormalUi=true 为引用，不代表本轮执行关闭。
- 框架内部 ScrollView 与字段视口外内容未展示即 NOT REVIEWED；不判永久不可达。
- 1396 strict 和 70 pixel 检查只作来源引用，计入本轮的新机器测试数为 0。
- wholeT5=false；其他 key/SDK/suggestion/POI/route-step/keyboard/state 链不在本轮范围。