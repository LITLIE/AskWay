# G5 续接范围独立审计（2026-11-13）

审计时点：2026-11-12 23:39:56 UTC / 2026-11-13 07:39:56 香港时间。审计者只读取目标、规范、归档证据、脚本和直接人类授权，并进行现有文件 SHA 核对；未运行产品测试、构建、浏览器、设备、供应商接口或恢复操作，未修改产品源码或主文档。仅本独占报告目录新增文件。

G5 仍未达到整轮完成条件。最新 `delivery/summary.json` 的 `goalStatus=active`、`goalComplete=false`、`fullUpgrade=false` 与 progress/REPORT/acceptance 最新入口一致。当前候选012实际 APK 为 **47,946,022 字节**，本审计重新只读核对 SHA 为 **3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d**。现有012采集/机器检查/可见原图审阅以及局部 Room/POI 成果须保留；最短下一步是补完限定的实际 UI、状态和用户事实缺口，然后完成最终恢复与交付，不需要为文档变化重新刷全量产品回归。

## 依据与历史/当前边界

- 目标：只读 `C:/Users/wzc/.codex/attachments/90aed0ed-b9ae-44df-bdc7-9d8e55f0c29c/goal-objective.md`。
- G5要求：`dev/docs/superpowers/plans/2026-11-10-askway-g5-plan.md:176`（A7矩阵）、`:193`（综合链路/设备范围）、`:223`–`:356`（T0–T7）、`:375`–`:388`（14行完成矩阵）。readiness 的 inspectedAt 为2026-11-10，明确是规划只读记录，不能作为新的测试运行。
- 原始A1–A8：`2026-11-05-askway-upgrade-original.md:103`–`:110`；总指南 `2026-11-05-askway-next-upgrade.md:290`–`:301`，其中测试数量是地板，不是全部完成证据；`:279`/`:283` 原要求真实字号与完整链路。
- G4 `delivery/summary.json`/`goal-completion.json` 及 `verification/final-close-audit-004/result.json`确认阶段complete、remaining空、185清单/172构建输入及e34b APK。G4REPORT/acceptance明确真实MuMu生产受控A6、物理GPS/instrumentation未执行，不能泛化忙音频/数值全部边界为设备实测。
- G1 contract/acceptance保持用户stopId/角色/坐标/顺序/停留/备注和proof/幂等；G2 contract/acceptance保留三入口/定位权限/跟随等原设备未闭记录；G3 contract/acceptance/REPORT保留真实七站50→16有效、6请求/实际3在途以及各设备范围。G3主文档仍含历史active表述，但其 `delivery/summary.json`当前complete。G5不因历史文字重开G3。
- 当前状态以 `progress.md:3`–`:17`、`REPORT.md:3`–`:32`、`acceptance.md:7`–`:16`以及summary current012条目为准。旧候选009/010/011与目录名012但绑定旧SHA的记录只作历史。
- README当前入口 `dev/README.md:14`诚实记录012未完成。`CONTRIBUTING.md`的一般main/pull流程在本Goal“保留当前未提交、不切main”直接指令下不适用；本审计没有git变更或提交。

## 明确许可已核实，不应重复索取

本审计使用 `read_thread`直接读到了以下**人类userMessage**，不是只依赖文档转述或其他代理说法：

