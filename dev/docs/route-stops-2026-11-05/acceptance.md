# G0/G1 验收矩阵

T0–T4自动化验收通过。证据来自2026-11-05当前实现和新执行；真机项未执行。口径见contract.md，命令/时间/失败历史见REPORT.md，汇总见evidence/summary.json。

| 要求 | 结论 | 权威证据 |
|---|---|---|
| T0基线/保留工作区 | 通过：feat/mobile-ui-0.4.1/fa29d3f，原未跟踪材料和恢复备份保留 | 初始git核查、progress、summary |
| 先复测/离线工具/DB先隔离再import | 通过：本日273/72/120/149/164 | baseline、脚本环境与路径断言 |
| T1三端RouteStop/默认MANUAL/稳定有序身份 | 通过 | shared/route-stops、三端DTO、共同fixture实际消费 |
| 0/1/5途经、6拒绝、角色/坐标/重复/假ID/来源/停留 | 通过 | server contract、Web route-stops、Android Contract；fixture-audit |
| 空/部分/null坐标不得变(0,0) | 通过；显式数值(0,0)仍合法 | Android严格adapter、真实Gson/codec red→green |
| 旧JSON/请求/快照、旧字段/自然语言同步 | 通过：冲突拒绝、旧端点改动清旧锚点；历史同址可读 | server contract/dialog/migration；Android schema1–3；旧浏览器19项 |
| 追加迁移/旧账号版本JSON保留 | 通过；有名迁移，user_version4保持 | 原fa29d3f DDL独立库、旧JSON字节断言 |
| T2锚点区间内多活动/交通、顺序不可变 | 通过 | planner用例；实际V1 4锚点/2活动/5段 |
| 仅经过不游览收费、用户停留计时、同址合并 | 通过：native/user取max、超出为事件 | planner、server复核、V2停留15分钟 |
| 全程共享时间/预算/步行/deadline/日终 | 通过 | planner预算/deadline、独立validator metrics |
| 独立校验顺序、连续性、stage/引用/停留 | 通过；乱序/断链/伪造事件拒绝 | route-stops-planner.test.mjs |
| 纯锚点生成/实际保存/重读 | 通过：V2 0活动/3段/4锚点 | browser/final-2 JSON与截图、跨端导出 |
| T3库外坐标保存不重查、不造假景点 | 通过；ATTRACTION/ACTIVITY无假点 | 独立SQLite断言、真实Web版本GET |
| 全白名单含JSON大列、几何/steps/POI排除 | 通过；结构递归及合成哨兵 | server save、browser SQL扫描、Android codec |
| proof/比较采用撤销/有序版本指纹 | 通过；改点/顺序/停留旧proof失效 | server receipt/save、Web状态、Android规划仓储 |
| 越权/幂等/丢响应/版本规则 | 通过；重复不建版本、交通抖动不制造版本 | 原回归及route-stops-save、原重试断言 |
| Android实际codec/仓储/跨端恢复 | 通过；生产管线运行，HTTP/DAO替身 | final-android标准XML与JVM日志明确读取最新Web V2 |
| T4选择/输入/增删/上下排序/停留Web入口 | 通过；真实Chromium非法坐标在API前拦截 | browser/final-2、editor截图、逐字段断言 |
| 重新打开点/角色/坐标/停留一致、未核验 | 通过 | Web页面刷新/历史读取、Android新仓储实例恢复 |
| 地图/时间轴全部锚点、同名不同坐标 | 通过 | 三端fixture、390px截图、Android mapSpots |
| 回归地板和原断言保留 | 通过：337/72/166/173/188，0失败/跳过 | final-node/final-android、全局评审old diff |
| 类型/构建/签名/身份 | 通过：Node11项、debug APK、原签名/版本/包名 | final-node、apk-build、apk/result |

Web166=50+35+8+27+46。Android标准173与独立JVM188有重合，分别计数；标准0错误/跳过、stale XML0。主验收退出码均0；历史失败和stale结果保留，不算通过。

未执行/后续：实际Room磁盘、真机地图/键盘/强停/覆盖安装、真实手机跨端；G2长按/拖拽/前台定位；G3 POI、G4 AUTO/MIXED/提醒、G5视觉。这些不计本轮通过；G1完成不表示全量升级完成。
