# 自有 host 最终进程清理

本轮仅结束自有三个Node服务，不改源码/包，不操作设备、ADB、MuMu或其他进程，不删除任何目录、DB、cache、原件或拒绝文件。所有helper/privatecredentials/seed/原数据/失败记录保留。清理是进程收尾，不计新的验收测试，不标Goal complete。

先通过既有safe控制读取最终真实ledger，三次exit0。七站003最终aroundStarts12/aroundCompleted12、actualActive0、maxActualInFlight3、vendor0；四锚点003最终starts18/completed18、active0、max3、vendor0。完整http事件/context ordinal/累计starts/reportedAttempts/referenceReturns及≤6/≤3布尔在last-ledgers.json保留，没有用户事实、token或地址输出。未把0查询的历史context称为6次；全部实际context数组原样保存，均≤6。

原V1恢复服务ledger有aroundStarts0/vendor0、queryOnly=true、原件与版本/偏好行hash未改变。该strict helper本来没有active字段，本报告未伪造该字段；POI入口拒绝且没有任何starts，所以不存在实际POI promise。没有增加管理POSTstop或新debug入口。

2026-11-07 05:17:35 UTC：fixed-control --run=device-seven-003 --action=stop，exit0，STOPPING_NEW_WORKER_ONLY；随后four003相同stop exit0。既有stop只在actual provider.active0时允许，并等待serverclose正常终止；最后两个ownPTY completion均exit0。

同秒对原V1服务ownPTY68677发送Ctrl-C，包装进程exit1（实际保存，不写成0）。没有error stdout，也没有为了得到0重启或另造入口。2026-11-07 05:18:24.142–05:18:24.266 UTC native Get-Process/监听查询exit0，确认PID44776/20160/44796均不存在、端口52925/52926/58470均无监听。终止结论来自PID及端口事实，未使用瞬时timeout当terminal。

source-before旧V1原DB/WAL/SHM收尾SHA与bytes仍完全相同。三个run目录及各自DB仍存在；SQLite正常关闭可处理自身WAL，但没有agent文件删除命令，原WAL证据与source triplet保留。last-ledgers/commands/native-final/summary包含每条实际command、UTC、wall seconds和退出码，不沿用旧running=true。设备由唯一operator独立结束，本报告不重新证明原V1 UI或SDK行为。