| 原聊天及消息 | 人类原话 | 适用范围 |
| --- | --- | --- |
| `01a1c31c-ae3c-7451-9f38-14f978156a21` / userMessage `01a1c3db-0fb7-7e10-b66e-52bfa4d0a7a3` | “批准当前候选及后续同签名同身份、仅G5视觉修复包（每包先归档SHA和重测）” | 仅现有MuMuPlayerGlobal-12.0-1/Android12；具体题干列ADB65091/API65092/JDWP65093、实际UI/Room/冷恢复/受控定位/提醒、font_scale1.0/1.3/2.0与ui_mode浅深及精确恢复、设备/既有镜像路径；没有新VM/其他宿主路径许可。 |
| 同一userMessage的第二项答复 | “明确批准 MuMu 替代上述 G5及整轮原真机项目，并保留列明限制” | 题干明确A1设点/排序/权限、A4跨端/冷恢复/离线、A7三档浅深/真实系统放大/触摸及整轮A1–A8原真机项目；实际App/SDK/Room、受控前台位置、鼠标/模拟触控替代。 |
| `01a1cdcb-96dd-7690-840b-8dfd00ec28b3` / userMessage `01a1ce38-73db-7c50-b853-17c0b948f8dc` | “明确批准这一项受控替代，并保留真实软键盘未执行限制” | **仅**G5软键盘占屏/adjustResize，以实际Android控件在受控缩短可用高度下布局/滚动/输入/关闭复验替代；其余A1–A8未调整。 |
| `01a1cfb4-5234-7742-b768-9991ef579d5b` / userMessage `01a1d067-932c-7d03-8a93-2229a525a941` | “批准上述本台MuMu网络断开、冷恢复及精确还原” | 当前012同台实际网络开关、API映射解除/还原、稳定Room/prefs备份、正常冷启动；如ADB断连可同台设置GUI恢复。 |

工作区备份：`.agent_tmp/askway-g5/device/authorization-001.json`、`authorization-keyboard-002.json`、`authorization-offline-003.json`。许可与实测分开。物理GPS、物理触屏、API34+非线性平台、instrumentation、真实IME均继续NOT RUN；这些在已批准替代范围内属于保留限制，不应重新新增为完成的物理设备前置条件。获准模拟器项目仍必须有相应完整新包证据。旧G4 e34b安装许可和“继续”不是本结论的依据。

## T0–T7 当前范围

| 任务 | 已有证据/当前结论 | 未闭项及最短下一步 |
| --- | --- | --- |
| T0 | 已完成接手/安全目录/新基线；progress:45打勾。当前before 128登记、53存在原件+75原不存在；本审计53原件SHA全部匹配。 | 不重跑基线、不使用pre-G4恢复G5；最后T7刷新最终清单。 |
| T1 | 已完成12资源/独立偏好/映射/默认损坏回退及注册测试；progress:46打勾。 | 不重复实现。最终设置恢复/切账号证据与G5-03统一汇总。 |
| T2 | 主机实现/测试已完成；progress:47明确实际UI留T5。 | 完成隐藏/新建/复用/已开瞬态窗口和强业务状态换档的真实证据，不拿StateFlow/stub替代实际View。 |
| T3 | 资源/层级/DayNight/地图更新实施及部分真实矩阵已完成；正式复选仍未勾。 | 自有Canvas/Marker字形/缓存配置、完整reach/48dp祖先裁剪/地图手势、播放器/轻提醒/长字段/受控键盘、加载失败/忙碌共存。与T5/T6场景合并取证。 |
| T4 | Web主机342、原97/G4独立37、新布局35、最新paired对比焦点146/0、特殊窗口132及真实200%证据已归档。旧web-contrast-focus-004的102有3源变化，仅历史。正式复选仍未勾。 | 最新`browser/resume-web-contrast-paired-002/result.json`146/0与9源当前前后保持，真实200%为1366/DPR1→683/DPR2；special132与regression-disclosures-001的174源当前匹配。引用这些当前证据映射G5-11即可文档闭项，无需新浏览器或再次全量测试。 |
| T5 | 012主页面42+21唯一捕获身份，View2304+1152、像素508+185；八族窗口48+16、View4254+1396、像素282+70；机器0失败。可见审阅union为主63/214、窗64/828。 | 捕获可见片段不等于全部滚动内容：设置卡底/服务字段尾段/未显示段落、额外suggestion/POI/steps/warnings/login/error/snackbar、PopupWindow/列表、全部触摸/reach、强状态和受控长名称/256字备注窗口仍缺。补指定缺口，避免重复已审阅原图。 |
| T6 | 主机地板与原回归已有证据；012七站12POI和SDK详情局部、stay0离线Room13/0真实限定对照已通过。 | UI三入口/排序/三模式/建议采用撤销/保存/非0停留跨端冷离线、独立A5过滤顺序事实、A6六条/≥10min同点不重/关闭有效位置零/返回不补额度、播放音频/提醒/字号交错链路。 |
| T7 | 012APK身份/签名/20音频/2SO及安装同SHA已有记录；53pre-G5原件可靠。 | 当前source-delta过期；刷新、只读预检与来源/link/status一致性；正常回原账号/原G4执行Room与精确原font/theme/权限/端口/自身进程恢复。临时网络恢复已通过，不能写成最终原状态全恢复。 |

