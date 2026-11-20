# 当前 G5 七站 POI 原图可见性审计

本次完成指定 7 张 1080×1920 原图的静态目视审计，逐张使用 `view_image` 的 `original` 模式，并在 2、4、6 张后保存进度。当前可见字形未见相互叠压，7 张均有完整可见且独立于滚动内容的“关闭”入口。截图与可点击属性只能证明当前入口可见，退出点击效果没有在本审计中执行。

12 个名字由 7 份 UI-safe 合并确认（合成沿途seven-1 至 seven-12）。原图中 11 个名字完整可读，seven-8 标题顶部被滚动视口裁切；seven-10 的单位“米”在两张相邻截图中分别只出现局部，不能记作在任一张原图中完整可见。10 个 POI 行的名字、类别与 50 米文字完整可读。部分卡片轮廓在视口边界裁切，不能将裁切和未采样内容直接判断为不可达。

首屏完整保留“覆盖不完整，不代表沿线全部商家”“覆盖原因：采样数量受限”“未定位，按路线起点顺序显示”。详情保留“高德 · 地点资料待核实”和覆盖/采样说明，但原图未定位句只显示到“按路线起点”，其后的“顺序显示”未在当前视口中目视。UI-safe 的全文仍在，不能把全文节点等同于原图完整显示。

当前候选为 012，SHA-256 `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`，API 32 / LARGE / fontScale 2 / dark（uiMode 33）。三组实际 Views 与 state/run 中的候选、已安装 SHA 相互吻合。审计时间：2026-11-12 16:46:15 UTC。

## 逐原图记录

### seven012-fresh-poi-current-002

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-fresh-poi-current-002\screen.png  
SHA-256：`976a70467365fcb38b3fd54731180b18554fac0d7384c0f657fd0e832d5c4f12`  
尺寸：1080×1920；185266 bytes；采集记录时间：2026-11-12T15:00:11.891Z。

可见文字：“沿途地点 · 查看与选择”、“已取得 12 个沿途地点 · 覆盖不完整，不代表沿线全部商家”、“覆盖原因：采样数量受限”、“未定位，按路线起点顺序显示”、“✦ 景点”、“♣ 公园”、“关闭”。

标题在两行内完整显示；正文跨多行完整显示。 两项已勾选的类别可见；首屏未出现POI名字。 未观察到可见正文之间相互覆盖或字形叠压；对话框遮住背景为模态层现象。

视口/裁切：公园类别行接近滚动区域下边界；后续内容未展示。

退出入口：关闭完整可见，位于底部独立按钮区，与滚动内容分离。图像本身不证明点击效果。

### seven012-poi-scroll-001

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-poi-scroll-001\screen.png  
SHA-256：`2658d491203efe76cad50d8e2c140813b3bc50e1502a5ce21928f046b3377b85`  
尺寸：1080×1920；154508 bytes；采集记录时间：2026-11-12T15:04:16.983Z。

可见文字：“沿途地点 · 查看与选择”、“▣ 购物”、“● 餐饮”、“显示全部已取得地点”、“本次查询额度已用完”、“合成沿途seven-1”、“景点 · 距道路 50 米”、“关闭”。

购物、餐饮勾选框及文字清晰可见。 显示全部已取得地点为蓝色按钮；额度已用完为灰色禁用样式。 seven-1名字及类别/距离文字可读；未观察到相邻按钮文字互相覆盖。

视口/裁切：seven-1蓝色行在y=1667滚动视口下边界截断，底角未完整展示；可见米字接近边界。

退出入口：关闭完整可见于底部独立按钮区；与seven-1内容没有文字重叠。图像不证明点击效果。

### seven012-poi-scroll-002

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-poi-scroll-002\screen.png  
SHA-256：`9e3ee8045c81665ca741b3b4bdbd72735bc6252a5d10310ee7aa987c8acc62d1`  
尺寸：1080×1920；184081 bytes；采集记录时间：2026-11-12T15:04:22.278Z。

可见文字：“沿途地点 · 查看与选择”、“合成沿途seven-2”、“公园 · 距道路 50 米”、“合成沿途seven-3”、“购物 · 距道路 50 米”、“合成沿途seven-4”、“餐饮 · 距道路 50 米”、“关闭”。

three rows（seven-2/3/4）的名字、类别及50米均完整可读，米换至下一行。 卡片相接但没有可见字形相互覆盖；标题与首行之间没有文字叠压。

