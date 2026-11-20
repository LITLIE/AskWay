# G3 服务端独立审阅（Web 负责人）

2026-11-06。依据 G3 contract / 2026-11-06-askway-g3-plan，继承 G1/G2 条件、proof、MANUAL、白名单、地图质量与文件系统规则。审阅开始时仅只读 server 当前未提交源码；缓存防护发现后，根任务显式授权本审阅者修改 `along-route-service.ts` 和原 `along-route-pois.test.mjs` 追加新用例。该两文件继续归 server before-image 所有权，不把 G3 中间版存成新基线。下文将独立检查与授权修复自测分开记录。

## 已发现和处理的两个问题

1. 密集片段过早占满位置投影上限。原 filter 对每一条距 POI ≤100m 的边追加 positions，201 个点/约103m片段的中点 POI 加第二 leg 反向经过，实测 64 positions 全在第一 leg、最大 offset 32.991m，实际中点约51.549m与第二次经过被遗漏。已直接报告 server 与 root。server 增加 dense 用例、改为连续片段内局部最小投影及相邻重复合并，再均匀限制 positions。审阅者对修后实际 TS 纯源码独立复核：items=1、positions=2、legSeq 为1和2，两次 offset 与手算中点差约2.47e-9m。此项已修复；不把“positions>=2”单独当作充分证明。
2. 服务缓存对象展开可能保留额外供应商字段。原 batch 将 provider 候选 spread 后写入 LRU。实际 TS 服务源码、受控 provider 附合成 raw/address 字段时，响应不含原字段，但内存 cache 检查均为 true。当前 Amap adapter 原本已白名单；缺口在 service 自身对未来 provider 附加字段的防御。根任务授权后追加行为用例，首次1/1失败；新增 projectCandidate 显式保留 id/name/typecode/coord.lat/lng/source、owned 来源 attractionId、合法评分和限长说明，所有 online/local/owned fallback 入口均投影。仅变更字段边界，保留原 batch 60 候选语义。修后 selfcheck cache raw/address 均 false。server 全套394/394、tsc0；证据 `../server-cache-green-2/`。此项的修复由本审阅者实施，server 负责人已独立只读核对最终两文件 SHA 与 green-2 审计一致，签核该白名单微改没有剩余 P1/P2；没有重复运行 full suite。该独立源码评审与本人的394/394自测分开记录。

首次授权修复还顺带收紧每请求候选10，导致旧 controlled cache fixture 的12数量断言失败（393/394）；该无关收紧已撤回，旧断言没有修改。`server-cache-green-1` 与 `server-cache-red-1` 原始失败结果保留，最终 `server-cache-green-2` 是394/394、失败/取消/跳过均0。最终两源码 SHA-256 在对应 source-audit.json：service `60ba705fdc33fe706f28e1837c52360bdc4704ca12705f6195d42e0911d55d8b`，test `ad5f1422218c75af4bc93222344efd69203915aeffe53c1ae2cd0f9980555a72`。

## 其余范围的检查结果

- geometry 只读取 amap 的合法 FULL/PARTIAL 实际片段，NONE/estimate/offline/noMovement 不产生采样；FULL 含非法片段/gaps/上限超量时拒绝该 FULL 搜索资格，PARTIAL 仅保留完整合法片段。每片段4096点、全程16384点、leg与片段数量有界；逻辑采样不生成无界间距点数组，不在 gap 间插值。按400m、每 leg8/全程24/实际6均匀选择；同坐标采样合并后保留对应各 leg 的 coverage 归属。
- point 取得账号 slot 后才原子占用累计请求；最多6个实际开始，失败也计数。真实 provider promise 的 finally 释放账号 slot，caller 3秒超时并未提前释放；批次7秒通过 abort 结束等待，尚未完成 provider 继续占真实 slot。队列使用独立 active/waiters，未进入 planner/save withOperationLimit。
- query 对同 context/revision 合并 flight，检查所有者、TTL、revision；旧 ID 被清理后返回 CONTEXT_EXPIRED，不由 query 创建新满额上下文。bind/adopt/undo/repair 保留原 c.attempted，revision 使用 counter:digest。修改绑定 abort 旧 flight；客户端仍需按完整scope/revision拒绝旧结果。Web已实现该门控及同context较新counter选择。
- 公开缓存键由真实几何摘要、全部类别、时间窗和算法版本形成；cached candidate 每次重新经过当前 journey 的锚点/活动排除，未缓存已经按用户筛选的结果。partial reasons/incomplete 被保留，命中不会伪装完整。缓存内容只在内存；本次授权修复在写入点增强显式白名单。
- around adapter 仅固定 v5 单请求参数，300m搜索半径、合并类型、单页10；无自动分页或每POI独立详情调用。optional rating/summary 解析失败不使整包失败，响应只保留规范化字段。category/100m/稳定去重/每类8总20均由纯模块完成；库外同名远点不按名称独自判定已在行程内。
- map/planner/trip 路由保留认证、原限流，新增 no-store。沿途端点 schema strict，仅 contextId/geometryRevision；URL/几何/城市额外字段被拒绝。生成、采用、撤销、在线版本刷新在业务结果后附外层引用；预览不附查询引用，不阻塞主生成等待POI。
- route repair 仅相同端点、当前 routeId/mode、amap、seconds/meters/walking/fare不变且合法几何可接受时绑定完整 context journey；changed quote 不绕过原比较/采用链。响应引用在外层，与签名 after/plan 分离。
- 原 receipt / conditionKey / planKey / SQLite 白名单生产逻辑未被 G3 上下文改写。已读实际 authenticated API 测试：readTicket 的plan无context，preview无context，adopt/undo外层有引用而after无，SQL与保存版本无context/集合/哨兵。完整server394执行为本次授权修复回归，真实供应商或手机验收不在本审阅范围。

## 证据和范围

独立纯源码探针仅输出计数、误差和布尔，未打印供应商原响应、凭证或坐标轨迹；无安装、下载、外部写入。源码静态审阅和受控行为不等于真实v5七站数量、真实SDK、物理GPS/触摸或Android设备通过。根任务负责实际浏览器与A5分层结果，server负责人已完成该白名单微改的独立只读peer review。没有对这些外部验收作通过声明。


最终 peer review 签核：server_g3 对最终 service/test 两个 SHA 完整核对一致；检查枚举 DTO 键、coord 仅 lat/lng、amap 禁止 attractionId、rating/summary 界限、各 cache/local/fallback 入点与原60候选语义，确认新大 JSON/嵌套字段/额外 context 哨兵测试覆盖实际 cache。未发现该微改剩余 P1/P2。此签核是独立源码 review，394/394 与 tsc0 仍引用本审阅者实际运行的 green-2 证据，不冒充二次重跑。

