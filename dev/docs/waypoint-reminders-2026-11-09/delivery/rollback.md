# 仅撤G4的精确回退

完整原件在工作区根 .agent_tmp/askway-g4/before/originals.json 及其files/中，冻结的是G4之前真实G1–G3未提交字节，不能用HEAD替代。新增路径逐项登记；历史未跟踪证据与被拒删目录保留。

只读演练：在Git根执行 `node dev/scripts/verify-g4-rollback.mjs`。检查全部原件SHA、当前清单SHA、登记路径、链接/junction、重复/越界/未登记文件；固定清单自文件仅排除递归自哈希，输出manifestSha256。先运行 `node dev/scripts/finalize-waypoint-reminders.mjs` 刷新登记清单，再做只读预检。

本任务没有执行回退。仅用户明确要求撤销时才执行 `node dev/scripts/verify-g4-rollback.mjs --apply`；它完整预检后恢复登记原件、仅删除登记G4新增文件，不reset/clean、不递归删目录。后续编辑导致SHA差异时预检拒绝；应先审查差异，不强制覆盖。

设备恢复：保留旧fd955 APK与当前应用/账号/Room；必要时经具体许可用原签名旧包覆盖安装，不pm clear、不删除MuMu镜像。源码回退和设备回退分别审查。
