# AskWay 本轮源码回滚包

**恢复证据更正：此前误把独立 JVM 脚本前缀当成全文的结论已撤回。当前该文件按完整 4 个成功补丁和 2 个字面 Replace/Set-Content 写入操作的混合变更链重建，并非 FULL_SOURCE_READ。两次替换正反各唯一匹配一次，完整源正向重放与当前 LF 源一致；证据见 runpure-mixed-mutation-verification.json。旧错误前缀保留为反证，不用于当前补丁。**

本目录只包含本次路线升级的已验证源码、测试和安全验收脚本补丁。基线保留任务开始前未提交的 0.4.2 改动；没有以 Git HEAD 整目录覆盖。原会话正文、凭据、数据库及高德响应未导出。

验证使用 LF 归一化 UTF-8 源码，不声称原始字节或换行形式完全一致。四阶段是已批准实施分组，不是虚构的四个历史提交快照。

- stage 1：共享与服务端（含 map/route 独立预算、策略缓存及候选选择）。
- stage 2：Android（含 DTO、质量渲染、详情与内存补拉）。
- stage 3：Web（含 DTO、绘制、步骤联动与内存补拉）。
- stage 4：共享 fixture、三端契约核验与验收脚本；独立 JVM 脚本按混合变更链恢复。

upgrade.forward.patch / upgrade.reverse.patch 为本轮源码覆盖范围内的总补丁；各 stage 同样提供正逆两份。使用前应核对 manifest 的文件哈希并先 git apply --check。不要对不匹配的工作区强行应用。补丁路径以 dev 为基准，从 Git 根目录“问途立项”使用 git apply --directory=dev。

副本验证结果见 patch-verification.json：总补丁正向恢复当前源、逆向恢复任务前源；每阶段逆补丁只改变该阶段覆盖文件，其他阶段哈希保持一致，再应用正补丁可还原当前源。该验证不能代替各回滚状态的编译和运行回归。

依赖及测试输入限制列在 manifest.json。服务端/Web独立恢复源码的真实编译证据见 ../rollback-builds/verification.json；Android、全回归和真机分别记录，不能从补丁正反应用推出通过。
