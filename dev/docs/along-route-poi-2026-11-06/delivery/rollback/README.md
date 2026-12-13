# 只撤销 G3 的精确回退

恢复基底为开工时实际未提交的 G1/G2，非 HEAD。完整原件和新增路径不存在记录位于工作区 `.agent_tmp/askway-g3/before/`，不能作为缓存删除。

`rollback-g3.ps1` 默认只读预检，检查当前分支/HEAD、全部 staged entries、每个精确 G3 文件最终 SHA-256 与原件 SHA-256。后续编辑、暂存变化、缺失原件、链接/目录联接都会停止。预检无文件写入；本阶段不会执行 `-Apply`。

```powershell
pwsh -NoProfile -File 'D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\delivery\rollback\rollback-g3.ps1'
```

用户明确决定撤销并审阅 `source-delta.json` 后，才自行增加 `-Apply`。它恢复注册的已有文件完整原件，并只删除注册为 G3 新建的精确文件；不会递归删除目录、改 Git index、reset/clean、切 main、删除原材料或 G1/G2 恢复目录。

生成的基线、验证、浏览器、设备证据和此恢复工具保留供审查。未注册为源码回退对象的生成证据不会被当作垃圾清理，已被拒绝清理的历史目录也不触碰。APK 覆盖安装的设备恢复是另一次需明确授权的操作，不包含在源码回退脚本中。
