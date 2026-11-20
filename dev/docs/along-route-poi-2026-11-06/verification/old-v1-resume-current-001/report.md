# 当前生产服务的原 V1 隔离恢复准备

最终strict attempt2 READY：新host端口58470、PID44796、owner-only PTY68677。原guestorigin仍是http scheme / loopbackIPv4 /52281；Root审查后由唯一设备代理建立guest52281→新host58470的精确映射。没有复启旧52281 proxy或59980后端，没有ADB或设备动作。

原件来源为workspace .agent_tmp/askway-g3/device/backend/device-controlled7-t7-beforefix-001的isolated.db/-wal/-shm，原账号credentials.private.json及seed.private.json也仍在同目录，只内部RAM读取。target为workspace .agent_tmp/askway-g3/original-v1-resume-current-001/db/isolated.db及对应WAL/SHM。Source全部绝对WS路径/reparse=false核验；copy后立即三文件SHA/bytes完全相同；没有直接打开旧temp DB，不只copy main。source-before.json/source-after.json及前期artifact清单保存精确路径与hash。

所有Node/cache/TMP/profile/JWT secret/copy DB/log在workspace；外部既有Node22及依赖仅读，没有安装下载。DB_PATH在首个生产module import之前设到copy。初始readonly copy读出了schema4、原V1/V2，然后导入当前getDb/currentcreateApp。初始化前后version/pref所有行摘要相同；connection设置query_only=ON，后续正常login和read不能改DB。生产dist9匹配当前fixed source；16protected复核一致。

最终helper SHA-256 ba3769e8633fb360d98dfd8bcc111b3b2bddba2d771d3e9551657e0111c4dfd3，11435 bytes；7组自检result SHA-256 cba0f7a83496ef6f12929e6d782b2c9d2c7b8b566dd7d4e0f775ff906693e4f1；实际command receipt SHA-256 09523d28ea220f8546989833ef9f42eba6f40e7c7d1a1cff8f9d5bf343d14cd9。自检UTC开始11/07/2026 04:10:48，结束11/07/2026 04:10:48，耗时0.3243971秒，exit0；主进程仍运行，不能将READY的进程exit写成0。启动命令为existing Node22 original-v1-resume-current-001/resume-server.mjs 2。

7/7实际host检查：current init保原version/pref行与schema；原账号正常POSTlogin→同stableUID与原Roomscope；实际当前journeys/V1/V2 API返回4/5站；readonly HEAD成功；14个业务/管理写或intent/POI/错账号login入口全部403；query_only且关键行摘要不变；旧DB/WAL/SHM原件SHA/bytes不变、around/vendor/externalNetworkStarts0。没有fake用户绑定、没有新seed/condition/generate/save/adopt/intent、没有复活旧ctx/预算。原version IDs与数据仅RAM读取，不输出原响应/凭据/完整地址/轨迹。

strict guard只允许原account POST/api/auth/login，其余仅GET/HEAD；沿途POI/意图路径与带alongRouteRefreshIntent的GET也拒绝。管理POSTstop同样拒绝。供Root当前状态读取的GET/__resume-control/ledger只有scalar计数和hash不变布尔。生命周期停止由owner控制其自身进程，不开放business写。provider isOnline=false、routeTime明确不可用，禁止所有外部fetch，不造新geometry；原版本主活动、角色、停留等由实际数据库与生产DTO正常读取，沿途context缺失只局部不可用。

首次pre-handoff attempt1的7组业务检查也通过，但其管理POSTstop例外未满足最终严格门控；源及result/ready原样保留，仅优雅停止本新attempt后移除此入口，再以同授权copy开启attempt2。没有复起原旧worker、没有改003、没有删除失败目录。字符串编排出现一次工具SyntaxError，native命令未执行，commands记录该层失败；它不是行为测试red。两次7组范围重合，不相加；最终只报当前strict7/7、14negativecases。

仅在批准copy上current init可执行必要幂等schema/metadata，所有TRIP_VERSION/PREFERENCE行始终相同；原来源三件neveropened/original hash不变。此7组证明host正常login/read/guard，不是beforefix旧结果，不替代fd955 SDK或设备验收。当前003两worker52925/PID44776、52926/PID20160 native仍alive/listening，不stop、不重seed。

UI恢复入口已经静读确认：同原origin登录激活旧Roomscope；列表仍可能默认修订2，必须显式选择保存安排1并确认切换。缓存/history/progress由现有normalUI保留；此helper不直接改appPrefs/Room/其他旅程，不把snapshot重新归新账号。Root审查本source/hash/result后再给sole operator正常UI GO，本host报告不提前声称原V1已恢复或Goal已完成。