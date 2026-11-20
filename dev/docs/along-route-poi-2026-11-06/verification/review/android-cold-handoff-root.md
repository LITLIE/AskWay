# Android 冷草稿交接核查

本记录为 Root 只读源码核查，针对本次 MuMu f05 实测首次现场选点转入当前草稿后未显示插入对话的问题。不是修复通过或新的设备结果；首次失败、预热后复验以及后续新包结果分别保留。

设备操作者已观察真实 Android SDK 单成员图标回调在 main 线程进入 host forwarding，现场详情点击加入后取得目标草稿确认。首次目标确认后返回规划页，2秒、80秒及后续新 UI 捕获均未显示插入位置；独立 HTTP ledger 的 condition PATCH、confirm、generate、save 仍为零。因此问题位于页面交接之后，不能把地图点击未命中、后台回调或服务器条件写入失败作为已证明原因。

源码链明确：TripDetailFragment 在用户目标确认后只将一项 G2 PointCandidate 与 scope、epoch、目标 prefId、journeyId、newDraft、时间放入内存 inbox，再调用 MainActivity.showPlanning。PlanningFragment.ensureSession 先 render；冷 repository 尚无 condition/preference，此次 consume 返回。随后 perform(loadDraft) 读取条件、基线和目录。perform 的 finally 置 uiBusy=false 并 render，但此时当前 launch Job 尚处于 isActive，render 末尾的 consumeAlongRouteSelection 因 operation?.isActive==true 返回。Job 结束后没有补消费或新的 render，故 inbox 可停留至120秒超时。预热 repository 的 onResume render 则能够在无 active operation 时消费。这是符合首次失败现象的确定性时序缺口，预热实际路径由设备操作者另行核验。

修复应安排在实际操作完成后消费，仍以同一 repository、session scope/epoch、view identity、RESUMED、无 uiBusy/active operation/不确定写入及目标 preference 为前提。不能在 still-active finally 中提前开放消费、靠 POI轮询、新增定位订阅或反复重新拉取来绕过。取消/销毁/账号或草稿变化不得迟到弹窗或应用；现有120秒与坐标校验继续有效。新草稿路径仍先明确用户确认，再创建目标草稿及插入，并核对完成时的有效目标，不能改写原保存执行版本。

建议回归用真实异步 job 状态与现有 inbox 验证：冷读取期间零消费、完成后一次插入、重复完成不二次插入，取消/隐藏/换账号/换 view 或目标 prefId不符时拒绝，后续恢复仅对仍有效且未消费的意图一次处理。测试应注册标准 Gradle 与独立 JVM入口，并保留可编译的行为 red 与修复 green；源码字符串顺序不作为此项行为验收。修复后新 APK 需核验签名、包名、版本、资源与包体，取得该具体载荷的外写许可后再实际 MuMu 重做冷路径。

Root 没有并行操作设备，也没有修改产品源码；Android 实现代理负责与当前发布确认 P2 顺序修复。当前 Goal 仍 active，冷交接与后续设备加入/Room恢复项目未关闭。
