# G2 独立真实浏览器验证报告（R1 更新）

**最新完整结果：23 / 23 组通过，0 失败，0 跳过，0 pageerror，退出码 0。** 保留原 20 组，增加独立的原生订阅切换、失败权威读取和原始时间戳回放回归。最新成功目录是 **g2-final-r1-attempt4**；g2-final-r1 和其失败后续尝试原样保留，不能误读为成功。

## R1 最新证据

- [23 组结果、来源标签和逐组时间](g2-final-r1-attempt4/result.json)
- [实际执行命令、退出码与外层时间](g2-final-r1-attempt4/run.json)
- [实际输出](g2-final-r1-attempt4/command.log)
- [最新独立合成 UI 跨端导出](g2-final-r1-attempt4/cross-end.json)
- [实际 Android V2→Web V3 的独立验证报告](../device/web-cross-end/REPORT.md)：另列 6 组，不混入这 23 组。

根任务随后已完成实际MuMu读取Web V3及断网重启前后生产Room DB/WAL比较：[断网前结果](../device/emulator/g2-r3-room-v3-before-offline/result.json)、[断网后结果](../device/emulator/g2-r3-room-v3-after-offline/result.json)均passed=true/exit0，4锚点、2途经、16min，缺失字段0、最大坐标误差0、禁止字段0。该来源为根任务设备执行；本浏览器代理只读核对结果，不将其计入23/23或Web跨端6/6。

R1 外层执行时间 2026-11-06 02:18:58.469–02:19:50.057 UTC，51.469 秒；内层 50.763 秒。实际页面 API 请求 143 次，受控 POI 请求 19 次，SDK 虚拟模块加载 1 次，7 张截图，外部页面请求 0。每组状态、来源、开始/结束、耗时和退出码均见 result.json。

| 新组 | 实际执行与结果 | 证据来源 |
|---|---|---|
| 21 | 已生成路线先开启定位/跟随；打开编辑器后旧 watch 从1变0，编辑器请求定位后变1，全程 maxActive=1；原地图 center=1、fit=1、markerMoves=0 保持不变；关闭后0，手动再请求才回1，切页卸载后0 | 实际 DOM + Chromium 原生 watch/clearWatch；受控 SDK 的逐地图计数器 |
| 22 | 先应用503，再点击重新读取条件得到503；原草稿/原条件保持；出现“重新读取条件失败”，没有“已重新读取条件”；各1请求 | 实际 UI 按钮；仅HTTP边界返回受控503 |
| 23 | 在真实 native watch 收到合成位置后，回放原 timestamp 及原 timestamp−1；wall 与 performance 均推进，单独控制40/80ms的wall漂移；2个回放接受数0，位置精度仍20m、草稿/条件/marker/camera不变；下一条真实浏览器新fix只回中1次 | 原生 watch 建立 + 明确标注的受控回调/时钟漂移回放，不冒充物理GPS |

第20组还加强了账号退出：注销前原行程地图确有一个活动 watch；实际注销后0，再注册登录另一合成账号，没有旧条件/候选泄漏。原01–20均在此轮重新执行，全部通过。

这三项生产修复均由根任务负责，独立验证器没有修改生产：原始 timestamp 单调门控；读取条件失败返回 false；编辑器打开时暂停底层行程地图的自有定位并关闭跟随。第21组实际证明暂停期间没有并行watch或原地图相机争用；第22、23组证明用户提示和采样门控符合修复目标。

实际命令（cwd 为 dev）：

```powershell
$env:PSModuleAnalysisCachePath='D:\AAA大三上\软件工程\.agent_tmp\askway-g2\browser-g2-r1\ps-module-analysis.cache'
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:ASKWAY_EVIDENCE_DIR='docs/free-points-location-2026-11-06/browser/g2-final-r1-attempt4'
& 'D:\AAA大三上\软件工程\.agent_tmp\askway-g2\run.ps1' `
  -Label 'browser-g2-final-r1-attempt4' `
  -Executable 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' `
  -CommandArgs @('scripts/verify-free-points-browser.mjs') `
  -WorkingDirectory 'D:\AAA大三上\软件工程\问途立项\dev' `
  -Evidence 'D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final-r1-attempt4'