## G5-01–14 完成矩阵

`acceptance.md:18`当前统一写“G5-01至14状态暂未关闭”。以下区分已可据证据确认的主机项与仍需要新设备补证的项，避免把所有14项重新做一遍。

| 编号 | 实质状态 | 尚需闭合的最小证据 |
| --- | --- | --- |
| G5-01 | T0已有可追溯完成证据；53原件当前SHA通过 | 最终矩阵引用handoff/安全目录/基线及当前128登记，不重复T0。 |
| G5-02 | 12值/161角色/真实主页面px证据已有 | 映射与正文下限可引用通过记录；其余动态覆盖分别留G5-05，不把角色扫描当全UI完成。 |
| G5-03 | 14偏好/会话测试及当前/安装持久字节已有；实际全组尚未归并 | 显式关联冷启动/切账号的当前档保持、缺失/损坏→标准的已注册测试与当前新包设置证据。没有证据的组合保持未验证。 |
| G5-04 | 四站core35/0仅有限强度，明确fullG504=false | 非空preview/已选POI/滚动/光标/相机跟随/播放器/已提示集合与六条额度共同换档；记录同PID/Map/Marker/Polyline及业务/prefs/准确区间请求前后。 |
| G5-05 | 静态9布局/161角色、主页面、八族窗口可见矩阵部分通过 | 当前012 Snackbar生命周期/关闭字号、EditText error PopupWindow/框架列表、其他关键窗口三档与极值浅深；隐藏/后来新建/复用item。 |
| G5-06 | 资源/字形/刷新逻辑与四站map对象稳定部分通过 | 实际自有Canvas/Marker字号/系统配置/主题、位图尺寸/cache失效及现有图标刷新；地图/route/context/预算不变。API34+未测作为限制保留。 |
| G5-07 | 45资源对比和大量可见像素通过 | 未捕获动态弹窗、提醒与自绘地图字的实际浅深组合；普通字4.5:1、大字/有义图标3:1及例外登记。 |
| G5-08 | 主壳/八窗口大档2.0、手动44/输入66限定通过 | 长名称/完整256字备注/步骤/金额日期/播放与提醒共存、受控高度其他窗口全部操作可达，不能以取消父草稿当非0停留已保存。 |
| G5-09 | 固有控件及八窗口正常关闭已测 | 全内容滚动到底后真实hitRect宽高≥48dp且祖先无裁剪、不重叠；SDK点选/外滚动/返回实际操作。 |
| G5-10 | 样式/骨架/短过渡主机实现已有 | Android首次/刷新保留/空/失败/超时/生成保存采用忙态不重复，实际切档仍状态正确；与T6 UI链路一起补证。 |
| G5-11 | Web范围已有完整分层证据：最新paired146/0、9源当前保持、真实200%1366/DPR1→683/DPR2；special132与174回归来源当前匹配 | 引用`browser/resume-web-contrast-paired-002/result.json`，旧102只保留历史；可文档闭项，无需添加Web三档或新主题、无需重跑。 |
| G5-12 | 尚未完成 | 完整同012 A1–A8链路及旧数据/proof/幂等/模式/POI/提醒交错证据。 |
| G5-13 | 主机地板已有：431/72/342/440(52fresh)/461，browser97+37与新套件分层 | 引用注册与原414名称保留；最新461是合成未配导出，旧010带两Web导出461单列。不能相加，不能写成012实际Room链路。 |
| G5-14 | APK已绑定，完整交付未满足 | 完整T5/T6和获准替代范围、当前最终清单/只读回退、原状态恢复及文档一致；确认无产品输入变化后012可作为最终包，不因文档变更强制重建。 |

