# 《问途 AskWay 项目报告》构建说明

## 正式生成

在仓库根目录执行：

```bash
uv run --with python-docx --with pillow python docs/结项/tools/build_report.py
```

脚本会：

1. 使用仓库内 11 KB 的 `report_style_skeleton.docx` 样式骨架；
2. 读取 PRS V1.2、立项材料和仓库内的 `design_inventory.md`；
3. 校验 14 张设计图和 14 张界面截图是否齐全；
4. 生成 `docs/结项/问途AskWay_项目报告.docx`；
5. 用 LibreOffice 转临时 PDF，扫描正文页码并回填静态目录；
6. 重新生成并转换临时 PDF 做页数与渲染验证，报告表格、图片和目录统计。

验证用 PDF 只存在于临时目录，不会写入 `docs/结项/`。

Word 打开文档后会依据 `TOC \\o "1-3"` 与 `updateFields` 刷新自动目录。

## 图表未齐时的自测

```bash
uv run --with python-docx --with pillow python docs/结项/tools/build_report.py \
  --allow-missing-diagrams --no-pdf
```

该模式仍生成 `.docx`，但缺失图片以占位框显示、目录页码显示为 `—`，仅用于验证
脚本、PRS 完整合并和文档结构。设计图齐备后应重新执行正式生成命令。

## 结构文件

- `build_report.py`：解析上游文档、生成 Word、分页与目录两遍、PDF 验证。
- `report_style_skeleton.docx`：不含正文、图片的纯样式骨架，小于 50 KB。
- `report_content.py`：第 1、3、4、5 章正文数据、图片映射与成员分工。
- `design_inventory.md`：仓库内 0.5.0 架构、数据表、模块与测试事实盘点。

脚本不会修改 PRS、设计盘点、截图或 `docs/结项/diagrams/` 中的任何文件。
