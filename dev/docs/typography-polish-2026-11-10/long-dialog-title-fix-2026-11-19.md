# 长地点标题与弹窗可达性修复

用户已完成017第二批跨端修订、Web可用性和账号隔离，反馈“都没问题”。这些人工结果继续保留。本问题来自随后自动补测的合成极端名称，不是新增的人工问题反馈。

在已批准MuMu Android12/API32中，用生产 `RouteLegDetailsDialog.create` 显示64字起点、60字终点和12条步骤。017的LARGE、真实系统fontScale2.0、深色窗口中，127字标题高度1213.33dp，实际可见590dp且没有滚动路径；正文与返回控件无法呈现。字号本身匹配，未发生省略，因此单看字号或ellipsis为零不足以验收。

根因是通用弹窗标题被设为不限行数并自动换行，却没有垂直高度预算。修复集中在 `AppTypography.dialogChrome`：保留完整文字和平台资源字号，标题最多占真实可见窗口高度的三分之一；超过时使用平台文字滚动及竖向滚动条。标题重新完整容纳时，恢复原点击、长按、焦点、movement、最小高度和滚动条状态。弱引用状态不持有View。没有把 `maxLines` 与 `maxHeight` 交替设置，避免二者共享模式导致预算失效和持续重布局。

`scripts/dialog-title-reach-regression.mjs` 对实际原生证据要求正文滚动区和返回控件各至少48dp、完整标题保留滚动路径及平台字号匹配。修复前实际RED失败为 `RETURN_TARGET_VISIBLE_48DP`，不是构造器或采集器错误。018第一次有效GREEN中，标题213.33dp、正文308.33dp、返回60.33dp，44个文字控件无字号错配和省略。其余字号、主题、标题末行及同窗缩档正在自动补采，完成前完整G5仍为false。

018包SHA256为 `82f5fbbbe61434f1959ba4a128ef4cb247a5ce78d7b5b76df92d6e4f57872108`，48,072,155字节。193项输入与构建绑定，身份 `com.askway.app / 0.4.2 / code7 / min24 / target34`、原签名和权限保持；与017相比仅classes9.dex内容变化，音频、原生库及其它资源保留。483项/56个fresh Android单元测试零失败、错误、跳过或stale；独立代码复核无Critical/Important问题。

018在已授权同签名视觉修复范围内覆盖安装，安装前后停止态当前账号Prefs、数据库及伴随文件哈希完全相同。普通启动已恢复；MuMu给新窗口分配display5，仍是同一批准实例，字体1.0、LARGE、深色及717字节当前Prefs保留。不恢复历史账号或数据库备份，不重做已通过的人工批次。

证据位于工作区 `.agent_tmp/askway-g5/final-measurement-20261119/title-fix/`、对应 `device/g5-017-steps-large-dark-font2-first-003` 与 `device/g5-018-steps-large-dark-font2-first-002`、`verification/verification-title-candidate018-*` 和 `delivery/title-candidate-018-inspection-002/`。早先两次生产器的未初始化Kotlin INSTANCE和一次超时采集失败按工具失败保留，没有计入产品RED/GREEN。
