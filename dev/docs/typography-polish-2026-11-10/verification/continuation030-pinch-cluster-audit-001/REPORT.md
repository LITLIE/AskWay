# continuation030 pinch / cluster glyph 独立审计

审计通过。2026-11-13T19:36:41.300Z 的只读 `verify.mjs` 返回 exit 0，完成 9546 项证据断言。结果只确认一次已执行的正常平台 pinch，以及随后一条独立 JDI 连接内的实际聚合 SDK 图标 L/S/L 恢复；完整 A1/A4/A5/A7、Integrated 和 Goal 均保持 false。

全部新文件位于本审计目录。此次工作未调用设备、ADB、JDI、HTTP、数据库、服务、浏览器、构建、安装或产品测试，未修改产品源码、原始证据、旧 005/027 或已封存的 026 审计。冻结源、逐文件 SHA256 与字节数见 `source-manifest.json`；机器结果见 `result.json`。

## 真实 pinch 证据

实际执行来源为 `.agent_tmp/askway-g5/device/map-pinch-current012-028-preparation/sessions/pinch-seven030-001/{run.json,producer.json,probe.log}` 与四份 `samples/pinch-seven030-001-{before,events,after,pinch}.json`。APK012 的离线 APK 原件、记录及 SHA256 均对应 `3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d`，文件大小 47,946,022 bytes。

`run.available=true/completed=true/failed=false/exitCode=0`；pinch、after、quit 三个命令及三个成功 ACK 与完整生产日志一致。实际 14 个事件为 DOWN / POINTER_DOWN(261) / 10 MOVE / POINTER_UP(262) / UP，指针数为 1 / 12 个双指事件 / 1。每个事件均 dispatchAttempted、consumed、recycled，且真实坐标按完整 984×660 host 的有界 pinch 轨迹收拢，指针严格处于 fresh global-visible host 内。真实 `SystemClock.uptimeMillis` 和 host elapsed 均为 1181 ms；事件时钟单调、downTime 不变、正常 UP 释放，CANCEL、watchdog、unknown 均 false。

同一 pinch JDI 连接内，公开 zoom 从 14.008436 降至 13.092145。完整 `immutable` 前后逐字段一致：执行 snapshot 同一对象、当前 V7 owner/context/revision、路由和站点、host/AMap/MapView/Scene、七站 marker、六条 SDK polyline、controller/state/identity/context、真实 budget 和音频/执行/规划状态投影均保留。`retainedCoreMap` 除正常 zoom 与 POI 重聚合 marker 列表之外一致，camera target/tilt/bearing 保留。12 个单点 group 转为 3 个实际 `CLUSTER`，每个 count=4/getter=true。

客户端控制器请求代数来自 JDI `LongValue`，本次实际值为 **12**，守卫为 `Long >=1`。供应商 fixture-selection 代数 **3** 是另一种计数，绑定于精确的最新负面 fixture 选择；没有把它当作客户端 counter。原 027 锁与失败文件仍保留，027 的 gestureState=not-started/failed=true 没有被改写成当前成功；028 的主机准备状态与后续 030 的真实执行记录分开解释。

## 当前 030 的成员与聚合图标

只使用冻结的 `device/continuation030-pinch-cluster-http-001/public-poi-results.json` 最后一行：`httpSequence=134`、context=`e5ebb1af-932c-4d88-9f05-63907e11be74`、fixture=`fixture-seven-negative`、generation=3、PARTIAL。该 context/revision 与 pinch 的实际当前 context/revision 相同。12 个公开 `item.id` 直接按 UTF-8 SHA256 计算，与三个实际 group 的成员哈希逐项吻合；各 ID 恰好出现一次，没有跨前 026 的 salted IDs 比较。

按当前产品的排序、距离、zoom 阈值重新计算分组，得到相同的 3×4 分组。实际 group key 的 SHA256 对应 members ID 按当前顺序 `join('|')`；按原 G5StateProbe 的字符串哈希投影重新编码的 group fingerprint 与 pinch-after 的三个 `membersHash` 集合一一对应。下列 rawSyntheticId 只用于显示合成 fixture 的成员归属，不作为公开 IDs：

