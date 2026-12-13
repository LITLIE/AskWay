# G3 交付、回退与证据隐私独立审核

本审核仅针对当前 G3 注册原件、交付脚本和新证据，生成本报告及 `../privacy-audit.json`。没有执行回退 `-Apply`、设备操作、重跑 Gradle 或修改产品源码。根任务另外明确授权修复一个工作区内临时 server runner 的输入与重复运行保护，见下文。所有数量均注明对应扫描快照，Android 与最终交付正在继续，因此最终源码封存仍须刷新。

五份 before 清单已核对：root 14项、root-created-docs 4项、server 15项、web 48项、android 27项，共108条登记、107个唯一注册路径。38条已有文件原件的 SHA-256 与字节数全部匹配，70条新建登记的 existed=false/null原件/null哈希/0字节组合全部一致；重复登记没有冲突。此前尚未生成的交付summary、APK/说明及本审核输出等登记不代表原件缺失；所有实际原件均存在且匹配。恢复基底是 G3 开工时实际未提交 G1/G2 内容，不是 HEAD。

回退按 source-delta 的精确文件操作，已有文件复制完整原件，新文件仅删除精确 leaf，不递归删除目录，也没有 reset/clean、切分支或 Git index 写入。before、生成证据与恢复工具保留，既有受拒清理目录没有成为清理目标。index digest 限制后续暂存变化；独立检查当前 index 等于 HEAD，G2 保存的 staged patch 为空。本次只读调用前后 staged entries 完全相同。

审阅首先发现原回退 guard 仅检查目标父目录，遗漏目标 leaf 及原件路径的 ReparsePoint。根任务已修正：目标 leaf 拒绝链接，原件从 leaf 到 workspace 的所有祖先拒绝链接，再核验哈希。我独立阅读了修后控制流。这是静态保障和当前普通文件检查，未创建真实 symlink/junction 注入，也未执行 Apply，不能称为实际回退恢复演练。

独立默认只读预检在本次正确拒绝了 Android `AlongRoutePoiController.kt` 的后续修改，source-delta 当时仍63个路径、38原件。此拒绝保护后续编辑，不能据旧清单覆盖新改动。Android freeze 后需要根任务重新运行 finalize-sources，更新全部最终哈希及新增路径，再执行一次默认只读预检；本审核不代替该最终封存。

隐私扫描私读已有 server `.env` 与 Web `.env.local`，只在内存中比较4项实际凭据值，未复制、打印、记录值或凭据哈希。先检查324份JSON/MD/日志/XML等证据及63个 delta 源码，再扩展至336份证据文本（含7个归档 verifier 源文件）和14个非runtime临时 helper；实际凭据、JWT和完整查询URL命中均为0，JSON解析错误0。另检查239份日志/文本/XML，没有原始POI列表或真实polyline内容。两个 lat 数字命中是 Android red 编译诊断引用 Test.kt 的单行源码，不是动态用户位置或连续轨迹。

字段名扫描的9处候选都已人工分类：4处 `polyline` 是SDK覆盖物数字计数，其余是v5 optionalFields/optionalBusiness的存在数量和JS类型名元数据，未保存供应商评分、tag、typecode的具体值。G2跨端导出的7个 activity 坐标是已选择的自有目录活动事实，没有在线几何，不能按未选择轨迹判泄露。

`browser/controlled-6/cross-end.json` 独立解析检查：synthetic=true，实际与期待均4个 routeStops，逐项完全相等；stop 字段只含G1白名单，coord仅lat/lng。包含一个明确选定的 POI_SEARCH WAYPOINT，停留17分钟，新stopId与供应商POI id不同。along集合/context/revision、raw/address/tel/rating/tag/typecode/positions/真实geometry，以及 routeId/queriedAt/steps/POI集合等扩展字段、供应商哨兵命中0，onlineJourney不存在。本报告仅归档数量、布尔和哈希，不输出选定名称/坐标内容。

新的主 browser/live runner 在业务模块 import/getDb 前设置工作区 scratch DB，核对 resolveDbPath；前台浏览器profile、disk cache、Vite cache、TEMP/TMP、APPDATA/LOCALAPPDATA/USERPROFILE均在工作区，Node compile cache禁用。高德凭据仅私读，实际provider请求计数/覆盖/类型存在性归档，完整URL、原响应和轨迹不归档。已有Node/JDK/SDK/依赖路径只读，没有安装下载或全局环境/注册表/服务操作。Android构建和APK核验脚本另设java.io.tmpdir/user.home并关闭PerfData及SDK下载。

本审核还发现三处重复运行保护不足。根任务已给固定v5 probe与APK核验加已有result拒覆盖guard。根任务授权我仅修改 `.agent_tmp/askway-g3/server/run.mjs`：Name 必须匹配 `^[a-z0-9-]+$`，解析后的输出必须位于G3 verification根下，result.json/run.json/command.log任一存在即停止，全部guard先于mkdir。原helper完整保存在 `run-before-privacy-review.mjs`；原命令证据未变。Node22 --check退出0，纯路径检查2个合法名保持根内、7个非法名全部拒绝，未实际执行逃逸或重复覆盖实验。原SHA `3c52c305e973455c2708ea93e6c8d85c1bebe548aa990784961a92ef01dbdff6`，修后SHA `cc7fa19a3f3a759bf4f8aca130666863bcd35fb11bd33f82019de0e3d0ac68db`。此次微改不涉及产品源码，未触发产品全文回归。

隐私结论限于已扫描的源码和文本证据。运行时profile/cache和隔离scratch DB明确排除，它们可能合理包含SDK JS Key或测试账号会话；不属于源码/报告泄露，也没有被复制进本报告。APK和截图二进制未做凭据字节扫描，本审核不据此宣称包内无SDK配置或截图无任何显示内容。根任务的新 realSDK截图曾有灰底tile，不能据此关闭真实roads渲染；complete等待与domains-only网络诊断由根任务的新attempt记录。Node394/72/263退出0属于根任务执行证据，不是本审核重跑。没有设备、物理GPS、实际Apply或完整Goal通过声明。

交付仍有一个封存前置项：Android最终修改及新包完成后刷新source-delta，并得到新只读预检通过。当前原件与文本隐私审核通过，后续源码/证据新增应对其增量再审，不覆盖此次快照和此前失败attempt。

