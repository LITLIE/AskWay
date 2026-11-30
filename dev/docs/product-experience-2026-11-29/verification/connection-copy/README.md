# 普通用户连接提示修正（2026-11-30）

GlobalFeedback断线横幅原先要求用户访问localhost并执行npm开发命令。现改为检查服务电脑、同一局域网及“我的”中的服务连接，保留重试按钮。共享请求客户端的网络错误同样改为这一入口；超时提示只说明服务可能仍在处理，不在普通页面暴露模型诊断，也不保证请求一定仍在运行。

仅修改展示文案；没有改变请求超时、认证、重试或草稿状态逻辑。全src扫描确认普通用户提示不再含localhost:3000、npm run dev或模型推理原因。

实际运行相关state-regressions 50/50、ui-regressions 35/35通过；TypeScript检查与Vite生产构建通过。复用已有UI harness渲染offline横幅，已读到新文案；未新增镜像断言测试，未重新跑全部372项。372项记录对应此前路线计数修复时点。

生产bundle为index-CNr1okV0.js。Windows包复用此构建重新生成，ASAR文件完整性另记windows-artifacts.json。新包未安装，历史安装、升级、卸载结果仍只对应83e9344e…包。
