# Chromium 浏览器验收

运行时间：2026-12-10 14:38:05 UTC  
结果文件：[result.json](product/result.json)

## 结果

- 119 项断言全部通过，`pageErrors` 为空。
- 响应式矩阵共 100 个组合：360、390、768、1280、1440 像素；浅色/深色；标准/大字号；发现、社区、我的、行程、问途页面。
- 手机导航检查了视口底边、安全区留白；360 像素深色大字号下，规划输入框和发送按钮保持在固定导航上方。
- 其余流程覆盖访客阅读精选、真实注册、收藏、编辑精选路线并应用到草稿、生成并保存行程、媒体上传与审核、帖子互动、权限隔离、分享隐私预览、设置持久化、窄屏登录错误、未提交输入恢复和新建旅行确认。
- 使用真实 headless Chromium、一次性账号和隔离数据库；地图与规则服务使用本地实现，外网请求由浏览器路由拦截。

## 截图

- [桌面发现页](product/desktop-discover.png)
- [桌面规划结果](product/desktop-plan.png)
- [社区讨论](product/community-detail.png)
- [手机 360×900 深色大字号规划页](product/mobile-dark-large.png)
- [管理端精选编辑](product/admin-editorial.png)

手机图按 360×900 实际视口截取，规划输入和发送控件可见。此前的全页截图会把固定导航绘制在长页面中段；当前截图和新增断言都按真实视口位置验收。

本证据只覆盖 Chromium 中的 Web 行为，不代表 Windows Electron 安装器、Android View 或实机发布验收。
