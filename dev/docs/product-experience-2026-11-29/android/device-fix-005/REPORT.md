# 设备修复005：最大字号下的停留范围说明

2026-11-30。004设备截图c25/c26显示，系统2.0字体下，发现路线点预览的浮动输入提示“停留分钟（0–1440）”被单行省略。

本次仅改DiscoverFragment.kt三处展示：浮动hint缩短为“停留分钟”；在每个地点输入框下方加入可自然换行TextView“0–1440分钟，0表示仅经过”；顶部介绍删除重复的零停留解释。TextView沿用既有TextRole.SECONDARY、主题墨色及wrap_content布局，无固定高度、行数上限或省略设置。业务校验、点序、草稿、网络、保存和身份逻辑不变。

验证：45个XML结构解析检查通过；debug/release实际编译与release lintVital结果见assemble.log。沿用未修改逻辑的004标准504项/60suites、专项524项通过证据，本次不重新执行或扩大其含义，不新增镜像文案测试。本段原构建时点未操作设备。随后主代理已覆盖安装005并完成同一大字号深色目标复测及偏好恢复，独立原图/XML审阅见 [设备定向复验](../../device/stage-d/REPORT.md)。

版本保持com.askway.app 0.5.0/code8，签名保持既有debug/release。与004的完整314输入清单只有DiscoverFragment.kt的SHA不同；source-diff-vs-004.json提供前后SHA。其余工作及既有设备恢复事实保留，不重新开启无关验收。
