# current012 LARGE 浅色系统字体 2.0 原图复核

8 / 8 张原始 PNG 已逐张通过 `tools.view_image(detail=original)` 目视检查，按 help/service、date/time、budget/modes、route-points/revisions 两张一批保存。本次可见范围内未发现标题或固定底部操作文字的裁剪、父容器截断、重叠或不可辨文字。长标题在 modes/route-points 两行、revisions 四行完整显示。可见标题/操作复核通过；wholeT5=false，完整弹窗内容及交互通过=false。

本次新增证据仅为 8 张原图目视检查、8 组来源核对和每原图 SHA-256。新增 strict 测试=0，pixel 采样测试=0，设备交互=0。既有 1396 strict / 70 pixel 是原有证据引用，不计作本次新测试。仅复核 `large-light-fs20` 的八个指定 surface；没有设备、浏览器、构建、产品或主文档操作。

| 原图 | 状态 | 标题与固定操作检查 | 当前滚动边界 |
| --- | --- | --- | --- |
| help | REVIEWED | 帮助与反馈单行完整显示，左右及顶端有留白；未见标题字形被父容器切断。 知道了完整显示，操作区与内容区分离；按钮文字和整体可见矩形未见裁剪。 | 正文实际 768.67dp 高，当前可见 460.33dp，内部 scrollY=0；底部被遮的文字和剩余帮助说明未滚动查看，保持 NOT REVIEWED。 |
| service | REVIEWED | 连接服务单行完整显示，未见标题父裁剪。 取消与保存竖向排列，文字和操作矩形完整显示；未见互相覆盖或被父容器裁剪。 | 单行地址输入框仅显示值的左侧，右端数字被输入视口截断；Views 记录 internalScrollX=0、ellipsis=0。这是未验证的单行输入内部横向滚动/光标行为，不据此声称完整地址可见。 |
| date | REVIEWED | 修改出行日期单行完整显示，左右有留白，未见字形或标题父裁剪。 取消与更新竖向排列，两个按钮文字及矩形完整显示，未见互相覆盖。 | 内容 ScrollView 当前 internalScrollY=0；本图说明和输入框均完整可见，未执行滚动或键盘操作。 |
| time | REVIEWED | 修改出发时间单行完整显示，未见标题父裁剪。 取消与更新竖向排列，文字和按钮矩形完整，未见父容器切断。 | 内容 ScrollView 当前 internalScrollY=0；本图说明与输入值全部可见，未执行滚动、光标或键盘操作。 |
| budget | REVIEWED | 修改预算金额单行完整显示，未见标题字形或父裁剪。 取消与更新竖向排列且完整显示，文字周围有留白，未见互相覆盖或被父容器切断。 | 当前未见内容溢出；按钮框架为 ScrollView 且 internalScrollY=0，两个按钮均完整可见。未执行输入、键盘、滚动或按钮动作。 |
| modes | REVIEWED | 可接受的交通方式，可多选长标题完整换为两行，未见省略号、横向内部滚动或父裁剪。 取消与更新按钮在独立底部操作区完整显示，未见文字或按钮矩形父裁剪。 | 框架 RecycleListView 当前 internalScrollY=0；第三项高度127dp仅可见88dp，其尾部说明被列表视口裁去，属于当前内部滚动边界。没有滚动或勾选，完整第三项及其后内容保持 NOT REVIEWED。 |
| route-points | REVIEWED | 路线点 · 先确认候选，再应用长标题完整换为两行，未见横向内部滚动、省略或父裁剪。 取消编辑在固定底部操作区完整显示，按钮文字与可见矩形未见父裁剪。内容区内的候选/应用等后续控件未出现在本图，未作可见通过结论。 | 内容 ScrollView internalScrollY=0；首段说明343.67dp中可见250.33dp，底部一行在内容视口处被截。Views 中其后的多个正文、输入框和内容按钮可见尺寸为0，它们全部 NOT REVIEWED。 |
| revisions | REVIEWED | 2026-11-09 G4合成起点至G4合成终点旅行长标题完整换为四行，最后的行字完整可见，未见标题横向内部滚动、省略或父裁剪。 取消与查看并游览在固定底部操作区完整显示；五字查看并游览按钮文字完整，未见被父容器切断。 | 框架 RecycleListView internalScrollY=0；第二修订162dp中仅可见22.67dp，文字在列表下边界显示半行。第二项余下内容与后续修订未滚动查看，保持 NOT REVIEWED。 |

### help

当前可见正文在白底上为深蓝灰，按钮为蓝色；可见字形清晰。正文到下边界时出现半行，属于 NestedScrollView 当前视口边界。

限制：帮助正文下部及当前半行的后续内容未显示；没有验证滚动手势、触摸或关闭。

### service

说明为较浅蓝灰，标题/输入值为深蓝灰，按钮为蓝色，均在白底上清晰可辨。说明全文通过五行换行显示。

