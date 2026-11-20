# standard-light-fs10 八张 G5 原图复核

状态：COMPLETE。已查看 8/8 张；每两张保存进度。仅逐张使用 `view_image(detail=original)` 查看现有原图，未访问设备、浏览器、构建，未修改产品或图片。

候选：candidate012，APK SHA-256 `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`。配置：STANDARD / light / fontScale 1.0 / uiMode 17 / display 6 / API32。配置及正常 UI 关闭记录取自既有矩阵；API32 来自任务上下文，本次未推断 SDK。

矩阵：[result.json](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/windows-baseline-current012-001/result.json)，SHA-256 `cdbdb90910e17f0906ef60abfd0b51bbaa922e3ab65b63f724db7690f4ac5893`。这 8 行的 APK SHA 均与指定候选相符。既有机器结果仅引用：48 项矩阵、4254 项审计、282 个像素样本通过，本次未重新执行。

## help — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-help-standard-light-fs10/screen.png)

SHA-256（开始）：`29dfa4c64fd7621d1b223d332e5ed20771d11d2fb755b87b5a1fc734e88a63dd`。SHA-256（结束）：`29dfa4c64fd7621d1b223d332e5ed20771d11d2fb755b87b5a1fc734e88a63dd`。

- 白色弹窗完整位于画面中央，标题「帮助与反馈」与正文保持清楚层级。
- 规划、行程、离线说明及末段问题反馈说明全部可见；正文按行换行，未见省略号、水平溢出或字形叠压。
- 正文底部与「知道了」之间有明确间距，关闭文字完整位于弹窗内。

关闭可见性：「知道了」完整可见；未实际点击。既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：弹窗内此帧未见被视口切断的正文或滚动条。背景「我的」页处于局部滚动视口：顶端「小」项及底部「修改服务地址」只部分可见，属于背景可见边界，未据此判永久不可达。

本帧可见问题：未发现。

## service — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-service-standard-light-fs10/screen.png)

SHA-256（开始）：`4b5e38de00e20b531f2c5f6cf31d07fd2beddca80fbf98210113f253aabdc1f0`。SHA-256（结束）：`4b5e38de00e20b531f2c5f6cf31d07fd2beddca80fbf98210113f253aabdc1f0`。

- 白色弹窗标题「连接服务」完整显示，服务根地址说明用两行呈现，行距清楚。
- 输入值「http://127.0.0.1:65092/」及下划线完整可见，未见横向截断或省略号。
- 「取消」「保存」纵向排列，各自文字完整，未与输入线或弹窗边缘重叠。

关闭可见性：「取消」完整可见且位于弹窗内；「保存」也完整可见。未实际点击，既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：本帧弹窗内容全部可见，没有局部项被切在弹窗视口边缘。背景标准选项在页顶被部分裁出、其余背景被遮罩覆盖，只记录当前背景视口。

本帧可见问题：未发现。

## date — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-date-standard-light-fs10/screen.png)

SHA-256（开始）：`39a548d002fd37de9844b574700542139d32891589f45d956262074ebf084cd8`。SHA-256（结束）：`39a548d002fd37de9844b574700542139d32891589f45d956262074ebf084cd8`。

- 「修改出行日期」标题完整显示，日期格式、示例 2026-11-11 及确认后更新说明以两行清楚呈现。
- 输入值「2026-11-09」及输入下划线完整位于弹窗内，未见省略号、截断或叠字。
- 「取消」「更新」纵向分开排列，文字完整且与输入区域、弹窗边缘有间隔。

关闭可见性：「取消」完整可见；「更新」完整可见。未实际点击，既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：弹窗内容在此帧全部可见，未見局部项被弹窗视口裁断。背景「出发地点」卡片下部被消息输入区域的可见边界遮住，只说明背景当前滚动视口，未判断其永久不可达。

本帧可见问题：未发现。

## time — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-time-standard-light-fs10/screen.png)

SHA-256（开始）：`b16a9a19f7fe66c255362f128a958b2580c98964f725d56ee0412b135a0971b7`。SHA-256（结束）：`b16a9a19f7fe66c255362f128a958b2580c98964f725d56ee0412b135a0971b7`。

- 「修改出发时间」标题完整显示，小时:分钟示例 08:00 和 24 小时制说明可读。
- 说明在「使用24小时」后换到下一行「制，确认后更新出发时间。」；这是连续两行排版，没有丢字、省略号或字形叠压。
- 输入值「08:00」、下划线以及纵向的「取消」「更新」都完整位于白色弹窗内。

关闭可见性：「取消」完整可见；「更新」完整可见。未实际点击，既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：此帧弹窗内容全部可见，没有弹窗内被裁出的局部项。背景地点卡片仅上部进入输入栏上方的视口，按背景滚动边界记录，不判永久不可达。

本帧可见问题：未发现。

## budget — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-budget-standard-light-fs10/screen.png)

SHA-256（开始）：`8dc0c37fb6419ed911c98b2b3b2212b84102c0616796922e293250abfb34f794`。SHA-256（结束）：`8dc0c37fb6419ed911c98b2b3b2212b84102c0616796922e293250abfb34f794`。