## A1–A8 未闭范围

以下与 `acceptance.md:9`–`:16`逐行对照；历史仍保留其原范围。

| A项 | 当前012/主机已证明 | 最短剩余 |
| --- | --- | --- |
| A1 | Web13/23/8及手动坐标局部实际输入 | Android地图长按/搜索/我的位置分别三角色，增删拖拽/可访问上下排序；独立预期与提交坐标/来源/角色/次序一致；权限/生命周期实际范围。 |
| A2 | 当前Web/HTTP37闭环；历史G4完成 | 012 AUTO无建议/0–3有理由、逐个移除/全部忽略/预览采用撤销与字号交错，条件/路线/保存无未接受残留。 |
| A3 | 既有Web锚点/采用撤销及独立validator回归 | 012 MIXED W1/W2顺序与独立预期一致，乱序拒绝与理由、改字号后保留锁定事实；可引用注册validator非法方案证据并结合实际新包。 |
| A4 | 012实际全断网/桌面冷启动/七站stay0，13快照/8状态/0progress不变、schema4/ver4、coords/order/source/verified匹配，网络已恢复 | UI创建库外端点/途经点且明确非0停留，应用生成保存→Web/Android读取→实际Room与冷离线，逐字段对照/未核验/旧版本隔离及白名单。 |
| A5 | 历史真实七站16/6/3；012实际列表1–12/SDK7站12POI6Polyline/详情三窗口；24around跨4ctx各6/实际3、两次显式到期refreshintent | 用同七站fixture独立核查≥8有效、沿线排序/100m/同名或30m/锚点活动排除/每类8总20、coverage/故障提示/详情字段；同ctx字号不恢复预算。供应商逻辑未变不重刷真实外部API。 |
| A6 | 历史G4真实App生产受控六条/10min/关闭/返回已完成，012该范围not-run | 同012生产前台位置/实际提示执行一次游览，切字号交错同点一次、至少10min再接近不重、第六条/第七抑制、关闭有效位置0、重开返回不补，播放器/进度/地图共存。 |
| A7 | 当前主/窗可见机器与原图union部分通过，manual44/input66/core35 | 完整T5缺口同上；许可已覆盖模拟器与受控键盘，但未执行内容不能因许可关闭。 |
| A8 | 当前Node/Web431/72/342、standard440/52fresh/原414完整，最新合成JVM461，旧带导出461分列 | 最终source/恢复/link/身份与最终设备SHA完整；只对新产品变更才要求对应相关重测。 |

## 当前交付清单是明确未闭项

只读读取 `delivery/source-delta.json`：`generatedAt=2026-11-11T03:13:24.452Z`、117个files、118个registeredOriginals。本审计对其中117个当前路径逐SHA核对，**21项不同**、0缺失。当前before已增至128登记（53原件/75原不存在），且53原件全部匹配。这是后续012修复与主文档更新后清单未刷新，不是原件损坏。当前不能宣称最终只读rollback通过；恢复脚本对此应拒绝。

21个过期SHA路径：

