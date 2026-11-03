# 问途 AskWay

商讨式 AI 导游。本仓库是课程小组的交付包：立项材料在根目录，可运行的三端代码在 [`dev/`](dev/README.md)。

## 从这里开始

| 要做的事 | 文档 |
|---|---|
| 第一次拉代码、配 Key、在本机跑起来 | [dev/组员共创指南.md](dev/组员共创指南.md) |
| 当前能力、构建与验证 | [dev/README.md](dev/README.md) |
| 分工与协作 | [01_团队章程.md](01_团队章程.md) |
| 怎么参与改动 | [CONTRIBUTING.md](CONTRIBUTING.md) |

立项正文是 [03_立项建议书.md](03_立项建议书.md)。调查、PPT、符合性评估和提交说明依次为 `02_`、`04_`、`05_`、`06_`。公开资料核查在 [`资料依据/`](资料依据/)。

## 目录

```text
01_ … 06_、资料依据/     立项文档、汇报 PPT、核查材料
make_ppt.py、make_ppt.mjs、check_gate.py
dev/askway-server/      Node 22 + Express + SQLite
dev/askway-web/         Vite + React
dev/askway-android/     Gradle / Kotlin
dev/scripts/            本地启动、构建、校验
```

安装包不在Git里。当前0.4.2路线升级包的取包和校验见 [dev/交付/AskWay-0.4.2-route-upgrade/](dev/交付/AskWay-0.4.2-route-upgrade/)，[路线升级验收报告](dev/docs/route-upgrade-2026-10-31/REPORT.md)记录真实接口、地图渲染、回归和回滚证据。Android通过「问途｜行程｜我的」完成规划、调整、保存和现场游览；新增驾车/打车、真实几何片段与缺口、转向步骤、候选比较采用撤销及单次补拉。2026-11-03用户已确认Redmi Note 10 Pro / Android15 / 应用0.4.2真机核验通过。旧交付记录保留供升级对照。

## 环境

- Node.js 22，版本见 [`dev/.nvmrc`](dev/.nvmrc)
- 构建 Android 时另需 JDK 21、Android compileSdk 34
- 凭据只留在本机。从各端的 `.env.example`、`local.properties.example`、`keystore.properties.example` 复制，不要提交填好的文件

具体命令写在 [dev/README.md](dev/README.md)。
