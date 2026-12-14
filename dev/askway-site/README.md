# 问途 AskWay 官网 · 3.3.0

本目录维护问途独立品牌官网源码。GitHub Actions 会执行类型检查、逻辑测试和生产构建，再将 `dist/` 发布到 GitHub Pages。官网使用 `https://litlie.zh.kg/`。首屏优先显示 WebP 海报，随后播放 8 秒静音海岸循环。点击“观看短片”才加载带钢琴、海浪声和可选中文字幕的 16 秒短片《海岸之间》。手机竖屏使用单独构图的视频和海报。

桌面滚动依次展现城市开场、可选的三站示意、日月贝建筑近景和行程预览。近景以滚动位置控制 3 秒特写。手机采用纵向阅读布局。系统减弱动态、省流和手动暂停会停止自动效果。用户可以点播短片，按 Esc 关闭并返回观看入口。

工作台支持条件核对、候选比较、采用、放弃和一次撤销。二维地图按颜色合并街区路径，生成行程后再加载时间线动效。

## 本地运行

已有依赖可直接使用，不需要重新安装。每个 PowerShell 终端先限定进程级临时、缓存和浏览器目录：

```powershell
$siteRoot = (Get-Location).Path
$env:TEMP = Join-Path $siteRoot '.agent_tmp'
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:APPDATA = Join-Path $siteRoot '.agent_tmp/appdata'
$env:LOCALAPPDATA = Join-Path $siteRoot '.agent_tmp/localappdata'
$env:XDG_CONFIG_HOME = Join-Path $siteRoot '.agent_cache/config'
$env:XDG_CACHE_HOME = Join-Path $siteRoot '.agent_cache'
$env:npm_config_cache = Join-Path $siteRoot '.agent_cache/npm'
New-Item -ItemType Directory -Force -Path $env:TEMP,$env:APPDATA,$env:LOCALAPPDATA,$env:XDG_CONFIG_HOME,$env:npm_config_cache | Out-Null
npm run dev
```

开发地址为 http://127.0.0.1:5173/。构建与本地静态同步：

```powershell
npm run typecheck
npm run build
npm run preview
```

默认预览 http://127.0.0.1:4173/；`PORT` 可选择其它本地端口。通过 HTTP 查看页面。发布流程见 [自动部署工作流](../../../.github/workflows/deploy-site.yml)。

## 配置与实现

- `site.config.mjs`：域名、basename、邮箱、Android 软件版本及下载状态。
- `src/features/cinematic/`：四段文案、确定性进度、一个 rAF 控制器、媒体与文案交接、实际卡内媒体矩形。
- `src/motion/`：会话暂停偏好、系统减少动态、省流、后台和连续展示 owner。
- `src/features/experience/ui/JourneyPreview.tsx`：使用真实候选的只读预览，SVG、HTML 与估算来自同一份方案。
- `src/features/experience/domain/`、`state/`：规则解析、规划、版本围栏、采用与撤销，展示动画不修改这些状态。
- `src/features/experience/map/`、`scene/`：公开 WGS84 参考点、二维地图、三维场景、生命周期与回退。
- [短片组件](src/features/cinematic/CoastFilm.tsx) 管理开场循环、近景定位和点播对话框。构建时直接使用 [视频与海报清单](public/assets/cinematic/film.json) 中的成品。字幕见 [askway-zh.vtt](public/assets/cinematic/askway-zh.vtt)。
- [离线渲染脚本](scripts/render-coast-film.mjs) 和 [着色器](scripts/coast-film.frag) 生成横竖版视频、海报及特写。重制时将 `TEST_BROWSER` 和 `FFMPEG_PATH` 分别指向支持 WebGL 2 的 Chromium 和支持 libx264 的 FFmpeg。运行 `node scripts/render-coast-film.mjs --preview` 将预览帧写入 `.agent_tmp/coast-film/`，去掉 `--preview` 后生成正式资源和清单。

网页展示示例使用合法请求版本，实际例子为城市阳台 → 海滨公园 → 日月贝，180 分钟预算、142 分钟规则估算、38 分钟余量。首页的海滨公园 → 香炉湾 → 日月贝明确属于路线示意。

官网 3.3.0 与应用 0.5.0 分别管理。官网演示使用公开参考资料；`publicDownloadAvailable=true`，下载入口指向 GitHub Releases `v0.5.0` 的 Android 真机包、Windows 安装包与其余附件，配置见 [`src/site.config.mjs`](src/site.config.mjs) 的 `software` 字段。换版本时同步 `version`、`downloadUrl`、`releasesUrl` 与 `downloads[].url`。未知费用、开放、入口和无障碍信息逐项保留未知状态。

## 验证与交付

[3.2实施计划](docs/upgrade/cinematic-refresh-plan.md)、[3.2验收报告](docs/upgrade/cinematic-refresh-verification.md)、[3.1回退说明](docs/upgrade/cinematic-refresh-rollback.md)、[设计指南](docs/design/问途官网深度改进指南.md)、[资源账本](docs/assets/ledger.md)。3.1 历史记录保留在 [视觉验收](docs/upgrade/visual-refresh-verification.md)，3.0 见 [写实验收](docs/upgrade/realism-v3-verification.md)。

3.3.0 的[桌面首屏](delivery/coastal-film/desktop.jpg)、[手机首屏](delivery/coastal-film/mobile.jpg)和[验证记录](delivery/coastal-film/results.json)与本地构建对应。上版记录见 [3.2.1 空间转场验收](docs/upgrade/motion-continuity-verification.md)。

```powershell
npm test
npm run test:experience
npm run test:cinematic
npm run test:static
npm run test:browser
npm run test:regressions
npm run test:download
npm run test:workbench
npm run test:scene
npm run test:visual
npm run test:cinematic:browser
node tests/cinematic/film-browser.mjs
node tests/cinematic/continuity-browser.mjs
node tests/experience/realism-browser.mjs
```

浏览器 runner 使用现有 Edge，`TEST_URL` / `TEST_BROWSER` 可指定本地服务及兼容 Chromium。profile、下载、崩溃、临时文件和缓存均放工程目录，并检查实际路径与链接。质量检查使用现有 axe/Lighthouse；性能测量须在其它浏览器任务结束后独立运行。

```powershell
$env:QUALITY_OUTDIR = 'delivery/cinematic-refresh/final/accessibility'
node tests/experience/quality.mjs --axe-only
# 三次 Lighthouse 分别使用独立 QUALITY_OUTDIR，再运行 --lighthouse-only。
node scripts/capture-cinematic.mjs
node scripts/record-cinematic.mjs
node scripts/record-cinematic.mjs --measure
node scripts/record-cinematic.mjs --measure --mobile
node scripts/measure-presentation-scene.mjs
```

本次验证使用 Chromium 151、模拟视口和受控输入。真实手机、Safari、真实 INP、硬件 GPU 帧率及实际 200% 浏览器缩放仍待实测。摄影和渐变背景上的部分文字对比度需要人工判断。
