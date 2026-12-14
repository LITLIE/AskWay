# AskWay 0.5.0 项目报告构建说明

本目录从零生成结项报告 `docs/结项/问途AskWay_项目报告.docx`，不使用任何旧版 `.docx` 骨架或归档脚本。正文叙事、数据字典、追踪矩阵与截图映射在 `report_content.py`；PRS V1.2 解析、Word 样式、图版分节、截图裁切、目录回填与校验在 `build_report.py`。

## 依赖与环境

- `uv` 与 Python 3；按命令临时加载 `python-docx` 和 `pillow`，不改仓库清单或锁文件。
- LibreOffice（`soffice`）与 Poppler（`pdftotext`、`pdfinfo`）。
- 字体：`Noto Serif CJK SC`、`Noto Sans CJK SC`、`Inter`、`JetBrains Mono`。

## 构建命令

正式构建（严格模式）：

```bash
uv run --with python-docx --with pillow python docs/结项/tools/build_report.py
```

设计图尚未齐全时，仅做结构与目录自测：

```bash
uv run --with python-docx --with pillow python docs/结项/tools/build_report.py --allow-missing-diagrams
```

`--allow-missing-diagrams` 只对缺失或无效的设计图在内存中绘制精确 `16:10`（`1600×1000`）或 `16:9`（`1600×900`）结构示意框，不写入 `diagrams/`。不传该参数时执行严格校验：

- 14 张设计图 `docs/结项/diagrams/fig*.png` 全部存在，纵横比精确匹配 `theme.py` 的 `FIG_META`/`CANVAS`，分辨率不低于逻辑尺寸；当前 2× 出图（`3200×2000`、`3200×1800`）通过校验。
- 14 张实测截图全部存在且可解码，来源路径与 `report_content.py` 中 `SCREENSHOTS` 一一对应。

## 两遍目录与分页校验

1. 第一遍从 `Document()` 生成临时 DOCX，用 `soffice --headless --convert-to pdf` 转为系统临时目录中的 PDF，再用 `pdftotext` 扫描正文 H1/H2 的实际印刷页码。
2. 第二遍回填静态目录页码（固定行高、右对齐点导引），写入 Word TOC 域 `TOC \o "1-2" \h \z \u` 与 `w:updateFields` 标记，再次转临时 PDF。
3. 第二遍校验以下条件，全部通过后才写入最终 `docs/结项/问途AskWay_项目报告.docx`：
   - 封面 1 页且无页眉页脚；前置页罗马页码连续；正文阿拉伯页码从 1 连续递增；
   - 47 条 H1/H2 目录页码与正文实际页码 100% 一致且单调递增；
   - 7 组横向图版各占连续 2 页，共 14 个横向页；一页一图、图宽 26.0 cm、图注与图同页；
   - 14 张设计图与 14 张实测截图全部嵌入（DOCX 共 28 个内联图片），7 个横向分节；
   - PRS V1.2 原表 41/41、BR 10/10、FR 16/16（每条 9 个原字段，共 144 字段）、UI 5/5、ENV 5/5、NFR 12/12、IF 7/7、DATA 6/6、附录 A.1–A.5 与 B.1–B.4 完整。

临时 DOCX、PDF、LibreOffice 配置目录均在系统临时目录创建，构建结束后删除；仓库内只保留最终报告 DOCX。构建结束会打印总页数、封面/前置/正文页数、目录一致性、14 图与 14 截图状态及 PRS 完整度。

## 输入与截图处理

- 需求真源：`docs/需求/AskWay-RD-PRS_V1.2_产品需求规格说明书.docx`（第 2 章完整解析并保留）。
- 设计盘点：`docs/结项/tools/design_inventory.md`（只读事实参考）。
- 设计图真源：`docs/结项/diagrams/theme.py` 与 14 张 `fig*.png`；构建器只读，不修改图文件。
- 截图来源：`dev/docs/product-experience-2026-11-29/` 与 `dev/docs/release-hardening-2026-12-10/`。
- 长网页截图（`desktop-plan`、`web-app-v3-count-fixed`、`desktop-discover`、`admin-editorial`）用 Pillow 在内存中裁切首屏，图注保留“局部”和日期；其余手机竖屏图保持原始比例，按 2 列并排，不作拉伸。

## 视觉与版式

- 色板与 `theme.py` 对齐：深海蓝 `#082D3D`、主蓝 `#0B6E99`、暖金 `#E8A33D`、暖陶土 `#B85038`/`#8A3527`、正文 `#173441`、次正文 `#52646D`、隔行 `#F6F5F0`、边框 `#D7DEE0`。
- 所有可见文本在样式和 run 上显式设置 `w:ascii`、`w:hAnsi`、`w:eastAsia`；H1 使用 `Noto Serif CJK SC` 20 pt 深海蓝、段下细线与段前分页；H2/H3 使用 `Noto Sans CJK SC` 粗体；正文 10.5 pt、1.55 行距，Latin/数字使用 `Inter`，代码与表名使用 `JetBrains Mono`。
- 表格为无竖线三线表：深海蓝表头白字、隔行 `#F6F5F0`、表头跨页重复 `tblHeader`、行禁止跨页拆裂 `cantSplit`，表题位于表上并 `keep_with_next`。
- 提示框为 1×1 无外框单元格 + 左侧 3 pt 色条：深海蓝为口径声明，暖陶土为边界/未验收风险，暖金为核心结论。
- 7 组横向分节顺序：`2-1+2-2`、`3-1+3-2`、`3-3+3-4`、`4-1+4-2`、`4-3+4-4`、`4-5+4-6`、`4-7+4-8`。

## 工程测试复现

报告构建只校验文档结构与证据引用，不替代工程测试。服务端、Web、Desktop、Android、Caddy 与本地端到端命令以 `dev/README.md` 为准，例如：

```bash
# dev/askway-server
npm ci && npm run build && npm test -- --test-concurrency=2

# dev/askway-web
npm ci && node --test tests/*.cjs && npm run build

# dev/askway-desktop
npm ci && node --test tests/connection.test.cjs

# dev/askway-android（Windows / JDK 21 / SDK 34）
./gradlew.bat --no-daemon :app:testDebugUnitTest
```

真实高德调用需单独授权；不得把 `.env`、签名私钥、业务数据库、安装包载荷或真实用户数据写入仓库。报告第 4.5 节和附录 B 已列出三套测试口径及不可合并规则。