```

| R1 文件 | SHA-256 |
|---|---|
| 当前 verify-free-points-browser.mjs | 6F277A062434D152F02C9F19EA2965FFD397B53C94336C94CA86FF0127AD1496 |
| g2-final-r1-attempt4/cross-end.json | F0382B3DBEA45DE31723E1BE76B652851001A146A79A78C8EC02A248CE953DCA |
| 修复后 location-state.ts | 827C80C09DB47BFF1E4CEA434B5A691BDCF654B2FF9A37379C08D6B4B7C14C6D |

R1失败尝试均保留：g2-final-r1 为12/13、exit1；attempt2 为22/23、exit1（其安全导出已完成，但整轮失败）；attempt3 为12/13、exit1。原因都是新切页/生成路径触发 Accordion 收起动画时，夹具使用 isVisible 错判入口仍可点击。已改为依据真实 aria-expanded 展开，并在生成/切页后等待相应 UI 状态，随后 attempt4 完整23组通过。没有为了通过测试修改生产或略过失败组。

R1 使用全新 `D:\AAA大三上\软件工程\.agent_tmp\askway-g2\browser-g2-r1`，没有删除或修改旧被拒绝清理的 browser-g2 目录。R1主动关闭自己的浏览器/API/Vite/DB；临时目录明确保留，未尝试递归删除，收尾只读统计 86,106,150 bytes。原目录此前的清理拒绝记录仍有效。新单独 device-web 临时目录也保留，未进行清理绕过。

## 初版 20 组归档报告

以下为初版 g2-final（01:15 UTC）的完整范围与失败过程记录；其中命令、哈希和20组计数只对应当时归档。当前脚本/最新通过口径以上方R1为准，不能用初版脚本哈希判断当前文件。

初版功能结果：**20 / 20 组通过，0 失败，0 跳过，0 pageerror，退出码 0**。当时执行为 `g2-final`，不是复用 G1 或旧流程证据。外部 SDK、真实道路与物理 GPS 不属于此结果的证据范围。初版临时目录清理尚未完成，见末节。

## 最终产物与命令

- 验证器：[verify-free-points-browser.mjs](../../../scripts/verify-free-points-browser.mjs)
- 最终结果：[g2-final/result.json](g2-final/result.json)
- 外层实际命令、开始/结束时间、退出码：[g2-final/run.json](g2-final/run.json)
- 标准输出/错误：[g2-final/command.log](g2-final/command.log)
- **Android 固定消费导出：[g2-final/cross-end.json](g2-final/cross-end.json)**
- 每一组的 source、startedAt、endedAt、durationSeconds、exitCode 与断言结果在 result.json；6 张截图记录了对应场景。

工作目录为 `D:\AAA大三上\软件工程\问途立项\dev`。实际命令：

```powershell
$env:PSModuleAnalysisCachePath='D:\AAA大三上\软件工程\.agent_tmp\askway-g2\browser-g2\ps-module-analysis.cache'
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:ASKWAY_EVIDENCE_DIR='docs/free-points-location-2026-11-06/browser/g2-final'
& 'D:\AAA大三上\软件工程\.agent_tmp\askway-g2\run.ps1' `
  -Label 'browser-g2-final' `
  -Executable 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' `
  -CommandArgs @('scripts/verify-free-points-browser.mjs') `
  -WorkingDirectory 'D:\AAA大三上\软件工程\问途立项\dev' `
  -Evidence 'D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\browser\g2-final'
