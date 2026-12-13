# 限定尾段与backend-resume-009只读复核

Root追加范围：仅查已有T5尾段/reach能否关闭，并独立只读review准备好的backend-resume-009三源码。未控制设备/浏览器、未启动后端、未执行测试/复制/恢复；只在本独占报告目录新增本文。

## T5尾段结论

没有发现足以关闭**完整**reach/T5的既有证据。已有current012 union明示Help下段、Service右端尾段、M modes后项与描述、RoutePoints途经2以后操作/终点/应用、Revision后项仍未捕获。主页面small/light、small/dark的settings-end与settings图字节相同，stress三组也同样；相同PNG不增加卡底覆盖。

本审计新单独打开两张已有原PNG（未新增捕获身份、未增加矩阵计数）：

| 当前012原图 | SHA256 | 本次可确认的局部范围 |
| --- | --- | --- |
| `device/screen-main-baseline-current012-002-account-settings-end-standard-light-fs10/screen.png` | a541ee98afb2b4a7383b250cd8aa27291c556c923ac196c06f8d654167c3babe | Large选项、即时预览全文与123.45、轻提醒完整说明、服务地址、修改地址标签和卡片圆角底部均在图内。这个组合的**可见尾部**已有证据，可以关闭该局部截图缺口；不证明点击或48dp实际hitRect。 |
| `device/screen-main-baseline-current012-002-account-settings-end-large-light-fs10/screen.png` | 795206fd6f51acd102dbc972dc0cc7c71280f404e39c94b84d0575f1094c7f6a | Large/预览/提醒/地址完整，修改服务地址标签可见，但行底/卡片底止于底部导航边界。不能据标签可见称完整触摸区/底部可达。 |

旧 `device/reach-map-native-width-003-planning-large-light-fs20/result.json`为passed，但没有当前012包绑定字段；同名field记录passed=false。它们不能替代当前012完整地图/reach。七站012的五组scroll帧已用于12个POI可见列表和局部详情，不能扩为其它窗口三档/浅深/完整reach。继续补Root清单中的具体未捕获段落与实际操作。

## backend-resume-009源码审查

**未发现阻止按既定工作区约束启动的问题。** 阅读对象在工作区 `.agent_tmp/askway-g5/device/backend-resume-009/`：

| 文件 | 审查时SHA256 |
| --- | --- |
| device-backend.mjs | 9933e91501dac9d261372a98a9df4ecf3db884c5499e6bf05355845bffa768d4 |
| resume-core.mjs | 196b4a5d32c386d85d5bac7b3def8a3ea9aa8279527e7e41ddddf345f43e9842 |
| prepare-copy.mjs | 9bcc494c4dfd7b6455be6678f6c47ad8999285fa8337900e1b41f45419472a35 |

- `device-backend.mjs:16`要求`--authorized-resume`和完整012SHA；`:20`先environmentFor再`:55`首次生产模块dynamic import；固定run/Node22/65092空闲/fresh ownership+ready守卫。DB_PATH精确为009/isolated.db。
- `resume-core.mjs:16`–`:24`精确数据库路径、workspace containment/realpath/junction拒绝及工作区TEMP/TMP/profile/cache；`:31`–`:40`绑定原008目录、012SHA、稳定两遍来源、preserved/原件/5生产核心文件及首次启动DB/WAL与原件同字节。
- `prepare-copy.mjs`只read原008、写新009；没有import数据库驱动或设备/网络操作。原008未开DB/没有任何write目标，稳定两遍复制并逐SHA核对；原SHM只归档、009 SHM由已有readonly check重建，DB/WAL保持绑定。生产运行只打开009副本。
- 首次生产`getDb()`会执行原有幂等DDL/migration，只作用009副本。审查中未见register、runSeed、新journey、新seed version；正常登录和读取既有四版本、提醒V4及事实独立核对；原008/原件运行前后verifyFiles。
- provider在生产App前接线为受控route/search/around/geocode，环境map=local/Key空；global fetch限制仅本机65092。输出为状态/归一化HTTP路径/计数，未输出account/password/token/body/header/完整供应商URL。credentials.private仅从工作区读取，ready只记其路径。
- 所有显示写入目标位于009目录；仅监听127.0.0.1:65092；quit只收自己的server/database并复核来源。fixture-seven/reminder只切换内存受控集合，不写库、不恢复既有context预算。

启动时Root仍应在**Node进程开始之前**将TEMP/TMP设009/temp并设置NODE_DISABLE_COMPILE_CACHE=1，沿用现有Goal启动命令。源码environmentFor虽早于生产import，但初始顶层ESM已经载入；这不是新增许可或外部写入要求。现有binding.productionSources覆盖5个核心dist文件，不能扩大表述为全部传递依赖SHA绑定。记录中的host --check与测试由准备代理已有结果提供，本审查没有运行，不能写成此审查新测试通过。