- 「修改预算金额」标题及输入值「1000」清楚可读，输入下划线完整留在弹窗宽度内。
- 「取消」「更新」纵向排列，输入区域与动作之间有空白间隔。
- 白色弹窗完整位于屏幕范围内，未见文字省略号、横向溢出或动作文字裁断。

关闭可见性：「取消」完整可见；「更新」完整可见。未实际点击，既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：此帧预算弹窗没有滚动内容或局部项目裁断。背景顶部上一卡片仅下部可见，底部「交通方式」卡片值被输入区边界截出；这是背景当前滚动视口，未判永久不可达。

本帧可见问题：未发现。

## modes — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-modes-standard-light-fs10/screen.png)

SHA-256（开始）：`b186c0de0debcda474467da293445416f5e78802454eda5c37065d23363045fc`。SHA-256（结束）：`b186c0de0debcda474467da293445416f5e78802454eda5c37065d23363045fc`。

- 标题「可接受的交通方式，可多选」完整呈现。
- 步行、骑行、公共交通、驾车、打车五个选项及说明全部可见；步行复选框为选中状态，其余四个空框完整可见。
- 长说明换行连续可读，步行和打车说明有词语跨行但没有丢字、省略号或叠字。
- 「取消」「更新」完整位于弹窗下部，与最后一项说明之间保持间隔。

关闭可见性：「取消」完整可见；「更新」完整可见。未实际点击，既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：五个选项在当前弹窗视口全部可见，未见被裁出的局部选项或滚动条。背景页卡片仅部分露出，不能据此推断背景项目不可达。

本帧可见问题：未发现。

## route-points — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-route-points-standard-light-fs10/screen.png)

SHA-256（开始）：`654ba3dec445f788b5c98fd442944291bdf906cb4e6c3df68dd525b448169c2f`。SHA-256（结束）：`654ba3dec445f788b5c98fd442944291bdf906cb4e6c3df68dd525b448169c2f`。

- 标题「路线点·先确认候选，再应用」完整显示，手动、自动建议、混合三个单选模式完整可见，混合为选中状态。
- 模式下的固定锚点／候选插入区间说明以及应用后重新生成说明均连续可读，没有省略号或横向溢出。
- 「起终点固定；最多 5 个途经点」说明完整显示，起点「G4合成起点」和途经1「G4用户锚点」及其「仅经过·未核验」文字全部可见。
- 首个途经行的「上移」「下移」「删除」均完整可见；固定底部的「取消编辑」完整显示。

关闭可见性：固定底部「取消编辑」完整可见；未实际点击。既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：路线列表为当前局部可见视口：首个途经行动作下方，下一行只有部分文字顶边进入视口，其他路线点／候选／应用操作未显示。此边界不判作永久不可达，未执行滚动，也未宣称后续内容已检查。

本帧可见问题：未发现。

## revisions — REVIEWED

原图：[screen.png](D:/AAA大三上/软件工程/问途立项/dev/docs/typography-polish-2026-11-10/device/screen-windows-baseline-current012-001-revisions-standard-light-fs10/screen.png)

SHA-256（开始）：`3bc12cf4c61093c16e9a2b8405b3b78442f3edc3a16f496e43253eeff8d4ab89`。SHA-256（结束）：`3bc12cf4c61093c16e9a2b8405b3b78442f3edc3a16f496e43253eeff8d4ab89`。

- 弹窗长标题「2026-11-09 G4合成起点至G4合成终点旅行」完整分两行显示，未见省略号或横向裁切。
- 保存安排3、2、1三项均完整可见；安排3为选中，显示「正在游览·本机已保存」，其余两项显示「联网读取」。
- 三项的「2026-11-12 13:00·0 个景点」信息全部可读，单选圆圈与文字没有叠压。
- 「取消」「查看并游览」纵向分离且完整可见，弹窗整体留在画面范围内。

关闭可见性：「取消」完整可见；「查看并游览」完整可见。未实际点击，既有矩阵记录 closedByNormalUi=true。

局部滚动／可见边界：三项安排在当前弹窗视口全部可见，未见被弹窗视口裁出的局部项或滚动条。背景页顶内容局部露出，不扩展为已检查的背景画面。

本帧可见问题：未发现。

## 结果与源文件核对

8/8 原图已目视。限定这 8 帧的可见布局，未发现可见文字丢失、省略号、叠压或关闭动作裁断。路线点列表的局部内容边界已单独记录，后续内容不作已查看声明。

完成时再次核对 8 张 PNG 的 SHA-256 与矩阵 SHA-256，全部与开始值一致。进度保存节点为 2、4、6、8 张。

## 范围边界

- 单帧原图仅证明该帧可见布局与文字；未执行点击、触摸或滚动。
- closedByNormalUi=true 仅引用既有矩阵，目视记录只说明关闭控件在画面中可见。
- 滚动区域或背景页在视口边界处的局部项不判作永久不可达；未显示内容不作已检查声明。
- 不证明全 T5、完整触摸链或 SDK 覆盖，也不扩展到其他 key 或 suggestion/POI/route-step/keyboard/state 链。
