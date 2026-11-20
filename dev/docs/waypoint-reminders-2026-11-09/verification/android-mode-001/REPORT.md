# G4 T1 Android 三模式验证

本轮独立 JVM 最终结果 **352/352，通过；新增 17 项**。先运行未修改生产代码的失败测试，再做三处生产代码的最小修改。原 G1–G3 未提交内容保留，修改前登记到工作区 `.agent_tmp/askway-g4/before/originals.json`，原件 SHA-256 校验一致。逐文件绑定见 `results.json`。

| 运行 | 结果 | 证据 |
| --- | --- | --- |
| `g4-mode-red-001` | 352 个测试，9 项预期行为失败 | `red.log` |
| `g4-mode-green-001` | 352 个测试，1 项测试构造 NPE | `green-001.log` |
| `g4-mode-green-002` | 352 个测试，0 失败，退出码 0 | `green.log` |

命令都从 Git 根的 `dev` 执行，完整调用见 `results.json`：

```powershell
& '.\askway-android\scripts\run-pure-jvm-tests.ps1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName 'g4-mode-green-002'
```

红色阶段失败分别对应 AUTO 的保存前置、三锁定锚点、五途经点上限、凭证前置共四项；旧格式共同非法 mode 绕过保存一项；非法 mode 的编码和未知/空/null 解码四项。首次绿色阶段暴露测试 helper 的 `.copy` 在显式 null 到达保存 guard 前触发 Kotlin 非空参数检查；只修改 helper，将库内起终点和活动一起放进完整 JSON 后实际 Gson 解析，没有修改生产实现。

生产差异：`RouteStopDto.kt` 增加 MANUAL/AUTO/MIXED 允许集合和 `validMode`，其余路线点、来源、上限和同址规则不变；`PlanningState.canSave` 在旧格式分支之前也校验模式，保留模式/routeStops 与确认条件一致、既有凭证、校验结果、路线完整、版本条件；`OwnedSnapshotCodec` 拒绝非法模式写入，只为缺少 mode 的旧 JSON 补 MANUAL，显式 null/空/未知保持拒绝。未变更业务字段投影和 Room 版本。

测试真实构造 `fixture-o → fixture-w1 → fixture-w2 → fixture-w3 → fixture-d`，三个中间锚点和 17 分钟停留参与实际 `PlanningState` 与生产 codec 往返，不只检查 `selectionExtra` 描述。MANUAL/AUTO/MIXED 都保存原顺序、坐标、库外未核验事实、stageIndex 从 0 和 leg.seq 从 1。SELECTION_ONLY 保留停留身份但不保存在线时间；LOCAL_ESTIMATE 保留 17 分钟起止时间。各模式五个途经点允许、第六个在真实保存 guard 被拒绝。

共享 fixture 的四个模式用例（含省略）与四类选择形成 16 个保存场景；Preference、Itinerary、Journey、TripLatest、OnlineJourney 的实际 Gson DTO 都保留三种值和省略字段默认。Schema 1–4 只对 mode 省略保持 MANUAL，旧 1–3 格式的部分坐标读取仍按原语义执行。未知、空、大小写错误、显式 null 不能编码或解码为合法模式。RouteStop 中注入的建议元数据和顶层凭证/候选集合不能进入保存白名单。

原 `RouteStopContractTest` 仅把原 unsupported AUTO 拒绝输入替换为 UNKNOWN，其余断言保留；新增测试进一步验证所有模式互相不匹配时不可保存或复用快照身份。独立 JVM 脚本只注册新测试源码与 JUnit 类。

T1 初次验证未操作设备或供应商网络。后续 T1+T4 联合标准已完成：364/364、40 个 fresh suites，fail/error/skip/stale 全为 0，其中 `WaypointModeContractTest` 的 17 项全部通过。标准 XML 见 `../verification-android-suggestions-001/android-standard/`；联合构建记录见 `../android-suggestions-001/standard-run.json`。独立编译有六处既有 G3 文件警告，详见 `compile-green.log`，修改后的模式生产源码没有警告。352 个独立测试与标准 Android 测试存在重叠，不能相加。

审查重点：仅缺字段回退 MANUAL；legacy/no-routeStops 的非法 mode 也拒绝；允许集合不放宽 stop 合法性；保存条件一致性与凭证仍完整；白名单没有 suggestion 字段；codec 的新校验不把历史坐标迁移改成新选点校验。
