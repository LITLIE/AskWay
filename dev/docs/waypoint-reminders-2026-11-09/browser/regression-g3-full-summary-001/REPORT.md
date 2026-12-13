原 G3 的两组完整浏览器回归已在当前冻结的 Web 源码与 server dist 上重新执行，各自 17/17，失败、跳过和 pageerror 均为 0。它们复用原 11 项核心断言及归档的 6 项刷新意图断言；名称与顺序逐项一致，没有把 Root 之前两次 11 项观察累加为 17。

| 范围 | 实际结果 | 新证据 |
| --- | ---: | --- |
| 受控 SDK，真实生产 UI/API | 17/17 | dev/docs/waypoint-reminders-2026-11-09/browser/regression-g3-full-002/g3/command-run.json |
| 官方 AMap SDK，软件 WebGL | 17/17 | dev/docs/waypoint-reminders-2026-11-09/browser/regression-g3-full-003/g3real/command-run.json |

执行命令：

- node dev/scripts/verify-g3-full-browser-regression.mjs g3 regression-g3-full-002
- node dev/scripts/verify-g3-full-browser-regression.mjs g3real regression-g3-full-003

受控组实际耗时 14.21 秒；官方组 44.34 秒。每组运行前后核对 179 个源文件、编译文件与入口文件 SHA，全部一致；归档入口本身及原 verifier 的 SHA 与原 delivery ledger 相同。当前再核对的 178 个产品/归档文件也全部相同，唯一排除的是为官方路径引号修复而更新的新包装器自身。

官方组真实 SDK 转发观察器、SDK complete 和 SwiftShader WebGL 均被运行结果确认。地图线路、POI 与浏览器位置仍使用原受控数据；此记录不代表物理 GPS 或物理设备验收。官方数据域有部分请求失败，按原结果的域名计数保留，没有把行为通过写成全部瓦片成功。两组各发生 18 次受控 around，分属 3 次独立生成，实际并发最多 3。

所有数据库、profile、TEMP/TMP、APPDATA/LOCALAPPDATA、Vite 与浏览器缓存都在工作区的新唯一 G4 runtime 下。现存外部 Playwright/Chromium 只读使用，没有安装或下载。原脚本 finally 完成浏览器、Vite、API、SQLite 收尾；额外只读进程检查发现两个 run 名下的 Node/Chrome 进程为 0。新 runtime/cache/数据库保留供审查，路径与大小见 process-cleanup.json。原产品、server limiter、旧启动器及旧证据没有修改。