视口/裁切：首行上沿及seven-4下沿处于滚动视口边界；边界截掉卡片部分轮廓，当前可见文字仍可读。

退出入口：关闭完整可见于底部独立按钮区，与列表字形无叠压；截图不证明点击效果。

### seven012-poi-scroll-003

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-poi-scroll-003\screen.png  
SHA-256：`6f3bf70f9a0b5fc515e41b2c669ff7bfda30684ad2e893df6b294fb66709de8a`  
尺寸：1080×1920；179188 bytes；采集记录时间：2026-11-12T15:07:06.785Z。

可见文字：“沿途地点 · 查看与选择”、“合成沿途seven-5”、“景点 · 距道路 50 米”、“合成沿途seven-6”、“公园 · 距道路 50 米”、“合成沿途seven-7”、“购物 · 距道路 50 米”、“关闭”。

seven-5/6/7名字、类别及50米均可读，米换至下一行。 相邻卡片紧接，文字保持各自区域；未观察到字形叠压。

视口/裁切：seven-5卡片上沿被视口裁切；seven-7卡片下沿接近y=1667边界，部分卡片轮廓未展示。

退出入口：关闭完整可见于底部独立按钮区；截图不证明点击效果。

### seven012-poi-scroll-004

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-poi-scroll-004\screen.png  
SHA-256：`bdf085883bca478b637397542dbb08ee9ea64231933470a75feeb5f40ec822fb`  
尺寸：1080×1920；178947 bytes；采集记录时间：2026-11-12T15:07:12.057Z。

可见文字：“沿途地点 · 查看与选择”、“餐饮 · 距道路 50 米（seven-8行）”、“合成沿途seven-9”、“景点 · 距道路 50 米”、“合成沿途seven-10”、“公园 · 距道路 50（米仅上部）”、“关闭”。

seven-8名字可辨认但中文字顶部被y=436视口裁切，不能记作完整可见。 seven-9名字、类别、50米完整可读。 seven-10名字换为两行且完整可读，类别/50可读；米仅出现上部。 未观察到相邻卡片文字相互覆盖。

视口/裁切：seven-8名字顶边被裁切。 seven-10行在y=1667下边界裁切米字及卡片剩余部分。

退出入口：关闭完整可见于独立底部按钮区，与列表文字没有叠压；截图不证明点击效果。

### seven012-poi-scroll-005

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-poi-scroll-005\screen.png  
SHA-256：`882ed32531e9685c6d6cd374540b10c9b6cfa16ee3603db8b5b8ae6bebc77dcd`  
尺寸：1080×1920；149367 bytes；采集记录时间：2026-11-12T15:07:17.286Z。

可见文字：“沿途地点 · 查看与选择”、“米（上方残留行，顶部裁切）”、“合成沿途seven-11”、“购物 · 距道路 50 米”、“合成沿途seven-12”、“餐饮 · 距道路 50 米”、“关闭”。

上方残留行只见米字主体与卡片尾部；名字/类别/50未目视，UI-safe将该行标为seven-10。 seven-11、12名字均换为两行，类别与50米完整可读。 seven-12卡片底部圆角完整可见，留有空白再到关闭按钮；未观察到可见字形叠压。

视口/裁切：上方残留seven-10行的米字顶部被y=436视口裁切。

退出入口：关闭完整可见于底部独立按钮区；截图不证明点击效果。

### seven012-flow004-detail-002

原图：D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\device\seven012-flow004-detail-002\screen.png  
SHA-256：`1bab9ffa71c88eb8749f0b623196db0066ff105295d4a47d1bd00a86d5a9d630`  
尺寸：1080×1920；209944 bytes；采集记录时间：2026-11-12T15:23:57.957Z。

可见文字：“合成沿途seven-12”、“餐饮 · 距道路 50 米”、“高德 · 地点资料待核实”、“已取得 12 个沿途地点 · 覆盖不完整，不代表沿线全部商家”、“覆盖原因：采样数量受限”、“未定位，按路线起点（后续未显示）”、“关闭”。

详情标题换两行，名字完整可读。 类别、50米和高德·地点资料待核实均可读；实字换至独立下一行。 覆盖不完整、不代表沿线全部商家以及采样数量受限完整可读。 未定位说明只看到按路线起点，其后的顺序显示未在当前原图中显示。 未观察到可见正文与关闭字形相互覆盖。