限制：地址右侧未完全显示，未执行横向滚动、编辑、键盘、保存或取消；完整值与操作行为保持 NOT REVIEWED。

### date

按年-月-日输入说明完整换为三行；2026-11-09 输入值全部可见。白底上标题、正文、输入值为深蓝灰，按钮为蓝色，可辨。

限制：日期输入、确认更新、取消、关闭与更新后状态均未执行；其行为保持 NOT REVIEWED。

### time

按小时:分钟输入说明完整换为四行，08:00 值完整可见。标题/正文/值为深蓝灰、按钮为蓝色，白底上字形清晰。

限制：未编辑或更新时间、未取消/关闭、未验证操作后状态、读屏或触摸。

### budget

1000 输入值完整可见；标题及输入值为深蓝灰、按钮为蓝色，白底上清晰可辨。

限制：未编辑金额、未执行更新/取消/关闭，未验证读屏、触摸及操作后状态。

### modes

当前列表黑色正文在白底上清晰；复选框的选中与未选中外观可见，标题为深蓝灰、按钮为蓝色。前两项多行说明可见。

限制：第三项下部未完全显示，未查看滚动后的内容；未验证勾选、触摸、读屏、更新/取消/关闭或状态连续性。

### route-points

手动、自动建议、混合三个选项可见；浅蓝内容面板上的深蓝灰文字清晰，混合的选中外观可见。当前说明段落可读。

限制：说明下部、候选与应用/搜索/排序等滚动后控件未显示；未滚动、未更改选项、未点击取消编辑、未验证触摸/读屏或状态。

### revisions

标题为深蓝灰，列表为黑色，操作为蓝色，白底上清晰。第一修订的多行文字和选中外观可见。

限制：第二修订下部和后续修订未完整显示；未滚动、未切换修订、未点击查看并游览/取消、未验证触摸/读屏及关闭后状态。


## 来源核对

候选 SHA-256：`3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。每组现有 Views 和 run 关联该候选，matrix 对应 surface/key 的唯一行也关联该 SHA；两棵 Views 均为 API32、LARGE、fontScale=2、uiMode=17、display=6、density=3。截图 capture result 路径与实际原图路径一致，capture/run/matrix/Views display 均为6。上述为现有记录核对，本次没有重新查询系统设置或安装状态。

每组 ui-safe 的标题与固定按钮 ID/像素 bounds 与对应 dialog Views path/global-visible 几何一致；相关 Views 可见尺寸与物理尺寸一致、ellipsis=0、internalScrollX/Y=0。源 matrix 记录无 mismatch/ellipsis/smallTargets；对应 actual-audit 唯一行记录无失败、同 display/package、无 horizontalTitles/clippedActions。原有 closedByNormalUi=true 仅为采集时的既有记录，本次 actualClose=false。

pixel 来源为 `visual/windows-stress-current012-001-pixel-contrast.json`。本组35条既有 fully visible normal enabled text 记录均按 page/key/id/path/role 匹配 dialog Views，既有 ratio 均达到其 minimum=4.5。它不覆盖 partial scroll 内容，也不代表本次新采样；图标、复选框/单选框、hint、选中态或触摸可用性没有因此升级为通过。

现有 pixel 文件没有单张截图 SHA，仅以 run/page/key/id/path 关联。新计算 SHA 记录本次所看原文件身份，无法反向证明旧 pixel 采样已以该 SHA 绑定原图。本次保留此来源强度限制。

每原图与 capture result、ui-safe、Views/run、matrix、actual-audit、pixel 的来源路径和 SHA 均保存在 result.json。8个原标题/按钮 bounds 对照组完整保存。原图 SHA 如下：

| 原图 | SHA-256 |
| --- | --- |
| help | `e6b6630e2d270ce5455fb60c15c2571a8aa33d3264f5342bf9bab777b2107992` |
| service | `6bc59541383c58f461fbe2edfc64daec6dce7b92055d443db5c2c51422726447` |
| date | `377cf21adb546cf881d6c7804546a690a9cb25b0fddc15316637b30e35be5b0f` |
| time | `5678ccd51af9d68b505246f3ac3a508e62154eb6482afc12bb38ea3a51d9bd40` |
| budget | `9b2892a19d9e06d72bdefd0275447ebc9fd209b13503d900c43a98ba0189519e` |
| modes | `106df396d5daa0ec80167cca9b074e2762da8cbe45a35c80e370f26164841540` |
| route-points | `4abf34b045172dae1cc379b9c47c8a8afd2b4be02425216012d6869d97f08b43` |
| revisions | `7dc18931bfda5e4641ae1380a7d3bb14cff6bb4e32675a31ff306557dd2ebd2e` |

未执行实际点击、关闭、编辑、保存/更新、读屏、触摸、键盘或滚动。帮助正文下部、地址右侧、交通第三项尾部、路线点说明和内容控件、第二及后续修订，以及所有实际操作行为均保持 NOT REVIEWED。本次 8 张原图范围已结束。