```text
dev/askway-android/app/src/main/java/com/askway/app/MainActivity.kt
dev/askway-android/app/src/main/java/com/askway/app/planning/RouteStopEditorDialog.kt
dev/askway-android/app/src/main/res/layout/fragment_account.xml
dev/askway-android/app/src/main/res/layout/fragment_planning.xml
dev/askway-android/app/src/main/res/layout/fragment_trip_detail.xml
dev/askway-web/src/features/itinerary/ItineraryPanel.tsx
dev/askway-web/src/features/itinerary/PlanComparison.tsx
dev/askway-web/src/features/itinerary/Timeline.tsx
dev/askway-web/src/styles/index.css
dev/README.md
dev/scripts/verify-workspace.mjs
dev/docs/typography-polish-2026-11-10/contract.md
dev/docs/typography-polish-2026-11-10/ui-inventory.json
dev/docs/typography-polish-2026-11-10/progress.md
dev/docs/typography-polish-2026-11-10/REPORT.md
dev/docs/typography-polish-2026-11-10/acceptance.md
dev/docs/typography-polish-2026-11-10/delivery/summary.json
dev/askway-android/app/src/main/java/com/askway/app/ui/typography/AppTypography.kt
dev/askway-android/app/src/debug/java/com/askway/app/testing/G5TypographyInspection.kt
dev/scripts/verify-typography-colors.mjs
dev/交付/AskWay-0.4.2-typography-polish/说明.md
```

最终设备工作完毕、主文档最新状态统一之后，Root可按已有授权在Git根先运行 `node dev/scripts/finalize-typography-polish.mjs`，再 `node dev/scripts/verify-g5-rollback.mjs`；不要加`--apply`，不要从G4/HEAD覆盖。本审计未运行这两条命令。新报告目录属于保留证据，不注册成需删除的产品路径。

另有状态字段容易误读：summary `automated.current.jvmEvidence`指向旧010461，但 `jvmEvidenceScopes.latest`正确分列了当前012合成461与旧带Web导出461；`automated.deviceFixes.fullRegressionAfterLatestFixes=pending`仍是旧字段。ui-inventory `resumeStaticReview.open`保留static01/02历史风险，specialWindows.current012明确新包瞬态Snackbar/error仍待、日期时间当前64窗可见已复验。最终统一最新入口，保留历史上下文，不能把旧open当未修产品结论，也不能把旧green当012完整验收。

续接更正：Root传达独立来源核对发现旧`browser/web-contrast-focus-004`102项有3源变化。本审计随后只读解析了`browser/resume-web-contrast-paired-002/result.json`，确认146 checks、0失败、passed=true，scope为真实生产组件/CSS、合成上游、不称SDK或Android业务验收。按已独立核对的9源当前保持、真实200%1366/DPR1→683/DPR2，以及special132/回归174源当前匹配，T4/G5-11采用最新146；旧102不作为当前通过。

## 最短连续推进顺序

1. 继续同一012载荷的获准实际App工作。先用现有七站12POI/详情与后端fixture做独立A5过滤/顺序/事实审计，再在该非空地图上做小→大→标准、主题/系统字体的自有文字/cache与选中对象/相机/预算不变。
2. 一条真实UI链覆盖三入口/排序、非0停留和長文本、三模式/建议预览采用撤销、保存/跨端/实际Room/冷离线。将遗漏关键窗口/PopupWindow/Snackbar及400/320dp长名称/256字备注、全内容滚动与实际48dp测量穿插进去，补其三档和极值浅深组合。
3. 同次游览进行A6实际生产受控移动与播放器/提醒共存，记录六条/第七条抑制/≥10min同点不重/关闭有效位置零/返回不补，并切字号后继续，关闭G5-04/08/12所需强状态。
4. 正常恢复原服务/账号/G4执行Room与font/theme/权限，解除本次端口、关闭已核实自身进程并核对准确原事实；保留完整原件/历史失败/拒删资料。网络恢复已完成，不重复无必要开关。
5. 汇总T0–T7/G5-01–14/A1–A8证据，统一README/报告/summary，刷新source-delta并只读rollback/链接/当前SHA核验。产品未变则沿用已通过测试/012构建；有实际产品修复才补其相关测试和同身份新包证据。全部满足后才标Goal/fullUpgrade complete。
