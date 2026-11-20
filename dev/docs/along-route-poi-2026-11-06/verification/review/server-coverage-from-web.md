# G3 coverage 缓存修复验证

本次按根任务明确授权，仅修改 service 与原 G3 server test 追加一个 DI 行为用例；两生产/测试文件继续沿用 server before-image 所有权，没有把 G3 中间版重新登记为基线。Android代码和APK不涉及本修复。

原缓存身份只包含真实片段摘要、全部类别、时间窗与算法版本，但 Cached.reasons/incomplete 又包含整个旧旅程的几何覆盖说明。当旧合法旅程为第一段FULL加第二段NONE，新合法旅程截短为同一个FULL第一段时，两者实际片段digest相等，旧缓存会使新的一段路线错误报告不存在的第二段。实际DI用例已复现：新路线缺失段数量为1，期待0，首次退出1。

最小修复是在原缓存键中追加当前内部 geometry 的有界覆盖profile：reasons 与 incompleteLegSeqs。几何模块已限制路段数量并确定性排序这些字段；该profile不包含账号、名称、用户note、凭据或位置输入。供应商的部分失败缓存及对应失败说明仍保留，只避免在不同几何覆盖范围之间混用它。候选白名单、原batch60上限、单context累计6、账号并发3和逐用户锚点排除均未改变。

新增用例保留实际DI数据与生产service：旧两段与新一段首先断言真实digest相同；旧路线保持缺失第二段，新路线不继承该说明而取得READY；另一个用户使用同一新覆盖范围时可再次命中公开缓存；旧路线重新读取仍保留PARTIAL及第二段缺失说明。原353项及既有41项G3测试全部保留。

验证结果：首次红1/1失败；修后定向1/1通过。全server395/395，失败/取消/跳过均0；TypeScript noEmit退出0。时间、计数和逐项命令保存在 `../server-coverage-green-1/run.json`，日志与源码审计同目录；原红证据在 `../server-coverage-red-1/`。测试数据库在工作区专用临时目录，证据没有原响应或坐标轨迹。

最终源码SHA-256：service为 `ce6a46588461fddec64bc2dc5198063c517e38f0ad1d54be22ab3d5cadf75dbc`，test为 `6e991ac3539ad3af83545c56952d9bdfe1fe86740c1efb45dd2a409556f140ac`。server负责人已独立只读核对最终两SHA与green-1审计一致，并签核无剩余P1/P2。该395/395是实施者实际运行证据，review未重复执行heavy suite。

独立peer review确认：新增profile来自builder已有有界/排序的reasons与incompleteLegSeqs，未加入user/name/note/key/token；原provider失败缓存不伪装complete，60候选白名单、逐用户排除、累计6和账号3实际slot语义不变。新增末尾DI用例覆盖旧[2]、新READY空缺失列表、第三用户同profile命中与旧profile仍PARTIAL，旧断言未删改。