```

重跑须选择新的 Evidence/Label；脚本拒绝覆盖已有 result.json，外层 runner 拒绝覆盖 run.json。最终外层时间为 2026-11-06 01:15:05.147–01:15:41.176 UTC，35.974 秒；内层实际场景/初始化/收尾为 34.880 秒。

## 来源与隔离

| 层 | 本次真实执行了什么 | 没有据此声称什么 |
|---|---|---|
| 浏览器 | 现有 Chromium headless shell；实际注册、表单、按钮、鼠标、HTML drag/drop、CDP 原生触摸、重载和历史选择 | 不把组件回调单测当作真实 UI |
| 地图 | Vite 测试插件替代 SDK loader；生产 AmapMap/MapView 保持原代码；SDK 接收真实 DOM click/gesture，生产长按处理器调用受控投影 | 不是高德真实 SDK、地图瓦片、道路或真实地点像素 |
| 定位 | 原生 permissions、watchPosition、clearWatch、Playwright setGeolocation；坐标来自共享合成 fixture | 不是现场 GPS；Web 没有 Android 式精确权限状态 |
| 环境分支 | document.hidden / visibilitychange、不支持定位、不安全上下文、SDK 加载失败由测试边界控制 | 不把这些控制分支称为真实后台系统切换或真实 HTTP 不安全站点 |
| 搜索 | UI 发请求；19 个受控 POI HTTP 请求覆盖响应/错误/延时；真实本地 provider 另测珠海渔女及库内身份 | 没有调用真实外部 POI 服务 |
| API/持久化 | 独立 Express、临时 SQLite、真实确认/生成/保存/版本 GET、本地路线估算 | 未连接业务数据库、真实道路规划或真实供应商计费服务 |

页面请求观察器记录 125 次 API 请求；外部应用页面请求实际执行 0、被拦截 0。SDK 虚拟模块由 Vite 加载 1 次；这不是地图实例创建次数。地图实例/销毁/折线/fit 的独立计数分别在探针 07、15 的 details 中。`nativeLocationChecks` 和 `controlledLocationBranches` 是脚本局部检查点计数，不作为可相加的独立测试套件数。

DB_PATH 与合成密钥变量在 application/config/getDb import 前设置。导入配置时 cwd 指向新空临时目录，使 dotenv 默认路径不读取项目密钥；前两次尝试 cwd 为 dev，已用文件存在性检查确认 dev/.env 不存在。Vite 为 configFile:false、envDir:false、独立 cacheDir。所有 TEMP/TMP/APPDATA/LOCALAPPDATA/USERPROFILE、profile、cache 与 DB 均在本任务的工作区 browser-g2 目录内；只读调用已有 Node、Playwright 和 Chromium，没有安装或下载依赖。

## 20 组验收结果

下表的组号是稳定探针标识；实际顺序先完成保存/导出，再执行定位组，result.json 保留真实时序。

| 组 | 场景与关键断言 | 最终结果 |
|---|---|---|
| 01 | 实际 UI 注册；未生成方案时打开编辑器；地图、搜索、手工均可用 | 通过 |
| 02 | 地图/搜索/我的位置 × 起点/途经/终点，共 9 组合；先候选再显式确认；保留稳定 stopId、role、停留、备注；候选和取消均不写条件 | 通过 |
| 03 | 中文 composition 期间 0 请求；结束后防抖实际约 299.890ms | 通过 |
| 04 | 旧词慢响应、新词快响应；同词两次不同序号；最终旧结果不可见 | 通过 |
| 05 | 切目标、重排、删除、关闭/重开使迟到搜索结果失效 | 通过 |
| 06 | ONLINE 正常空、UNCONFIGURED、RATE_LIMITED、网络故障和真实 LOCAL 文案；真实库内 id 可选，只有同名/供应商 id 的伪回退不能获得库内身份 | 通过 |
| 07 | 原生 300m 粗略位置显示圈且不能选点；20m 开启选点；位置移动不改草稿/条件、不重建地图 | 通过 |
| 08 | 默认不跟随；回中只动一次；显式跟随才持续动相机；程序事件不退出；真实拖动、滚轮、看全程、地图选点退出跟随 | 通过 |
| 09 | CDP 原生触摸长按 680ms 经过生产 DOM 长按处理器；需候选确认；移动手指取消长按；没有条件写入 | 通过 |
| 10 | 受控 document hide 停原生 watch；迟到回调不恢复位置；恢复可见不自动跟随；真实编辑器 unmount 停 watch | 通过 |
| 11 | 实际 UI 构造共享四点事实；真实鼠标拖动两个途经点；上下移动替代；添加到最多 5 个、删除；端点不可拖；身份/停留/备注保留 | 通过 |
| 12 | 1366px 与 390px；新按钮宽高至少约 48px；页面与对话框无横向溢出；截图读图 | 通过 |
| 13 | 受控 503 导致应用失败，保留完整草稿；重试回真实 API；忙时按钮禁用；每次应用恰好 1 请求，共失败 1+重试 1 | 通过 |
| 14 | 实际确认条件、生成、保存 V1；4 点、2 途经、15 分钟停留和各 source 与 fixture 一致 | 通过 |
| 15 | 已生成非空路线时，定位/候选/草稿均不重建地图或路线、不 refit；取消保留条件和可保存方案；应用重排/16min 后失效旧保存状态；确认/生成/保存 V2 | 通过 |
| 16 | 新文档 reload 后实际历史 GET：V1 仍为原顺序/15min，V2 新顺序/16min，source/id/note 保留；窄屏历史无溢出 | 通过 |
| 17 | 解析 SQLite 选定 JSON 列逐层白名单扫描；供应商 sentinel、raw/geometry/proof 等不落盘；只导出 UI 保存后 fresh GET 的安全 V1 投影 | 通过 |
| 18 | Chromium 原生拒绝权限分支：禁用位置设点，手工仍可用 | 通过 |
| 19 | 受控 unsupported/insecure/SDK-failure：搜索/手工可用，示意图不能取点 | 通过 |
| 20 | 实际注销→另一合成账号注册并登录；旧慢搜索、旧条件不能写入新账号空草稿；原生 watch 已停止 | 通过 |

探针 15 的非空路线计数：地图实例 7→7、销毁 4→4、折线创建 20→20、fit 3→3。定位、候选和草稿改变仅影响相应图层。蓝点/精度圈可在暂时定位错误清空后重建，不属于路线重画。

WGS84 `(22.27,113.57)` 在生产入口转换后，UI/草稿/API/保存事实均严格等于 GCJ02 `(22.26699206607383,113.57504930997735)`。地图和搜索的 GCJ02 不再转换。最终 stopId 来自应用实际创建的身份，不强行替换成 fixture id，更不使用供应商 id。

## 导出与截图

cross-end.json 顶层包含 `synthetic:true`、真实来源说明、`data`（安全 TripLatestDto 兼容投影）、`expectedRouteStops`。它保存 V1 的 15min 共享事实，源于真实 UI 保存和 reload 后点选历史 V1 的 GET。V2 已单独验证，不覆盖 V1。没有批量导出 POI、供应商 raw 数据、几何、连续轨迹或方案 proof。

SHA-256：

| 文件 | SHA-256 |
|---|---|
| verify-free-points-browser.mjs | A229295DE4818FAB9063CBF1E4560D058EB088CE43C34C9E63E2B584D026AE9A |
| g2-final/cross-end.json | A660CCAE9F7659A20026D3B59C81F4621BDC5F8D912787E4B35C368B87817729 |
| Web location-state.ts（修复后） | 927568C8389964630580751CC5CD9C57675FD1B3884C1478DC11A4909F3DE1B9 |

- [桌面编辑器](g2-final/editor-desktop-1366.png)
- [390px 编辑器](g2-final/editor-mobile-390.png)
- [来源/角色操作后](g2-final/source-role-matrix-desktop.png)
- [UI 已保存 V1](g2-final/generated-saved-v1.png)
- [重载后点选 V1](g2-final/history-v1-reopened.png)
- [390px V2 历史](g2-final/history-v2-mobile-390.png)

截图中出现的蓝灰网格底图明确显示“G2 受控 SDK · 合成坐标画布 · 非真实道路”。保存瞬间的截图保留了生产界面的长警告提示，没有为美化截图修改产品。已读图检查最终移动编辑器和保存页面；文字与字段可读，按钮未横向溢出。此处只验证现有浅色主题的基本可读性；没有声称深色主题专项验收。

## 实际发现、修复与失败尝试

**生产缺陷 G2-B1：暂时定位错误清除了持续前台订阅。** 原代码在 watchPosition 的 code 2/3 错误上执行 fail/clearWatch。Chromium 原生位置更新的独立对照顺序为：success 300m → error code2 → success 20m → error code2 → success 19m。原控制器在第一个 code2 后退出，后续有效位置无法进入 UI。attempt1/2 真实复现，错误不是假定的 GPS 行为。

根任务负责修复：code2/3 清空失效位置并显示 WAITING，保留既有唯一 watch；权限拒绝仍终止，hide/unmount/scope 仍终止。独立验证器没有编辑任何生产文件。g2-final 的原生粗略→精确、后续移动和非空路线图层检查均通过。

原生无控制器对照：[g2-native-geolocation-diagnostic.json](g2-native-geolocation-diagnostic.json)，源码归档：[g2-native-geolocation-diagnostic-source.mjs](g2-native-geolocation-diagnostic-source.mjs)。该辅助 CLI 实际退出 0，工具 wall time 2.051s；不计入 20 组产品验证。它只记录事件种类、错误码与合成精度，没有导出连续坐标。

| 尝试 | 外层耗时秒 | 结果 | 原因/处理 |
|---|---:|---|---|
| g2-attempt1 | 29.781 | 6/7，通过 6、失败 1 | 发现 G2-B1，后续未执行 |
| g2-attempt2 | 29.880 | 6/7，通过 6、失败 1 | 重现 G2-B1 并记录原生错误码 |
| g2-attempt3 | 14.706 | 退出 1；无完整 result.json | 日志有 6 PASS，native drag 默认滚动未完成重排；进程内清理 EBUSY 遮蔽报告。不能按完整套件计数 |
| g2-attempt4 | 14.687 | 6/7，通过 6、失败 1 | 夹具 dragTo 默认起点/滚动不可靠 |
| g2-attempt5 | 14.663 | 6/7，通过 6、失败 1 | 仍受 dragTo 自动滚动影响；改为两个行标题同时可见的真实鼠标拖动 |
| g2-attempt6 | 34.065 | 10/11，通过 10、失败 1 | 已保存后条件 Accordion 自动收起，夹具需按真实 UI 展开 |
| g2-attempt7 | 45.140 | 19/20，通过 19、失败 1 | 最后组保留上一组 17m 输入，却等待 20m；本轮安全导出已完成，但整体不能算通过 |
| g2-attempt8 | 29.246 | 20/20，通过 | 首次全套成功 |
| g2-final | 35.974 | **20/20，通过** | 加强非空路线位置更新和跨账号隔离，重新完整执行 |

所有尝试保留；没有把失败/未执行算通过。Tailwind content 为空的构建警告属于测试 Vite configFile:false 路径，实际 UI 使用 MUI，本轮 0 pageerror；警告原样留在 command.log。

## 明确未覆盖与后续衔接

- 高德真实 SDK/网络 POI、物理 GPS、真实道路与设备后台生命周期均未由本浏览器脚本验收。Android 实机与 Room 由根任务处理。
- 当前 Web UI 没有“新建旅行/新 prefId”操作控件。本次真实 UI 覆盖账号 scope、target、重排、删除、关闭和重新打开；**不声称同账号新旅行/prefId UI 竞态已通过**，该项需根任务保留协调器自动化证据或另行明确 UI 范围。
- 没有导出/读取旧 planReceipt 来绕过 UI 重新尝试保存。验证的是应用后旧方案 UI 不可保存、必须重新确认与生成的原链路；服务端旧 proof 拒绝由根任务既有服务端套件负责。
- 已修复 G2-B1；此验证范围内没有其他待修复的生产逻辑缺陷。上述证据边界不能被扩大为整个 G2/实机 Goal 完成。

## 清理状态

浏览器、Vite、API 均沿 finally 关闭，数据库 closeDatabase 已调用。Windows 在进程内删除 profile/DB 所在目录时仍返回 EBUSY，result.json 如实记录 `temporaryProfileAndDatabaseRemoved:false`，没有虚报已清理。

剩余目录：`D:\AAA大三上\软件工程\.agent_tmp\askway-g2\browser-g2`，收尾只读统计为 **150,650,645 bytes**（约 143.67MiB，含失败尝试临时文件）。该目录只属于本独立验证器；没有清理 G1 或根任务其他目录。

代理随后尝试用同一个 PowerShell 的绝对路径/工作区前缀双重保护，只递归清理上述自有目录。**自动审批策略在执行前拒绝该清理命令，返回 `blocked by policy`。命令没有执行，也没有尝试绕过。** 根任务已获知该路径、大小和清理阻塞；保留此记录，待允许的清理完成后另补证据。功能测试通过不表示这一收尾操作完成。
