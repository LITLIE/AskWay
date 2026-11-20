# Git交接审阅记录

2026-11-20，requesting-code-review独立只读AI审阅。人工PR评审尚未执行，本次提交到现有功能分支供接续和评审。

- 源码、测试与fixture新增路径必须一并提交；仅提交旧tracked差异会漏掉实现。
- 约1.32GB未跟踪运行资料中有179份含登录令牌的原始证据，全部不纳入源码交接；不输出令牌或修改这些原件。保留经过暂存扫描的阶段文字报告与本机证据元数据索引。
- 第三方JAR重复副本、编译class、设备偏好/数据库/快照、APK、配置密钥与运行缓存不入库。
- 新机器按HANDOFF.md使用标准Gradle wrapper构建；原build-android-workspace.ps1绑定原作者路径，不能直接作为通用新机入口。
- 新clone先构建server/web，再通过显式`-NodePath`启动；避免原作者Node路径和缺失的`dist/app.js`导致启动失败。
- 既有辅助脚本以仓库父目录为工作区，克隆到专用父工作区再运行。
- dev/README及交付说明已增加019当前入口和明确历史范围；G5按用户明确要求关闭，未执行定量/物理设备范围保留。

后续仍由团队按CONTRIBUTING.md进行人工PR评审；本次不合并main。

本次`git diff --cached --check`提示了既有代码/历史报告的末尾空行、Markdown两空格换行与旧review-package文本中的空白。保留已有源码及历史证据字节，不为交接做统一格式改写；这些提示未导致上述回归失败。
