# FD 收尾补充

本补充与 REPORT.md/manifest.json 同时阅读；它保留先封报告里的 cleanupPending 时间点，并记录后续实际收尾，不改写原证据。

专用ADB清理12calls全部exit0。精确移除 tcp52925→52925、tcp52926→52926、tcp52281→58470 与 tcp65072→jdwp12180，实际after reverse/forward=[]。只读原C adbkey/pub与WS副本hash一致；PID4120及65071 listener停止后不存在，VM2572/4204保持运行，原AskWay PID12180在停止专用ADB前仍运行。没有force-stop应用、清应用数据、卸载、VM重启、hosttab/global5037、目录删除。没有本操作员创建ui temp文件的ownership证明，未删该旧文件。Root自己的三台host服务由Root另行停止。

九冻结源码、十六保护文件及FD APK当前hash一致；66个初始镜像源/证据原本与副本SHA均再次匹配。post-cleanup-001补充镜像保存收尾helper/receipt。所有source/旧helper/私有expected/DB-WAL-SHM/profile/cache/旧失败保留。

原V1正常UI恢复已完成，actual device canonical origin/user/scope一致；Room011原四G1facts/executionV1一致，八个owned snapshot完整行和其它scope均不变。冷恢复严格使用下面生产UI→Room009→compound审阅链，完整字段以独立preApply事实为expected；不从SQL/server反推expected，不把副本分析自身当生产decode。

1. [PRIVATE independent actual preApply G1 expected; no facts copied to public closure](D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\draft-capture-fd955-001\fd-four-before-apply-001.expected.private.json) — SHA256 a078c23cc5339b2509e016fe551d20763376087f9b18edb59abc25bbb4d200b9
2. [Actual Dex57/code0 capture complete47ms before resume](D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\draft-capture-fd955-001\fd-four-before-apply-001.status.jsonl) — SHA256 09cbf7159e86bb245e65862d46d27c854b3e1c608878ddd4b3792b3e8f88d008
3. [Root independent actual raw/API selectedG1 fivefacts compare](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\verification\native-four-ui-facts-independent-001\result.json) — SHA256 70467457b6b61f11ac06dc7b697051248472c125a998d02efed63b457a1b7ea2
4. [Root raw/API/whitelist detailed scope](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\verification\native-four-ui-facts-independent-001\report.md) — SHA256 cc945f9fea408265c2b1382ca82791c23d4ca17b9a7c29e96b2e27f3a892aeef
5. [Actual copied Room007 fiveG1facts/executionV2 canonical device scope](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\room-checks\fd-four-v2-execution-device-scope-002\result.json) — SHA256 7f43a6909b9d1464ef7f7a1fd47a9432ab22ceae8cec33b190fe0d0d78bb3fbd
6. [Actual offline fresh-process production Detail UI; five expected names present](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\mumu\fd-four-cold-v2-detail-production-ui-063\run.json) — SHA256 626b89a969360f398abdc325dbb767559628fd0bac9a7add681e8f77ab875a6c
7. [Actual post-production-cold Room DB/WAL/SHM capture](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\mumu\fd-four-after-production-cold-room-009\result.json) — SHA256 018bdda8c7ab854d5d1a4c2c205738dbf4394cbaecc4aceb1f07b4174b5d6b48
8. [Room009 exact fiveG1facts/executionV2; inspector itself does not run production decode](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\room-checks\fd-four-v2-after-production-cold-003\result.json) — SHA256 07af47ff99dd3f7fe5825a0bfae9266b0fd683297c038bdd05b3cd6a4f61ed4a
9. [Independent reviewer production cold compound scope](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\verification\review\native-cold-compound-evidence-001.md) — SHA256 7c8dbee80f1cae266c03bf1f80f1fd78d7e36dd6bcc6a13b8c6b50bc4696e030
10. [Five cold UI names5/5 + network refusal + source path binding; full cold DTO not read](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\mumu\fd-firstframe-001\cold-compound-proof.json) — SHA256 a4fdd8f0d985eff4b3176b624bd162ab277907e9c8874a6f0f4e29f0035df37e
11. [Normal original-login/historyV1/open confirmation actual production UI](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\mumu\fd-original-v1-returned-production-ui-078\run.json) — SHA256 5ff54f6c986be1cb4df75671968ae7c1d2c38a099774733a4cf69b364cce7b4c
12. [Actual final Room011 capture](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\mumu\fd-after-original-v1-restored-room-011\result.json) — SHA256 3f1cab787cf3ab4cdfc082a4e2ab94c34187de533ab77367545d32d9728a9827
13. [Room011 original fourfacts/executionV1 expected match](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\room-checks\fd-original-v1-restored-execution-004\result.json) — SHA256 7a5a6ea367e4962a654a0e99caeed2d6b3f3a3b05f4dff5f21fcf12f233b8bdc
14. [Actual original canonical device origin/user/scope match; only booleans logged](D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\fd-firstframe-001\original-current-scope-001\result.json) — SHA256 5ca66a8f59837a9e8858be2a03661eab950f1d15a8762a9d475f28c430bec9db
15. [Eight owned payload rows/other scopes/exec progress unchanged; V1 intentional pointer restoration](D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\fd-firstframe-001\original-v1-room-protection-001\result.json) — SHA256 ea82c99159d810a83fa3b24de3179bfdf086275c7314992a05f2aef253c47a8c
16. [Exact own reverse/forward removed and dedicated65071 server stopped; App/VM/data retained](D:\AAA大三上\软件工程\问途立项\dev\docs\along-route-poi-2026-11-06\device\mumu\fd-own-device-cleanup-001\result.json) — SHA256 558431644d1af2910314cfae461463637b0c2c9d0195e82c467691f24840463d

仍保留的范围限制写入 closure-result.json；本操作员没有调用Goalcomplete，最终验收逐case由Root统一审核。