视口/裁切：详情覆盖说明在y=1667滚动区域边界截断；顺序显示未目视。不能把UI-safe中完整文本当作原图完整显示。

退出入口：关闭完整可见于底部独立按钮区，字形没有被正文覆盖；截图不证明点击效果。

## 只读源核对

三组 `views.json` 均为实际平台 global visible rectangle 与物理 View bounds 的交集记录。源路径及 SHA：

| 原数据目录 | views.json SHA-256 |
| --- | --- |
| views-seven012-fresh-poi-current-002 | `9062e0a4b873e951040c251ab820f224ddfc14c2acd2e770c2b350f45d0859d8` |
| views-seven012-poi-scroll-002 | `ee168ccb64eb70b55e56b354465c646d084b00a3333a9e27a67ccd075b6e2338` |
| views-seven012-flow004-detail-002 | `b6037efd03a43f199dbc964c04bb71c32935ae1527228fdb3bec73290b0effb8` |

- 首屏覆盖正文heightDp=visibleHeightDp=316.33334；公园类别height48dp、visibleHeight38dp，图形/行边界只部分可见。
- scroll-002实际滚动量2544px；seven-2/3/4对应可见高137.66667/139/133.66667dp，原高均139dp。
- 详情覆盖正文原高316.33334dp、可见高268.66666dp；这支持末句未全部出现在当前视口。
- 详情有两个MaterialButton源记录screenTop1810/1967、chars5/7、visibleHeightDp0；原图未见，按钮标签与触摸可达性本次均未核验，不能判不可达。
- 三个canvas.json为[]，本次无canvas文本几何来源；字形观察直接以原图为依据。

7 份 UI-safe 的“关闭”均记录 bounds `[111,1679][969,1860]`、clickable=true、enabled=true。三组实际 Views 中 button2 的原尺寸与可见尺寸均为 286×60.333332 dp。这支持关闭入口完整露出，不能替代点击/退出验证。

当前实际 SDK 源为 `device/state012-seven-sdk-detail-001/state.json` 与 `run.json`：state SHA-256 `605c74d4704621e7560f58ecef90a812b1771ca1b296a1df8cb35fbdd954d1eb`，run SHA-256 `e19e79e15cefc452b3e601afb3fa3377dd1f34adbc28bf1001a69dc189a3f47e`。读取得到 1 个非空地图中的 7 个 stationMarkers、7 个 sceneBaseHandles、12 个 poiMarkers、6 个 polylineIds；selectedPoiHash 为 `cdf4ad1fe3af2b2a9fdc662ca57e2a7667ff268f17406fd57411947a324d89e4`，不是空值/已知 null 哈希。source 标记 available=true、failed=false、mainThread=true，run 标记 sameLiveJdwpSession=true。这里仅读取该源，不进行任何连接，也不比较跨 liveSession 对象 ID。

源 scope 保留为：“Shown nonempty SDK maps and initialized actual Fragment state fields; bounded whitelist hashes. No hidden-map, icon-application, renderer, SDK polyline geometry or network budget proof.”。该计数不证明地图渲染、图标应用、Polyline 真实几何、网络额度或物理定位。

## 未闭合范围

- 仅7张指定原图的静态目视审计，未执行设备、浏览器、构建或新的供应商I/O。
- 部分滚动项及详情末句/两个按钮仍未目视或未完整目视；不得直接判不可达。
- 不证明12项全部触摸、关闭真实点击效果、全部交互状态、全部UI矩阵或物理GPS。
- 未定位提示保留；路线起点顺序不是当前位置距离/物理定位证明。
- 其余字体、浅深主题与全A5仍未闭合；本审计不改变相应状态。
- 原G3真接口七站16点为任务给定的历史边界；当前供应商I/O受控。这里未重跑或把该历史事实用于当前候选全量结论。
- SDK源scope明确不证明hidden-map、icon application、renderer、Polyline geometry或network budget；本审计保留该限制。
- 不同liveSession中的objectId不作比较，本审计也不把根对象ID相同当成连续运行证据。

此处的完成仅指这 7 张指定原图和指定源数据的审计完成，保留采样缺口，不提升 G5/全 A5 为全量通过。产品、主文档、设备与浏览器均未修改。输出只写入本审计目录的 progress.json、result.json、report.md。