| 实际 group keyHash 前缀 | 成员（实际内部顺序） | 成员数 |
| --- | --- | ---: |
| `7f3af0c8c2c8` | seven-6, seven-8, seven-5, seven-7 | 4 |
| `ba0357458a17` | seven-11, seven-10, seven-12, seven-9 | 4 |
| `54efb2e53a37` | seven-4, seven-1, seven-3, seven-2 | 4 |

实际 glyph 来源为 `assigned-glyph-current012-006-preparation/sessions/glyph-cluster030-001` 及 `samples/cluster030-{large-before,small-after,large-after}-001`。同一个 glyph JDI 连接完成 6 个命令、6 个成功 ACK、3 份 available 样本及 quit，exit=0。三样本均为 SDK、API32、fontScale=1、uiMode=33、display=5、density=3、fullHostVisible=true；实际 BODY 为 **45→39→45 px**，tier 为 LARGE→SMALL→LARGE。

三样本中同一 glyph 连接的 host/online/AMap/MapView/Scene、七站 marker、三聚合 marker、MarkerOptions、六 polyline、camera target/zoom/tilt/bearing 均保持。host 屏幕位置因页面滚动改变，但每份 host 的 984×660 可见矩形完整。这里只用数字 zoom=13.092145 连接 pinch 与 glyph 的阶段关系；**没有跨两条 JDI 连接比较任何 objectID**。

每份样本有 7 个 station + 3 个 CLUSTER，三个 CLUSTER 均为 getter=true/groupCount=4/semanticCount=4/BODY/poi-number/selected=false。006 的新增严格语义守卫与实际 `AlongRoutePoiCluster.clustered=ids.size>1` 相符；旧 005 的 318 个原文件引用哈希全部保持。

每个 SDK marker 的 `options.getIcon`、`marker.getIcons[0]`、当前 cache 指向同一个真实 descriptor，descriptor 的 `getBitmap` 返回未 recycled 的真实 Bitmap。三枚相同的聚合“4”在每个样本内共享 descriptor/bitmap，所以每样本实际导出 **8** 个唯一 PNG，总计 **24** 个 PNG 原文件；不能把 10 条 marker 记录误计为 10 个独立位图。

逐 PNG 原字节数、SHA256、所有 chunk CRC、IHDR、zlib 数据和 PNG row filter 独立检查通过，IHDR=144×144 与实际 descriptor/Bitmap 宽高一致。解码后的白色数字字形像素在小号缩小，LARGE-after 与 LARGE-before 的 PNG bytes 和 decoded pixels 均完全恢复：

| 数字类型 | 大号白色字形范围 | 小号白色字形范围 | 白色像素（大→小） | 大号恢复 |
| --- | --- | --- | --- | --- |
| 三个聚合“4”（共享位图） | 24×33 | 21×29 | 324→233 | 原 bytes/原 pixels |
| station“0” | 21×33 | 17×29 | 354→255 | 原 bytes/原 pixels |
| station“1” | 13×33 | 11×29 | 198→141 | 原 bytes/原 pixels |
| station“2” | 23×33 | 19×29 | 313→231 | 原 bytes/原 pixels |
| station“3” | 20×33 | 18×29 | 311→227 | 原 bytes/原 pixels |
| station“4” | 23×33 | 21×29 | 320→230 | 原 bytes/原 pixels |
| station“5” | 20×33 | 18×29 | 320→247 | 原 bytes/原 pixels |
| station“6” | 21×33 | 18×29 | 343→245 | 原 bytes/原 pixels |

这是实际 stored SDK options/descriptor/Bitmap payload 的证据。此次样本 `canvasPaintObserved=false/bitmapTextSizeMeasured=false/nativeRendererVerified=false`；没有用假 Paint 代替字形测量，也没有宣称 native GPU 上传已验证。

## HTTP 与截图的边界

