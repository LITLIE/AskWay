# G0/G1 执行进度

T0–T4已通过，文档和证据收口；Goal完成状态由最终审计后更新。工作区D:\AAA大三上\软件工程，Git根问途立项，工程dev。

当前feat/mobile-ui-0.4.1，HEAD fa29d3f6969dee739b122a0e6f45a87a3f1dc061。Android0.4.2/7/com.askway.app、原签名保留；server/Web0.4.0不统一改版。初始tracked无差异；原未跟踪材料和route-audit恢复资料保留。未提交/推送/合并/发布。

- [x] T0：本日基线273/72/120/149/164全通过，baseline保留时间/退出码，DB先隔离后import；contract固定指南3节。
- [x] T1：三端字段、草稿/旧字段同步、默认MANUAL、有序身份、追加迁移、严格坐标及共同fixture；旧DDL旧账号/版本/JSON保留，codec旧schema兼容。
- [x] T2：锚点区间、多活动/交通、停留、纯锚点、全程预算/deadline与独立顺序/连续性校验；5项server评审问题修复复核通过。
- [x] T3：库外保存/proof/幂等/丢响应/越权/白名单；最新真实Web V2进入生产Android DTO、仓储、codec/cache恢复；Gson坐标缺口修复通过。
- [x] T4：Web13项真实交互、旧浏览器19项通过；V1两活动五段→比较采用→纯锚点V2三段保存/刷新重读；全回归337/72/166/173/188、APK/签名身份通过，REPORT/acceptance/README齐备。

证据：evidence/summary.json；final-node/verification.json；standard173（0失败错误跳过、17 suites、stale XML0、203.450秒）；JVM188（0失败跳过、最新V2、19.799秒）；browser/final-2（13项、13.430秒）；apk/result（47,315,312字节、签名身份相同）。Android两组有重合，不相加。

变更面：server shared/condition/dialog/model/planner/validator/tripplan/db；Web DTO/Context/编辑器/地图/时间轴/历史；Android DTO/PlanningState/仓储/codec/cache/地图与行程；共同fixture、离线验证脚本。源码哈希/保留路径见summary。

当前必须修复项：无。server/Android/全局独立评审均通过，未解决P1/P2=0；evidence/reviews保留报告。早期red、编译/fixture错误和浏览器失败探针保留并解释，不用stale XML算通过。

下一步仅在新G2范围：Web RouteStopEditor/地图宿主，Android PlanningFragment/PlanningMapSpots/RouteMapHost，复用LocationManager/LocationFixGate，接长按/搜索/拖拽/当前位置/前台定位及真机跨端重启断网验收。POI、推荐、提醒、视觉精修未实施。

所有写入/缓存/临时/构建限定工作区，外部JDK/SDK/依赖只读，未安装。生产codec/仓储实际运行，HTTP/DAO I/O为替身、Room适配标准编译；真机/实际Room磁盘未执行。清理仅本任务临时目录，保留证据和原恢复备份。

最终cleanup命令被自动审批审查拒绝（仅blocked by policy，无详细原因，未执行）；保留 `.agent_tmp/askway-route-stops` 残留及review/编译证据。正常测试的隔离库/profile自清理结果仍在各run记录，未绕过拒绝。清理是尽力项，功能验收无未完成工作。
