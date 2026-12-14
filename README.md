# 问途 AskWay

商讨式 AI 导游。本仓库是课程小组的交付包：立项与需求文档在 [`docs/`](docs/README.md)，可运行的三端代码在 [`dev/`](dev/README.md)。

品牌官网已与项目源码统一管理，访问 [litlie.zh.kg](https://litlie.zh.kg)，源码位于 [`dev/askway-site/`](dev/askway-site/README.md)，由 GitHub Actions 构建并发布到 GitHub Pages。

## 从这里开始

| 要做的事 | 文档 |
|---|---|
| 第一次拉代码、配 Key、在本机跑起来 | [dev/组员共创指南.md](dev/组员共创指南.md) |
| 当前能力、构建与验证 | [dev/README.md](dev/README.md) |
| 接手状态、验收范围与回退边界 | [HANDOFF.md](HANDOFF.md) |
| 文档总览 | [docs/README.md](docs/README.md) |
| 分工与协作 | [docs/立项/01_团队章程.md](docs/立项/01_团队章程.md) |
| 怎么参与改动 | [CONTRIBUTING.md](CONTRIBUTING.md) |

立项正文是 [docs/立项/03_立项建议书.md](docs/立项/03_立项建议书.md)。调查、PPT、符合性评估和提交说明依次为 `docs/立项/` 下的 `02_`、`04_`、`05_`、`06_`。公开资料核查在 [`docs/立项/资料依据/`](docs/%E7%AB%8B%E9%A1%B9/%E8%B5%84%E6%96%99%E4%BE%9D%E6%8D%AE)。产品需求规格说明书见 [`docs/需求/`](docs/%E9%9C%80%E6%B1%82)。

## 目录

```text
docs/立项/              立项文档、汇报 PPT、核查材料（01–06、资料依据/）
docs/立项/tools/        make_ppt.py、make_ppt.mjs、check_gate.py
docs/需求/              产品需求规格说明书（PRS）
dev/askway-server/      Node 22 + Express + SQLite
dev/askway-web/         Vite + React
dev/askway-site/        品牌官网源码、素材与构建配置
dev/askway-android/     Gradle / Kotlin
dev/askway-desktop/     Electron Windows 客户端
dev/scripts/            本地启动、构建、校验
```

安装包以 Git LFS 指针入库，克隆后先执行 `git lfs pull`。当前 0.5.0 的取包、校验和使用说明见 [dev/交付/AskWay-0.5.0-product-experience/](dev/交付/AskWay-0.5.0-product-experience/README.md)，接手状态见 [HANDOFF.md](HANDOFF.md)。

## 环境

- Node.js 22，版本见 [`dev/.nvmrc`](dev/.nvmrc)
- 构建 Android 时另需 JDK 21、Android compileSdk 34
- 凭据只留在本机。从各端的 `.env.example`、`local.properties.example`、`keystore.properties.example` 复制，不要提交填好的文件

具体命令写在 [dev/README.md](dev/README.md)。
