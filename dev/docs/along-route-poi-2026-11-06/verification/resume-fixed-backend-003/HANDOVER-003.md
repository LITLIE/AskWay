# fd955 阶段 fresh003 固定后端交接

根代理收到人类具体 fd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69 包的安装及 MuMu 继续验收授权后，明确授权恢复新隔离 host run。本报告仅记录 host准备，不记录或声称设备安装、首帧、SDK或定位结果。

| 数据集 | 新run | API端口 | 实际PID | 仅owner可poll的PTY |
| --- | --- | ---: | ---: | ---: |
| 七站 | device-seven-003 | 52925 | 44776 | 62323 |
| 四锚点加入 | device-four-003 | 52926 | 20160 | 29536 |

2026-11-07 02:48:32 UTC 独立native确认两PID存在且端口监听归属正确。setup记录、各run命令/UTC时间、节点PID及编译hash保留在各run；public摘要见summary.json。Root不能poll本owner PTY，应使用fixed-control获取当前host状态。本表是该时间的live证据，不承诺未来进程永久存活。

所有run位于 D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device-fixed-intent-001\runs 下，新DEVICE DB分别是device-seven-003/isolated.db与device-four-003/isolated.db。私有路径仅：
- device-seven-003/credentials.private.json、device-seven-003/seed.private.json
- device-four-003/credentials.private.json、device-four-003/seed.private.json

这些文件只在内部或唯一设备代理授权范围读取，禁止echo/rg内容；公开报告没有账号密码、Bearer/意图token、version身份值或轨迹。account/password是本轮合成账号通过真实生产auth新注册；version/pref/proof/generate/save由真实路由服务创建。没有访问原业务DB或重启旧002。当前9production dist hash与fixed archived9一致，16protected hash一致。

Node/JWT/DB/cache/temp/user profile全在workspace；DB_PATH在首个dynamic import前设定。helper当前source hash cac3e63f9dfb628d136c75945c525839968ebcfdc75532d8e644b94ad3a9d8ea；只有supplier route/around I/O注入，外部fetch被阻断，没有真实vendor调用。默认单生成累计6、账号实际inflight3、point3s/batch7s/context10m未改；旧context/intent不会恢复或refund。

七站使用统一fixture七锚点。四锚点继续既有controlled-7独立expectedRouteStops事实种子；实际加入事实由真实Android POST /api/dialog/field链验证，selfcheck从规范化POI最小必要字段产生新stopId、stay17并生成/保存一次，逐字段读取并核对新版本，旧版本hash不变。没有把原Room或旧账号事实改绑到新账号，原私有capturedV2/UI/DB文件均保留。

独立selfcheck-seven-003账号6/6、selfcheck-four-003账号7/7全exit0，每个实际HTTParound6/maxActive3/active0/vendor0；四锚点测试实际POST field写1。短超时/虚拟TTL仅在独立component service验证，不改DEVICE默认值。两DEVICE worker check-login/snapshot/delta各3/3 exit0；确切operator-handoff-baseline已建立，交接时DEVICE aroundStarts0/active0/vendor0。13个host检查不是本fd955的设备验收，不能移用beforefix或旧阶段计数。

用既有Node22执行下列scalar控制，参数显式指定新run：
- fixed-control.mjs --run=device-seven-003 --action=ledger
- fixed-control.mjs --run=device-four-003 --action=check-login
- fixed-control.mjs --run=device-seven-003 --action=delta --label=operator-handoff-baseline
- fixed-control.mjs --run=device-four-003 --action=delta --label=operator-handoff-baseline
- 新阶段需要snapshot时使用新唯一label，不覆盖operator-handoff-baseline。
- 需要停止时由owner/根明确协调相应 --action=stop；actualPromise未结束会拒绝，不把caller超时当请求已终止。

ledger识别POST /api/dialog/field/androidFieldUpdate及routeStopsWrites、confirm/generate/save/intentPrepare/passive/tokenRead/alongQuery/provider真实starts/finish/active/max；只scalar，不记录URL/body/geometry。旧PATCH-only零计数缺口在旧证据保留。

旧002 liveness单独见continuation-backend-liveness-003：PID/端口/ownerhandle缺失，TCP10061，ledgerexit1，currentactive/vendor unknown/null；旧prepared和running=true是历史证据。所有旧001/002source/DB/credentials/cache/原件未删除、不overwrite、不budgetreset。

本次public复制driver有一次tuple优先级失败exit1，保留copy-failure-001.json及意外safe-ready文件seven；该意外新path的canonicalfalse采用明确lateRegistration恢复登记，没有把当前文件伪作preG3 original。仅此metadata copy例外，源/DB/私有内容/预算均未改变。随后用显式From/To修复汇总，未重跑通过测试、未重启worker。

fd955实际首帧/SDK仍由唯一设备代理在已批准载荷上验证，本host准备不关闭nativeHypothesis，也不宣称G3 Goal完成。