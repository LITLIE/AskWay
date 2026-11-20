# Fixed backend liveness continuation 003

2026-11-07 UTC 实际核查：旧 device-seven-002 的 PID40448、端口56881，旧 device-four-002 的 PID8528、端口56882，均未发现进程或监听。原 owner PTY17668/34962 工具返回 UNKNOWN_PROCESS_ID。只读 loopback TCP 两次均 ConnectionRefused/nativeErrorCode10061；native netstat 查询 exit0。实际 fixed-control ledger 两次均 exit1，安全状态 SAFE_FIXED_CONTROL_FAILURE，无详情/原响应/凭据输出。command/time/exit 在 commands.json，原工具结果在 control.json/native.json。

这些独立证据支持旧002当前未运行。未推断退出时间或原因，也没有用短超时作为终止证明。当前 ledger 读不到，actualActive/vendorRequests 是 unknown/null；旧 archive 中的 active0/vendor0 和 running=true 仅为历史准备记录，不是当前 live 证据。

本核查没有 restart、seed、stop、budget reset 或旧context/intent复活；没有设备/ADB/MuMu操作，所有旧 source/DB/credentials/cache/原件保留。旧 HANDOVER-RESTORED-001 与 summary 不覆盖，根代理应以本记录纠正 live 状态。

核查完成时，根代理收到人类 fd955 新包安装及 MuMu 继续验收授权，随后明确授权 fresh003 host恢复。后续恢复须新建 device-seven-003/device-four-003（现有 fixed-backend.mjs --run=<newname> --seed=seven|four --port=0），helper先创建新run/独立DB并设置DB_PATH再import当前production。账号来源为既有合成seed策略通过真实app/auth/proof/save新注册，新私有credentials/seed只在workspace存放和内部读取，不输出内容。

任何新003都不能复活旧002context/intent或refund旧budget。自检使用独立selfcheck003 run/accounts，不能消耗DEVICE预算；交接时从新worker的精确 snapshot --label=operator-handoff-baseline 检查 DEVICE around starts0，并保留scalar实际POST /api/dialog/field计数。旧已存版本或Room UI事实仍保留其原归属，不能因新host创建而声称是旧event续用。新port由port0实际分配后报告，不能提前把建议端口写为已监听。