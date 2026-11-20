# Android G3 实现与主机验证

沿途 POI 接入规划与现场页的既有地图、位置流与 G2 编辑器。POI、上下文和供应商字段只在内存：不建立 Spot/活动/讲解目标，不新增定位订阅，不修改原路线/保存 proof/Room codec/迁移/版本/权限/SDK。

在线 DTO 接收上下文外层引用；Gson 可选评分/说明在归一化时独立省略坏类型。规划仓库保留同一上下文身份的采用/撤销引用；补拉只有原 routeId/mode/时间/费用相同的合法几何替换才收集引用，方案、修复代次、界面、会话全部匹配后与几何一同发布。旧代次即便返回更高 counter 也不能修改新方案引用。

共享内存缓存仅保存必要 domain Batch，无 JsonElement 数组/原始 HTTP 异常 cause。显示请求按 scope+epoch、pref/version、context、revision、geometry 指纹绑定并 single-flight；隐藏消费者解除 lease，最后消费者取消 transport；分类/地图列表选中/位置更新均只在本地进行。失效、离线、相同 revision 的几何变化保持禁查，旧 revision 不回退。新道路资格复用实际 renderer 接受的 road occurrence；PARTIAL 五段重复 4096 点仅承认实际绘制的前四段，超4096的非法段在遍历之前排除。

前方列表采用米制道路投影并在无位置、粗略、过期、离路、缺口、自交歧义时按路线顺序说明。既有定位控制器主动 stop 不发 unavailable，两个 Fragment 在最后定位使用方关闭时显式清掉 POI 排序位置；仍有 guide/preview 使用定位时保留该合法流。独立 POI 集合支持四类图标、低缩放聚合、地图/列表选中、普通文本详情、来源/覆盖和导航。聚合点击通过轻量id列表展开全部成员，48dp成员按钮可选第2/任意项；弹窗捕获view identity，scope/pref/version/context/revision/geometry变化关闭旧弹窗，旧成员意图拒绝。没有额外query/camera/follow/定位动作，没有 G4 到达提醒、推荐或自动讲解。

最后补齐实际既有行程进度与上次可信匹配输入：TripDetail直接复用原observeProgress回调及现有value，将当前scope/version已到达/完成的实际活动通过attractionId+stageIndex唯一匹配incoming leg；仅缓存≤128个leg序号和不一致标记。未知/重复目标不猜区间，手动进度仅作一致性限制，无法独立生成位置或标记POI完成。只保留一个同view/revision的唯一新鲜projection（leg/segment/累计米数/采样时间/精度），无经纬度或轨迹；过期30秒、hidden/offline、bind/scope/version/revision/geometry变更清除旧匹配，旧fix不能跨失效重新种历史。可信位置明显反向（超过50m/精度容差）、明显跳点（保守80m/s上限+容差）或与进度约束冲突时退回路线顺序并说明；自交/gap/coarse/expired仍保守降级，不新增collector/定位/HTTP/轮询。进度输入不会写guide/route/follow/Room。

展示名称/typecode 上限128，说明256，与 server 契约一致；加入时用户明确填写1–64字路线点名称、插入位置和停留，再进入 G2 局部草稿，显式应用一次条件写入后确认/生成。owned 必须精确核对真实目录，改名称按 G2 降为 USER_TEXT 并去掉 attractionId；amap 为 POI_SEARCH。现场页先读当前草稿并由用户明确选择当前或新旅行，跨页 inbox 只传一项选择白名单和目标 scope/pref/TTL，不改已保存执行版本。取消未应用候选不写条件。

最终主机证据（Android 两组有重合，分别计数）:

- `android-progress-previous-final-jvm/run.json`：独立 JVM 290/290，原243保留，新增47 G3用例。
- `android-progress-previous-final-standard/run.json`：标准272/272，34 suites，failures/errors/skipped/stale XML均0，XML属于本次运行。
- `android-progress-previous-final-apk/run.json`：新 debug assemble exit0；包路径/大小/SHA见`android-source-delta.json`，原签名/资源/版本由根任务继续核验。
- G2旧跨端export继续作为原回归；新增`AlongRouteCrossEndTest`消费本轮 Web 实际 UI export，精确保存selected name/coord/source/role/stopId/stay17/顺序，走生产 TripLatestDto→TripRepository→OwnedSnapshotCodec→TripCacheRepository→restore。该项HTTP/DAO/事务边界为替身，不冒充物理Room。
- 新G3实际 UI export SHA与命令环境见上述两run.json及`android-source-delta.json`；最终使用`browser/controlled-7/cross-end.json`，expectedRouteStops全数组来自apply前真实UI行，并与joinedPlan/freshTrip逐字段相等，供应商与SDK受控。旧controlled-6仅保留其旧读取范围，不作为全数组独立期望证据。

首红及失败尝试全部保留：DTO247/4预期fail；新state API尚未实现的编译红；异步测试等待里程碑修正前266/4；相同revision/旧revision隔离270/1、271/2；独立评审四项277/4，追加重复PARTIAL后278/5。首红后转绿，不删旧断言。早期一次读取失败状态展开了合成fixture连续坐标，已即时向根任务报告；没有真实轨迹/实际Key或Token，后续固定布尔失败说明并加强日志脱敏，保留脱敏证据与失败计数。

`standard-final`和首版`apk-final`均成功，但之后两个Fragment补主动位置停止的本地清理；其后location-clear run和controlled-7旧263/34也成功。再新增超限片段遍历保护及聚合弹窗scope成员门控，以上中间run不作为后续源码的通过证据；bound-cluster三run证明当时scope。geometry-bound-red首个排列没有触发而通过，交换非法/合法段顺序后geometry-bound-red-2明确282/1 fail；新增聚合成员/旧scope后final-bound-cluster-red为283/2 fail，然后转绿。

bound-cluster旧283/265只证明原范围，不覆盖后来明确收口的progress/previous输入。新增进度/previous首红progress-previous-red为289/5 fail；随后289/0 green，再加真实活动唯一映射/未知/重复/有界摘要测试，最终以progress-previous三run为准，1c4中间包不作为最终包。未改G2原断言与Protected Progress/Guide/Room源文件。

设备恢复入口（由根任务在具体设备授权后执行）:

1. 以最新已核验同签名 debug 包覆盖原安装，不清除用户数据；登录相同测试服务器/账号。
2. 生成具有真实合法 FULL/PARTIAL 道路与沿途引用的计划；检查路线先可用、POI随后出现，分类/聚合/列表/详情互选不重建地图或改变 fit/follow。
3. 复用已开启的前台位置检查前方、粗略/过期/缺口/自交降级；关闭最后一个位置使用方立即回路线顺序；不新增 watch 或讲解触发。
4. 导航/取消加入不改条件；确认插入/停留到 G2 草稿、显式应用后一次更新再生成；保存新修订并跨端逐字段核对，旧执行版本/进度保持。
5. 对当前/另一旅行选择目标草稿，检查5上限、重复、busy、scope/pref/revision迟到、offline hide与实际Room强停/离线恢复；POI集合/context/rating/tag/raw/几何均不离线恢复。

本代理没有使用ADB、安装设备包、运行instrumentation、模拟物理GPS或声明实际SDK画面通过。主机编译/逻辑/DTO/缓存替身证据不能替代设备、实际供应商七站A5或实际SDK图层验收。