按精确 UTC 纳秒时间解析，冻结 incoming HTTP ledger 与 supplier sample ledger 在下列**闭区间**内均为 0 starts：

| 闭区间 | 起点（UTC） | 终点（UTC） | HTTP starts | sample starts |
| --- | --- | --- | ---: | ---: |
| pinch captured-before→captured-after | 2026-11-13T19:17:58.323074100Z | 2026-11-13T19:18:04.130833500Z | 0 | 0 |
| glyph 首样本 capturedAt→第三样本 capturedEndedAt | 2026-11-13T19:20:19.086968200Z | 2026-11-13T19:20:50.704420300Z | 0 | 0 |

该结论仅覆盖这两个封闭采样区间，未扩展到整个执行生命周期或永久零调用。冻结累计为 66 个 around samples、11 个 contexts，每 context≤6；按每 owner 的 startedAt/returnedAt 独立重建并发峰值=3，ledger结束 active=0，externalCalls=0。最后 context 的6个 samples 都属于 httpSequence134/同一context/fixturegeneration3。当前 coverage 真实为 18 candidates/6 selected/6 attempted/6 succeeded/0 failed/0 cache hit，六段 incomplete，SAMPLE_LIMIT，complete=false。

审计通过 `view_image` 直接看过 pinch-observe 与 cluster LARGE-before/SMALL-after/LARGE-after 的四张原 screen.png，均为 1080×1920、display5。四图中三枚红色“4”可辨认，**蓝 station 标记仍严重叠压**。因此 allTenMarkersUnobscured=false，完整 G5/T5/A7 仍不成立。UI body 的部分文字位于滚动区域之外，不将其当作 ellipsis。LARGE-before 和 LARGE-after 的完整 screen PNG SHA256 相同，SMALL 的截图与位置不同。

## 冻结、计数与复跑

`source-manifest.json` 保存 **562** 份源快照，共 **75,295,387 bytes**，每份原件与 snapshot 的 SHA256/大小全部验证。当前 030 位图为24 PNG。声明数分开记录，以下是源绑定或历史保存数量，均不是产品回归 case 总数：

| 计数类别 | 数量 | 用途 |
| --- | ---: | --- |
| 028 producer files | 79 | 当前 pinch 准备及绑定 |
| 原 027 producer files | 58 | 保持失败/锁/原绑定 |
| 006 producer bindings | 31 | 当前真实 glyph 生产源 |
| 原 005 originalReferences | 318 | 历史原件不变性，不能替代当前聚合 |
| 006 中原 005 runtime copies | 23 | 受控最小复制来源 |
| candidate012 产品源码/build sourceBindings | 191 | APK/sourceSHA，非测试数 |
| 已封存 026 审计目录文件 | 165 | 本审计前后哈希未变，含其自身工具/清单；不是原150源计数 |

本次新增产品测试=0，新增设备操作=0；9546 是离线审计断言数。旧的准备守卫测试日志只作为冻结源，不与任何产品回归测试合计。

只读复跑命令（PowerShell，在工作区根目录）：

```powershell
& 'D:/nodejs/node.exe' '问途立项/dev/docs/typography-polish-2026-11-10/verification/continuation030-pinch-cluster-audit-001/verify.mjs'
```

`verify.mjs` 仅使用 Node 内建 fs/path/crypto/zlib/assert 模块，默认只读并把结果写到 stdout。`seal.mjs` 是本次已经执行的一次性冻结器，遇到既有 source-manifest 会拒绝覆盖；复核时不重跑冻结器。首次8976断言日志及加入精确时刻/真实坐标补核后的9546断言日志分别保留为 `verification-attempt-001.log`、`verification-attempt-002.log`，最终机器结果为 `result.json`。

MuMu Android12/API32 是获准的替代设备范围。物理 touch/GPS/API34/instrumentation/real IME **NOT RUN**。尚缺自由设点、三模式、详情、Canvas、fontScale2 浅/深、输入强状态、T7 与站点遮挡/完整G5/T5/A7 验收；本审计不扩大硬件或整体通过声明。
