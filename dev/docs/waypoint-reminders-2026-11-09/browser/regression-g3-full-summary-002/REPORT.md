原 G3 完整两组已分别在同一最终新包装器和当前冻结产品上完成独立 CLI 运行，各 17/17，exit 0；失败、跳过及 pageerror 均为 0。

| 组 | 实际结果 | 耗时 |
| --- | ---: | ---: |
| 受控 SDK，生产 UI/API | 17/17 | 14.27 秒 |
| 官方 AMap SDK，SwiftShader WebGL | 17/17 | 44.34 秒 |

实际命令：

- node dev/scripts/verify-g3-full-browser-regression.mjs g3 regression-g3-full-004
- node dev/scripts/verify-g3-full-browser-regression.mjs g3real regression-g3-full-003

每组 17 个检查的名称、顺序与归档 ledger 完全一致：原 verifier 的 11 项业务/UI 断言，加归档启动器原有 6 项刷新意图断言。没有用 Root 先前两次 11 项额外观察拼出 17。原 verifier SHA 为 4bc104999a26e251b44b4f63f79c3f80ed1cf99b50e33b967d1c00677c5d5f1f，归档启动器为 b1bea5f08d9b2d9c6bd0c59338936f15230ea8044d381dbe599b25459cba1d07 与 3bebf44e2d1c9f12c46e10b4d3c00db020729959f13ee5527283f4bf80134fd1，均未修改。

只新建了路径包装器，内存适配严格 G4 evidence 根及新 workspace runtime 根；原断言和 server limiter 没有改变。两次独立运行绑定同一最终 wrapper SHA，并分别验证 179 个 Web/src、server/dist、原 verifier/启动器与包装器文件，首尾及当前 SHA 全匹配。此前 001 和 002 官方部分的包装/句法失败记录，以及 002 受控已通过记录均保留。

官方组实际 SDK complete、转发观察器和软件 WebGL 均确认。已直接查看官方 classified-map：真实底图道路文字、受控蓝线路和四类标记可见；这不代表真实路线、GPS或物理设备。供应商数据域部分请求失败仍按原结果保留。两组各 18 次受控 around 分属 3 次独立生成，并发最多 3。

原 finally 已关闭 context、Vite、API 和 SQLite，两个 child 均退出；最终只读进程检查按 003/004 run 名匹配的 Node/Chrome 数量为 0。新缓存、profile 与数据库仅在 .agent_tmp/askway-g4/browser-regression 内保留供审查，见 process-cleanup.json。没有安装、下载、工作区外 profile 写入或修改旧证据。
