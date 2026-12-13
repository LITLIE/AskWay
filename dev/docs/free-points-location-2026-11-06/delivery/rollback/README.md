# 只撤销 G2，保留实际 G1

G1成果尚未提交，HEAD `fa29d3f6969dee739b122a0e6f45a87a3f1dc061` 不包含完整G1。不要 `reset/clean`、切main、按HEAD覆盖文件或整文件 `git restore`。

修改前819个原件、路径/哈希清单、staged/unstaged二进制patch和原G1 APK位于 `D:\AAA大三上\软件工程\.agent_tmp\askway-g2\before\`。本阶段最后文件清单与恢复脚本位于 `.agent_tmp\askway-g2\rollback\`，保留在Git根以外，撤销G2文档后仍可使用。所有原件已重新逐哈希核验，69个G1归档源码匹配。

默认运行以下命令只预检，不修改文件。使用已有PowerShell7，先将TEMP/TMP和PSModuleAnalysisCachePath设到工作区，过程不写用户目录：

```powershell
$taskRecovery='D:\AAA大三上\软件工程\.agent_tmp\askway-g2\rollback'
$env:TEMP=$taskRecovery
$env:TMP=$taskRecovery
$env:PSModuleAnalysisCachePath=Join-Path $taskRecovery 'ps-module-analysis.cache'
& 'C:\Users\wzc\.cache\codex-runtimes\codex-primary-runtime\dependencies\native\powershell\pwsh.exe' -NoProfile -File (Join-Path $taskRecovery 'restore-g1.ps1')
```

本轮实际预检结果保存在该目录 `dry-run/run.json` 与 `dry-run/command.log`。最终 `manifest.json` 包含精确路径、G1 before/本轮 after SHA-256和原件路径。确认要撤销本阶段时，在同一命令末尾加 `-Apply`，按清单恢复原件并移除本阶段新增的精确文件。脚本本轮没有执行Apply。

2026-11-06对话续接补齐真实Web SDK8组及重新回归后，清单再次冻结，旧manifest按内容哈希保存到同目录 `history/`，新预检记录使用 `resume-dry-run/run.json` 与 `resume-dry-run/command.log`。旧证据不覆盖，仍仅默认预检；本次未执行Apply。收尾前11份文档/汇总/校验脚本原件另存工作区 `.agent_tmp/askway-g2/resume-before/`，不会覆盖G1 before-image。

恢复前逐项核对所有当前文件/原件哈希、工作区路径和reparse边界，并检查Git staged diff未变。发生后续编辑时停止，不覆盖；已恢复到原件哈希的路径可幂等跳过，便于恢复中断后续跑。Git index保持原样；最初存在但未跟踪的G1材料仍按原件保留。

本轮新debug构建输出会恢复为 `before/g1-app-debug.apk` 的实际G1包（SHA-256 `fb14455cc3ddca0e20504abf905f6ea302699fe5fab54e85d664e329ae53e911`）；新G2交付APK仅按已核对精确路径移除。不会自动给设备安装旧包或清数据。其他构建缓存属于可重建产物，恢复资料、隔离测试库和旧被拒绝清理目录继续保留。

没有递归删除/移动，没有reset/clean/checkout/restore，没有提交/推送或数据库回滚。原业务库、Room迁移、proof/幂等、账号归属、签名及包名/版本规则不变。恢复前若已开始G3或其他修改，先分离这些编辑；不能直接覆盖到G1。
