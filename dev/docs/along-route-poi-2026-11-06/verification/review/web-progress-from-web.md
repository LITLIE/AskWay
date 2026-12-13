# Web 上次可信匹配收口验证

本次实现 G3 指南4.2：Web规划页参考一个新鲜、唯一的上次路线匹配，在明显跳点、反向或矛盾时保守回到路线顺序。修改仅涉及 along-route-state.ts、ItineraryPanel.tsx、TripsPage.tsx 和原 along-route-pois.cjs 新增7个用例；后端395已冻结，Android包不受本改动影响。

ForegroundPoiTracker保留一个routePosition、全程已知连续距离和单调采样时间，另有同一fix的决策时间/原因，未保存原生经纬度或轨迹数组。实际legs用WeakMap身份关联，不复制或强持有路线坐标。字段私有，实例JSON为空；没有AppContext、localStorage、save payload、HTTP、定位订阅或提醒入口。

每次绑定scope/context/revision/有效期/实际legs身份和可见在线状态。绑定变化、hidden/offline/无上下文、无fix/粗略/过期或不可靠几何时清除前次匹配；前次匹配超过30秒也不再用于连续性判断。self-cross/gap在原纯投影模块先拒绝连续前方距离，不通过previous强行选择分支。foregroundPois旧四参保留默认行为，新可选tracker检查只在唯一可信投影之后发生。

工程保守阈值：明显反向超过max(60m,当前精度×2)时降级；正向变化超过200m余量 + 采样间隔×宽松交通方式速度上界 + 当前精度×2时降级。速度上界按步行/骑行/巴士/驾车/打车分别为5/20/50/65/65m/s。它们是拦截明显不连续位置的宽松容差，不是轨迹测速、活动完成、推荐或轻提醒。被拒绝的新fix不推进可信previous；同一时间的矛盾投影也不替换previous。

规划页使用稳定useRef实例，读取现有唯一useForegroundLocation流，给MapView和tracker的是同一个fix；分类、详情和选中重绘不推进previous或发查询。历史页原本没有G2位置流，因此只绑定tracker并传null，保持路线顺序说明，没有新增hook、定位按钮或watch。它不会为获取匹配而扩充位置入口。

新增测试使用实际纯类和实际组件代码。组件wire用例载入生产useForegroundLocation、location-state与api/client，并透明观察实际tracker，原生API边界提供合成样本；观察到一个watch，分类重绘的HTTP计数保持原值。历史wire验证null输入、无location/enableLocation入口及稳定实例。测试没有用stub tracker冒充决策，也未宣称物理GPS/SDK效果。

首次红36/43来自缺失tracker及接线；实现后的历史wire测试补齐所需from/to与online validation测试输入，断言没有删改。最终fresh全Web274/274（原231 + G3 43），失败检查0，类型检查退出0。完整起止时间、每命令退出码/数量和源码原件审计在 ../web-final-7/，首次红证据在 ../web-progress-red-1/。没有新增依赖、后端调用、定位轮询、活动完成或G4行为。

现有server负责人已对新纯类、两页面接线与测试做独立只读review，现场四SHA与web-final-7审计一致，未发现P1/P2。review记录在web-tracker-from-server.md；274/274与typecheck0仍引用本次实际运行，review没有heavy重跑或backend写入。

