# G4 T4 Android 推荐交互验证

T4 新增 **29 项状态/仓储行为测试 + 1 项实际 Retrofit 回环契约测试**。最终独立 JVM **382/382**；T1+T4 联合标准 **364/364，40 个 fresh suites，fail/error/skip/stale 全为 0**。加载文案收尾后再次执行实际 UI `:app:compileDebugKotlin`，退出码 0。两套测试有重叠，不能相加。

| 运行 | 结果 | 记录 |
| --- | --- | --- |
| `g4-suggestions-red-001` | 372 测试，13 项预期行为失败 | `red.log` |
| `g4-suggestions-green-001` | 372/372 | `green-001.log` |
| `g4-suggestions-review-red-001` | 381 测试，7 项预期行为失败 | `review-red.log` |
| `g4-suggestions-review-green-001` | 381/381 | `review-green.log` |
| `g4-suggestions-final-green-002` | 382/382 | `green.log`、`final-compile.log` |
| 标准第二轮 | 364/364，40 个 fresh suites | `standard-run.json`、`standard-build.log`，归档见下方 |
| UI 文案差异编译 | `:app:compileDebugKotlin` 退出 0 | `ui-compile-run.json`、`ui-compile.log` |

标准 XML 位于 `../verification-android-suggestions-001/android-standard/`。原始精确起点是 `2026-11-09T05:57:50.5300041Z`；曾被 PowerShell 原生参数转换格式化为 DateTime 文本，已用原 JSON 的 UTC 字符串重新核对所有真实 XML mtime 和复制字节，stale=0，见 `archive-timefix.json`。标准第一轮实际 UI 编译通过，但新增回环测试使用的 JDK HttpServer 不在 Android 测试编译环境中；仅将测试服务器改为标准 `java.net.ServerSocket`，未安装依赖或改产品代码，保留第一轮记录 `standard-run-001.json`、`standard-build-001.log`。

所有独立命令从 Git 根的 `dev` 执行，使用现有 JDK 21：

```powershell
& '.\askway-android\scripts\run-pure-jvm-tests.ps1' -JavaExecutable 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' -RunName 'g4-suggestions-final-green-002'
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task :app:testDebugUnitTest -RerunTasks
pwsh -NoProfile -File scripts/build-android-workspace.ps1 -Task :app:compileDebugKotlin
```

独立 `WaypointSuggestionApi` 与 `ApiClient` 绑定实际 Retrofit：POST 只发送 `basePlanReceipt`；PATCH 一次提交 `routeStops + waypointMode`。回环测试实发两条 HTTP 请求，核对实际路径、method、严格字段集和捕获的合成账号 header。原 `PlanningApi` 与已有 fakes 保持兼容；recompute 使用建议组与建议 ID，复用原 comparison/adopt/undo/save。

建议状态独立于主 itinerary 和 confirmed preference。请求按 owner/epoch、journey、完整 preference、base receipt 与代次隔离；同请求合并，不占规划 busy，也不依赖最新保存版本号读取成功。客户端等待单独限制 6.5 秒；只读失败和超时不改变原路线或保存资格。忽略、逐项移除、条件/模式修改、旅行/账号切换和新生成都取消并 fence 旧响应。未接受列表清理仅清自身比较，其他路线比较保留。已接受点走 G2 编辑器事务，或原撤销链。

审查回归真实证明：显式 null items/reasons/warnings/元素、未知 reason、超长理由（256 边界）、警告数/长度（32×512 边界）、重复 stopId、过期或错误相邻区间均不可采用；旧比较迟到不清掉下一预览的取消 Job；只读 preview retry 可以忽略；建议与其他调整意图混合先被拒绝。采用结果尚未确认时，不允许忽略或移除来清掉原 proposal，原 adopt 请求可幂等重试。三模式切换不改已确认锚点顺序和 17 分钟停留，应用时只发生一次条件 PATCH。

实际规划页新增模式摘要、模式与路线点统一编辑、查看建议、忽略入口；建议 Dialog 显示真实相邻区间、理由、完整试排总时长变化、估算/未核验、零结果原因、移除和查看比较。逐项采用后旧组失效，无“全部采用”。地图仍使用原主路线实例，未接受建议不画成主路线。新控件至少 48dp，新增色值有 day/night 版本，正文对背景对比度分别约 12.42:1 和 13.27:1。加载文案改为“当前路线保持原样”，不在缺失保存基准时承诺可保存。

建议组、候选与去重/请求状态仅留内存，不进入 codec、Room、AppPrefs 或业务版本。T4 共 16 个源文件（8 新建、8 修改），原件保留；最终 SHA-256 和原件一致性见 `source-delta.json`。未操作设备、未请求供应商；真实页面点击和原生 A6 验证由 Root 的 T7 统一执行。标准编译的其余旧 G3/fixture 空值警告保留，没有因本任务扩改提醒或旧功能文件。

审查入口：`PlanningRepository` 独立 query/ignore/remove/preview/updateRouteSelection，`WaypointSuggestionState` 的绑定和显示校验，`RouteStopEditState.applySelection` 的原子提交，`PlanningFragment` 独立 Job 与现有比较链，`WaypointSuggestionDialog` 的有界显示和新 night 颜色。
