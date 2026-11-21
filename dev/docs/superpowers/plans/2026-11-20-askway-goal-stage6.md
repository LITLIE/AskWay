# AskWay G6 Goal 文本：可复现交付与受控演示

复制下面完整正文设置为新 Goal。原 G1–G5 已结束；本 G6 是新的交付阶段，不重新开启 G5。本文件只是规划文本，本轮没有创建或启动应用 Goal。

```text
在当前 AskWay 已完成的 G1–G5 与019验收包基础上，执行 G6「可复现交付与受控演示」，完成工作区内独立源码复现、当前接手入口、隔离HTTP演示和本地评审/试用资料。不要只交计划，完成所有已授权的本地实施、验证、报告与可审阅交付后再结束本Goal。

工作区根：D:\AAA大三上\软件工程
Git根：D:\AAA大三上\软件工程\问途立项
三端工程分别位于Git根下dev/askway-server、dev/askway-web、dev/askway-android；不存在dev/package.json。

开工前完整阅读：
1. D:\AAA大三上\软件工程\问途立项\HANDOFF.md
2. D:\AAA大三上\软件工程\问途立项\CONTRIBUTING.md
3. D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\delivery\goal-completion.json
4. D:\AAA大三上\软件工程\问途立项\dev\docs\superpowers\specs\2026-11-20-askway-g6-design.md
5. D:\AAA大三上\软件工程\问途立项\dev\docs\superpowers\plans\2026-11-20-askway-g6-plan.md
6. D:\AAA大三上\软件工程\问途立项\dev\docs\superpowers\plans\2026-11-20-askway-g6-readiness.json
7. D:\AAA大三上\软件工程\问途立项\dev\docs\git-handoff-2026-11-20\verification\summary.json

遵循G6实施指南T0–T7及设计中的G6-01–14验收要求。按真实文件和当前状态执行，不把本轮静态核查当永久状态。默认逐项推进，独立审查可只读并行；持续写进展，不反复询问是否继续，不自行新增无关业务、设备矩阵、发布或部署任务。

已确认基线：分支feat/mobile-ui-0.4.1，规划核查HEAD cfb0f8e6d996693a888734904e5199e9eeaff5d3，前一ae32599已保存G1–G5。规划前工作树干净，本轮规划文件可能尚未提交；开工必须核对实际HEAD和工作区，保留全部已有改动。不能从fa29d3f、pre-G5或干净main重新开始而丢失当前成果。CONTRIBUTING的一般main流程不得覆盖本次明确的G1–G5接手基线，集成决定留人工评审。

G5已按用户“直接标记G5完成即可”的明确指示关闭，status/goalStatus=complete、goalComplete=true、fullUpgrade=true、remaining=[]，019三批人工补验均通过。完整A7定量、像素/hitRect、额外SDK、临时资源机器读回及物理GPS/触屏、API34+、instrumentation、真实IME、新设备APK SHA读回等限制保持真实；这些不重新成为G5或G6完成前置条件。不要修改旧记录来声称未跑项通过，也不要重新启动G5。

当前019与accepted均48,072,155字节，SHA256 a57afd7cad6792074192d7b20a29fa35b9579625bc6554257a311710ab8735a3；包名com.askway.app，Android0.4.2/code7，minSdk24/targetSdk34。规划核查195个G5清单文件及193个019构建输入全部匹配；开始与结束重新核对。server/Web package与health版本0.4.0是既有事实，不统一改版本规则。不同Key/签名环境重建不保证019二进制SHA或原签名覆盖能力。

最新11/20归档为服务端431、规则72、Web342、Android标准483/56 suites、独立JVM504；23主机入口通过，newDeviceTests=false。G6主机脚本改动需要新的实际执行，核心回归不低于431/72/342。Android业务、构建输入和资源不变时483/504沿用归档并明确标注，不相加、不冒称G6新执行或新设备验收。只有新改动/失败/真实疑点才扩大相关测试范围。

T0：冻结实际HEAD、G5完成决定、019、清单与当前改动；仅为G6允许路径建立工作区原件/写入登记。仅读已有Node22、PowerShell和两个工程依赖，记录位置、大小、lock SHA、空间与缺项。创建dev/docs/reproducible-delivery-2026-11-20/的contract/progress/baseline，明确新执行、归档、人工和未执行状态。

T1：统一根README、HANDOFF、dev/README和dev/组员共创指南当前入口，修旧取包/旧计数/旧试用位置。新手默认演示必须先设置工作区内DB_PATH、local provider、空外部Key和临时环境，选择已有Node22、构建server/Web，再显式-NodePath启动；不能把未设置DB_PATH的业务库启动称为隔离演示。复用HANDOFF当前事实，旧报告/PID/候选/未完成只保留历史范围。不要默认release构建或复制原签名密钥。

T2：按指南新增小型dev/scripts/workspace-paths.mjs及测试，统一assertWorkspaceTarget和resolveWorkspaceLayout。适配verify-workspace、build-all、verify-local-workflow、verification-paths测试与start-local.ps1；新增ASKWAY_WORKSPACE_ROOT/ASKWAY_RUN_NAME和PowerShell-WorkspaceRoot/-TemporaryRoot，保留已有NodePath/ASKWAY_PWSH/EVIDENCE输入。G6临时名合法，G3–G5旧保护保留。Node缺失/非22、越界/穿越/跨盘、junction/符号链接、旧证据复用均在相关写入前拒绝；测试真实校验/CLI，不删负例。mkdir与cleanup前复核精确目标和祖先。

T3：在工作区.agent_tmp/askway-g6/内用git archive建立新的源码副本，覆盖仅限审查过的G6文件并逐项登记SHA；复制已有server/Web node_modules的普通文件，不用junction，不借原dist/build/业务库/密钥/设备偏好/原始响应。明确记录“基线HEAD + G6覆盖 + 本机已有依赖”，不声称fresh npm ci或另一台新机器。全部环境/缓存/临时区明确指向当前授权工作区。

T4：在副本新构建server/Web并运行主机验证；使用新的runName和证据目录。复用verify-local-workflow的requireFreePort/launch/waitUntilReady/request/stopChildren，保持3000/5173；端口占用时报错，不结束或误用旧服务。先设置DB_PATH、MAP_PROVIDER=local、空外部Key和隔离环境再import/getDb，使用新临时SQLite与测试账号。保留原注册/生成/保存/review/重复保存，再用dev/fixtures/route-stops.json的web-two验证四锚点、两途经、15分钟停留、MANUAL/AUTO/MIXED、保存与重读事实/幂等。AUTO合法0建议不强造内容。Token仅内存，不打印坐标串/凭据/完整响应。finally仅关闭自己创建的进程树、确认退出并清理自己scratch，失败如实记录。归档实际退出码、计数、来源与cleanup结果。

T5：完成可直接使用的DEMO.md、TRIAL-FEEDBACK.md、TROUBLESHOOTING.md，覆盖10分钟三端演示顺序、隔离数据准备、地图/在线失败降级、工具缺失与端口占用。每一步有前置条件、预期可见结果和恢复动作，并区分本次HTTP执行、旧019验收或仅准备。新的浏览器/Android/物理演示未跑写READY/NOT RUN，不填PASS；本Goal不要求重新安装设备或扩充物理矩阵。试用反馈未收到不能冒填，等待未来试用者不是完成门槛。

T6：取得最终脚本相关测试与副本主机/HTTP证据；脚本修改后先显式同步副本、更新overlay manifest、核对原脚本/副本/本次执行证据SHA一致，再以新runName复验受影响项。实际核对019/accepted、193输入与G6源码清单。生成delivery/artifacts.json、source-delta.json和仅撤G6rollback.md，记录原件及G6写后SHA。入口文档等195旧清单中的预期G6变化由新清单解释，不能改写G5历史SHA。artifact只引用真实019 debug，不调用旧debug/release双包package-delivery脚本混入旧包，不需要复制大APK。准备review/PR-DRAFT.md本地审阅稿，说明问题、结果、验证、来源范围、Android归档与恢复；人工PR评审/合main/发布状态如实保留。

T7：逐条完成G6-01–14、REPORT/acceptance/progress/delivery/summary和当前入口；最后核对来源、实际结果标签、JSON、链接、差异与未允许变动。确认本次进程收尾、进程级环境恢复、工作区临时路径清理安全。保留G6原件与必要诊断，不执行旧G5 rollback --apply、不整体revert ae32599。只有T0–T7与所有必要验收都满足、独立复现有新证据、本地交付可审阅时才将当前G6 Goal标记complete；若本聊天没有应用Goal，只记录文档状态，不新建/改写其他Goal或聊天。

文件系统严格遵守当前用户AGENTS.md：所有创建/修改/删除/生成缓存/临时文件默认仅在D:\AAA大三上\软件工程内，工作区外只读；禁止写Windows/Program Files/ProgramData/AppData、系统TEMP/TMP、注册表、系统环境变量、全局配置、系统服务或计划任务。临时优先.agent_tmp/askway-g6，缓存优先.agent_cache/askway-g6，任务结束按owned清单清理。不要复用G1–G5原件或拒删目录。

仅使用已有依赖和工具，不默认执行npm/pip/Gradle在线下载或SDK安装。某命令/工具可能写工作区外时，必须先停依赖动作，按AGENTS.md第5条列具体命令、将写路径、必要原因、预计大小/时长、清理方法并取得明确许可。已明确授权的同一操作不重复询问，不扩大载荷或范围。无许可不执行，继续能独立完成的工作并记录恢复入口；发现工作区外写入立即报告，不擅自删除或修改外部文件。

保护GCJ02、库外未核验提示、用户选择事实、路线顺序、五种交通方式、几何FULL/PARTIAL/NONE与缺口、单次补拉、推荐预览采用撤销、定位前台范围、POI六次/三并发额度、提醒去重与上限、字号/音频/离线等G1–G5成果；不得改proof/幂等/归属/迁移/签名/版本规则。高德原始字段、完整URL、轨迹、Token、密码、私有配置、DB、签名密钥与旧原始设备证据不进共享资料或Git。2026-11-21用户另已明确授权把019/accepted及当前交付目录全部产物push到feat/mobile-ui-0.4.1，这些原有APK可直接从Git取得；保留原SHA和历史身份，不默认发布G6未来新包。

本Goal授权必要的工作区内可逆实施和本地结果准备，不自动授权commit/push、创建/发送PR、合main、部署、发布、外部分发、消息发送、安装新APK或改设备设置。需要这些后续动作时先完成具体可审阅本地结果，再按明确范围请求授权；不要把等待未来人工PR、部署或物理专项当成本Goal关闭条件。不要为省预算、剩余必要项或只完成前半段标记complete；阻塞状态遵循当前Goal工具的重复阻塞规则。

最终给出G6完成结果、实际复现证据与演示/反馈/评审资料路径、仅撤G6恢复入口，以及保留的归档/未执行范围。提出人工团队评审、实地专项或部署的可选后续，结束于G6，不自动执行下一阶段。
```
