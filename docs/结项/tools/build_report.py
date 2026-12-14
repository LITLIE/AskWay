#!/usr/bin/env python3
"""构建《问途 AskWay 项目报告》Word 终稿。

用法：
  uv run --with python-docx --with pillow python docs/结项/tools/build_report.py
  uv run --with python-docx --with pillow python docs/结项/tools/build_report.py \
      --allow-missing-diagrams

生成内容严格读取 PRS V1.2、立项材料和仓库内设计盘点。设计图缺失时，
只有显式传入 --allow-missing-diagrams 才插入占位框并继续自测。
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from io import BytesIO
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Iterable, Sequence

from docx import Document
from docx.document import Document as DocumentObject
from docx.enum.section import WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_ROW_HEIGHT_RULE, WD_TABLE_ALIGNMENT
from docx.enum.text import (
    WD_ALIGN_PARAGRAPH,
    WD_LINE_SPACING,
    WD_TAB_ALIGNMENT,
    WD_TAB_LEADER,
)
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from lxml import etree
from PIL import Image

sys.dont_write_bytecode = True

import report_content as C


ROOT = Path(__file__).resolve().parents[3]
DEFAULT_SKELETON = ROOT / "docs/结项/tools/report_style_skeleton.docx"
DEFAULT_PRS = ROOT / "docs/需求/AskWay-RD-PRS_V1.2_产品需求规格说明书.docx"
DEFAULT_INVENTORY = ROOT / "docs/结项/tools/design_inventory.md"
DEFAULT_DIAGRAMS = ROOT / "docs/结项/diagrams"
DEFAULT_SCREENSHOTS = ROOT / "dev/docs/product-experience-2026-11-29"
DEFAULT_OUTPUT = ROOT / "docs/结项/问途AskWay_项目报告.docx"

SCREENSHOT_CROPS = {
    # 375×2451 的长页面在 A4 多列中无法整张辨识；保留首屏导航与条件摘要。
    "browser/product/mobile-dark-large.png": 760,
}

BLUE = "185FA5"
LIGHT_BLUE = "E8F0FE"
GRID = "CBD5E1"
INK = RGBColor(15, 23, 42)
MUTED = RGBColor(71, 85, 105)
BLUE_TEXT = RGBColor(24, 95, 165)
RED_TEXT = RGBColor(185, 28, 28)
BODY_FONT_CN = "宋体"
HEADING_FONT_CN = "黑体"
BODY_FONT_EN = "Times New Roman"
HEADING_FONT_EN = "Arial"


def norm_title(text: str) -> str:
    return re.sub(r"\s+", "", text or "").strip()


def norm_for_search(text: str) -> str:
    return re.sub(r"[^\w\u4e00-\u9fff]+", "", text or "", flags=re.UNICODE).lower()


def clean_md(text: str) -> str:
    text = text.replace("<br>", "\n").replace("<br/>", "\n").replace("<br />", "\n")
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1（\2）", text)
    text = text.replace("**", "").replace("`", "")
    text = text.replace("\\|", "｜")
    return text.strip()


def set_run_font(
    run,
    *,
    cn: str = BODY_FONT_CN,
    en: str = BODY_FONT_EN,
    size: float | None = None,
    bold: bool | None = None,
    color: RGBColor | None = None,
) -> None:
    run.font.name = en
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), en)
    rfonts.set(qn("w:hAnsi"), en)
    rfonts.set(qn("w:eastAsia"), cn)
    rfonts.set(qn("w:cs"), en)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def set_style_font(style, cn: str, en: str, size: float, bold: bool = False) -> None:
    style.font.name = en
    style.font.size = Pt(size)
    style.font.bold = bold
    rpr = style.element.get_or_add_rPr()
    rfonts = rpr.rFonts
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rpr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), en)
    rfonts.set(qn("w:hAnsi"), en)
    rfonts.set(qn("w:eastAsia"), cn)
    rfonts.set(qn("w:cs"), en)


def clear_paragraph(paragraph) -> None:
    p = paragraph._element
    for child in list(p):
        if child.tag == qn("w:pPr"):
            continue
        p.remove(child)


def set_cell_shading(cell, fill: str) -> None:
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)
    shd.set(qn("w:val"), "clear")


def set_cell_margins(cell, top=70, start=100, bottom=70, end=100) -> None:
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for tag, value in (("top", top), ("left", start), ("bottom", bottom), ("right", end)):
        node = tc_mar.find(qn(f"w:{tag}"))
        if node is None:
            node = OxmlElement(f"w:{tag}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color: str = GRID, size: int = 6) -> None:
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.find(qn("w:tblBorders"))
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = borders.find(qn(f"w:{edge}"))
        if el is None:
            el = OxmlElement(f"w:{edge}")
            borders.append(el)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), str(size))
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)


def remove_table_style(table) -> None:
    """与纯样式骨架保持一致：不继承 Normal Table 的额外单元格默认值。"""
    tbl_pr = table._tbl.tblPr
    for element in list(tbl_pr.findall(qn("w:tblStyle"))):
        tbl_pr.remove(element)


def clear_table_borders(table) -> None:
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.find(qn("w:tblBorders"))
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = borders.find(qn(f"w:{edge}"))
        if el is None:
            el = OxmlElement(f"w:{edge}")
            borders.append(el)
        el.set(qn("w:val"), "nil")


def repeat_table_header(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def prevent_row_split(row) -> None:
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    cant_split.set(qn("w:val"), "true")
    tr_pr.append(cant_split)


def set_table_fixed_layout(
    table,
    widths_cm: Sequence[float],
    *,
    cell_padding: tuple[int, int, int, int] = (70, 100, 70, 100),
) -> None:
    if len(widths_cm) != len(table.columns):
        raise ValueError(
            f"表格列宽数量不匹配：{len(widths_cm)} 个宽度 / {len(table.columns)} 列"
        )
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl_pr = table._tbl.tblPr
    layout = tbl_pr.find(qn("w:tblLayout"))
    if layout is None:
        layout = OxmlElement("w:tblLayout")
        tbl_pr.append(layout)
    layout.set(qn("w:type"), "fixed")
    tbl_w = tbl_pr.find(qn("w:tblW"))
    if tbl_w is None:
        tbl_w = OxmlElement("w:tblW")
        tbl_pr.append(tbl_w)
    tbl_w.set(qn("w:w"), str(int(sum(widths_cm) * 567)))
    tbl_w.set(qn("w:type"), "dxa")
    grid = table._tbl.tblGrid
    grid_cols = list(grid.gridCol_lst)
    for idx, width in enumerate(widths_cm):
        if idx < len(grid_cols):
            grid_cols[idx].set(qn("w:w"), str(int(width * 567)))
    for row in table.rows:
        for idx, cell in enumerate(row.cells):
            if idx < len(widths_cm):
                cell.width = Cm(widths_cm[idx])
                top, start, bottom, end = cell_padding
                set_cell_margins(cell, top=top, start=start, bottom=bottom, end=end)


def add_field_run(paragraph, instruction: str, result: str = "") -> None:
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {instruction} "
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend([begin, instr, separate])
    if result:
        text_run = paragraph.add_run(result)
        set_run_font(text_run, size=9, color=MUTED)
    end_run = paragraph.add_run()
    end_run._r.append(end)


def set_page_numbering(section, fmt: str, start: int) -> None:
    sect_pr = section._sectPr
    pg_num = sect_pr.find(qn("w:pgNumType"))
    if pg_num is None:
        pg_num = OxmlElement("w:pgNumType")
        sect_pr.append(pg_num)
    pg_num.set(qn("w:fmt"), fmt)
    pg_num.set(qn("w:start"), str(start))


def add_paragraph_bottom_border(paragraph, color: str = GRID) -> None:
    p_pr = paragraph._p.get_or_add_pPr()
    p_bdr = p_pr.find(qn("w:pBdr"))
    if p_bdr is None:
        p_bdr = OxmlElement("w:pBdr")
        p_pr.append(p_bdr)
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "2")
    bottom.set(qn("w:color"), color)
    p_bdr.append(bottom)


def add_shaded_paragraph(
    doc: DocumentObject,
    text: str,
    *,
    fill: str = "F8FAFC",
    color: RGBColor = MUTED,
    bold: bool = False,
) -> object:
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(4)
    p_pr = p._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:fill"), fill)
    p_pr.append(shd)
    borders = OxmlElement("w:pBdr")
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "6")
        el.set(qn("w:space"), "5")
        el.set(qn("w:color"), GRID)
        borders.append(el)
    p_pr.append(borders)
    run = p.add_run(text)
    set_run_font(run, size=9, bold=bold, color=color)
    return p


@dataclass
class Block:
    kind: str
    text: str = ""
    level: int = 0
    table_index: int | None = None


@dataclass
class SequenceScene:
    letter: str
    panels: list[Image.Image]


def white_horizontal_bands(
    image: Image.Image,
    *,
    threshold: int = 245,
    min_height: int = 10,
    margin_x: int = 0,
    row_white_value: float = 254.95,
) -> list[tuple[int, int, int]]:
    """返回近似无元素的水平白带，坐标为原图绝对行号。"""
    gray = image.convert("L")
    if margin_x:
        gray = gray.crop((margin_x, 0, max(margin_x + 1, gray.width - margin_x), gray.height))
    binary = gray.point(lambda value: 255 if value >= threshold else 0)
    profile = binary.resize((1, binary.height), Image.Resampling.BOX)
    data = getattr(profile, "get_flattened_data", profile.getdata)
    rows = [value >= row_white_value for value in data()]
    bands: list[tuple[int, int, int]] = []
    start = None
    for idx, is_white in enumerate(rows):
        if is_white and start is None:
            start = idx
        elif not is_white and start is not None:
            if idx - start >= min_height:
                bands.append((start, idx - 1, idx - start))
            start = None
    if start is not None and len(rows) - start >= min_height:
        bands.append((start, len(rows) - 1, len(rows) - start))
    return bands


def trim_white_edges(image: Image.Image, *, max_trim: int = 48) -> Image.Image:
    """仅裁掉面板上下连续纯白行，保留所有文字与卡片边界。"""
    bands = white_horizontal_bands(
        image, threshold=245, min_height=1, margin_x=0, row_white_value=254.95
    )
    top = 0
    bottom = image.height
    for start, end, _ in bands:
        if start == 0:
            top = min(end + 1, max_trim)
        if end == image.height - 1:
            bottom = max(start, image.height - max_trim)
    if bottom <= top:
        return image
    return image.crop((0, top, image.width, bottom))


def split_sequence_scenes(image: Image.Image, *, max_panel_height_px: int) -> list[SequenceScene]:
    """按全宽纯白场景边界切分；过高场景再在无元素白带处温和续切。"""
    height = image.height
    bands = white_horizontal_bands(image, threshold=245, min_height=18, margin_x=0)
    scene_cuts = [
        band
        for band in bands
        if 0.08 * height < band[0] < height - 20
    ]
    raw_panels: list[Image.Image] = []
    start = 0
    for cut_start, cut_end, _ in scene_cuts:
        if cut_start - start >= 120:
            raw_panels.append(
                trim_white_edges(image.crop((0, start, image.width, cut_start)))
            )
        start = cut_end + 1
    if not raw_panels:
        raw_panels = [image]

    scenes: list[SequenceScene] = []
    for scene_idx, panel in enumerate(raw_panels):
        pieces: list[Image.Image] = []
        offset = 0
        while panel.height - offset > max_panel_height_px:
            current = panel.crop((0, offset, panel.width, panel.height))
            bands = white_horizontal_bands(
                current,
                threshold=245,
                min_height=10,
                margin_x=12,
                row_white_value=253.0,
            )
            limit = max_panel_height_px
            guard = max(80, int(max_panel_height_px * 0.18))
            candidates = [
                band
                for band in bands
                if guard <= band[0] and band[1] < min(limit, current.height - 40)
            ]
            if not candidates:
                raise ValueError(
                    f"序列图场景 {chr(65 + scene_idx)} 超高，且未找到可安全切分的无元素白带"
                )
            target = max_panel_height_px * 0.60
            chosen = max(
                candidates,
                key=lambda band: band[2] * 2 - abs((band[0] + band[1]) / 2 - target),
            )
            pieces.append(trim_white_edges(current.crop((0, 0, current.width, chosen[0]))))
            offset += chosen[1] + 1
        pieces.append(trim_white_edges(panel.crop((0, offset, panel.width, panel.height))))
        scenes.append(SequenceScene(chr(65 + scene_idx), pieces))
    return scenes


class PRSDocument:
    """按 Word 正文顺序读取 PRS 的标题、段落和表格。"""

    def __init__(self, path: Path):
        self.path = path
        self.doc = Document(str(path))
        self.tables = self.doc.tables
        self.blocks: list[Block] = []
        table_by_element = {tbl._tbl: idx for idx, tbl in enumerate(self.tables)}
        for child in self.doc.element.body:
            tag = etree.QName(child).localname
            if tag == "p":
                style = child.xpath("./w:pPr/w:pStyle/@w:val")
                style_name = style[0] if style else ""
                text = "".join(child.xpath(".//w:t/text()")).strip()
                drawings = len(child.xpath(".//w:drawing"))
                if drawings:
                    self.blocks.append(Block("image", text=text))
                    continue
                if not text:
                    continue
                level = 0
                if style_name in {"1", "2", "3"}:
                    level = int(style_name)
                elif style_name.lower().startswith("heading"):
                    match = re.search(r"(\d+)$", style_name)
                    if match:
                        level = int(match.group(1))
                if style_name.lower().startswith("toc"):
                    continue
                if level:
                    self.blocks.append(Block("heading", text=text, level=level))
                else:
                    self.blocks.append(Block("para", text=text))
            elif tag == "tbl":
                self.blocks.append(
                    Block("table", table_index=table_by_element.get(child))
                )
        self.heading_positions: dict[str, int] = {}
        for idx, block in enumerate(self.blocks):
            if block.kind == "heading":
                self.heading_positions.setdefault(norm_title(block.text), idx)

    def heading_index(self, title: str) -> int:
        key = norm_title(title)
        if key not in self.heading_positions:
            raise KeyError(f"PRS 中未找到章节：{title}")
        return self.heading_positions[key]

    def section(self, title: str) -> list[Block]:
        idx = self.heading_index(title)
        level = self.blocks[idx].level
        result: list[Block] = []
        for block in self.blocks[idx + 1 :]:
            if block.kind == "heading" and block.level <= level:
                break
            result.append(block)
        return result

    def paragraphs(self, title: str) -> list[str]:
        return [
            block.text
            for block in self.section(title)
            if block.kind == "para" and block.text.strip()
        ]

    def first_table(self, title: str) -> int:
        for block in self.section(title):
            if block.kind == "table" and block.table_index is not None:
                return block.table_index
        raise KeyError(f"章节 {title} 未找到表格")

    def table_rows(self, idx: int) -> list[list[str]]:
        rows: list[list[str]] = []
        for row in self.tables[idx].rows:
            cells: list[str] = []
            seen = set()
            for cell in row.cells:
                key = id(cell._tc)
                if key in seen:
                    continue
                seen.add(key)
                text = "\n".join(
                    p.text.strip() for p in cell.paragraphs if p.text.strip()
                )
                cells.append(text)
            rows.append(cells)
        return rows


def parse_markdown_table(lines: Sequence[str], start: int) -> tuple[list[list[str]], int]:
    rows: list[list[str]] = []
    i = start
    while i < len(lines) and not lines[i].strip().startswith("|"):
        i += 1
    while i < len(lines) and lines[i].strip().startswith("|"):
        raw = lines[i].strip().strip("|")
        cells = [clean_md(part.strip()) for part in re.split(r"(?<!\\)\|", raw)]
        if not all(re.fullmatch(r":?-{2,}:?", cell.replace(" ", "")) for cell in cells):
            rows.append(cells)
        i += 1
    return rows, i


@dataclass
class DBTable:
    name: str
    cn_name: str
    purpose: str
    notes: list[str]
    rows: list[list[str]]


class Inventory:
    def __init__(self, path: Path):
        self.path = path
        self.lines = path.read_text(encoding="utf-8").splitlines()
        self.tables = self._parse_db_tables()
        self.table_list = self._parse_table_list()

    def _parse_db_tables(self) -> list[DBTable]:
        result: list[DBTable] = []
        heading_re = re.compile(r"^####\s+2\.[34]\.\d+\s+`([^`]+)`")
        indexes = [
            i for i, line in enumerate(self.lines) if heading_re.match(line.strip())
        ]
        for pos, start in enumerate(indexes):
            match = heading_re.match(self.lines[start].strip())
            assert match
            name = match.group(1)
            end = indexes[pos + 1] if pos + 1 < len(indexes) else len(self.lines)
            for j in range(start + 1, end):
                if re.match(r"^#{1,3}\s+", self.lines[j].strip()):
                    end = j
                    break
            chunk = self.lines[start + 1 : end]
            purpose = ""
            for line in chunk:
                if "作用：" in line:
                    purpose = clean_md(line.split("作用：", 1)[1])
                    break
            table_start = next(
                (i for i, line in enumerate(chunk) if line.strip().startswith("|")),
                None,
            )
            if table_start is None:
                raise ValueError(f"{name} 缺少字段表")
            md_rows, table_end = parse_markdown_table(chunk, table_start)
            if not md_rows:
                raise ValueError(f"{name} 字段表为空")
            headers = md_rows[0]
            if len(headers) < 4:
                raise ValueError(f"{name} 字段表不是四列：{headers}")
            rows = md_rows[1:]
            notes: list[str] = []
            for line in chunk[table_end:]:
                stripped = clean_md(line).strip()
                if stripped.startswith(("索引：", "复合主键：")):
                    notes.append(stripped)
            result.append(
                DBTable(
                    name=name,
                    cn_name=C.DB_TABLE_CN.get(name, name),
                    purpose=purpose,
                    notes=notes,
                    rows=rows,
                )
            )
        names = [item.name for item in result]
        if len(result) != 24 or len(set(names)) != 24:
            raise ValueError(f"盘点应包含 24 张唯一 SQLite 表，实际 {len(result)}")
        return result

    def _parse_table_list(self) -> list[list[str]]:
        start = next(
            i
            for i, line in enumerate(self.lines)
            if line.strip().startswith("### 2.2 24 张表清单")
        )
        rows, _ = parse_markdown_table(self.lines, start)
        if not rows or len(rows) < 25:
            raise ValueError("未读取到 24 张表总清单")
        return rows


class ReportBuilder:
    def __init__(
        self,
        *,
        prs: Path,
        inventory: Path,
        diagrams_dir: Path,
        screenshots_dir: Path,
        allow_missing: bool,
        page_map: dict[str, int] | None = None,
    ):
        self.prs_path = prs
        self.inventory_path = inventory
        self.diagrams_dir = diagrams_dir
        self.screenshots_dir = screenshots_dir
        self.allow_missing = allow_missing
        self.page_map = page_map or {}
        self.doc = Document(str(DEFAULT_SKELETON))
        self.prs = PRSDocument(prs)
        self.inventory = Inventory(inventory)
        self.headings: list[tuple[int, str]] = []
        self.chapter = 0
        self.table_count = 0
        self.figure_count = 0
        self.rendered_prs_tables: set[int] = set()
        self.missing_images: list[str] = []
        self.sequence_panel_stats: list[dict] = []
        self.toc_anchor = None
        self._setup_document()
        self._build_cover()
        self._build_toc_page()

    # ---------- global document setup ----------

    def _setup_document(self) -> None:
        styles = self.doc.styles
        for style_name in ("Heading 4", "Caption"):
            if style_name not in styles:
                styles.add_style(style_name, WD_STYLE_TYPE.PARAGRAPH)
        for name, size, bold in (
            ("Normal", 10.5, False),
            ("Heading 1", 17, True),
            ("Heading 2", 14, True),
            ("Heading 3", 12, True),
            ("Heading 4", 11, True),
            ("Caption", 9, True),
        ):
            style = styles[name]
            set_style_font(
                style,
                HEADING_FONT_CN if name.startswith("Heading") else BODY_FONT_CN,
                HEADING_FONT_EN if name.startswith("Heading") else BODY_FONT_EN,
                size,
                bold,
            )
        normal = styles["Normal"]
        normal.paragraph_format.line_spacing = 1.5
        normal.paragraph_format.space_after = Pt(0)
        for level in range(1, 5):
            style = styles[f"Heading {level}"]
            style.font.color.rgb = INK if level == 1 else BLUE_TEXT
            style.paragraph_format.keep_with_next = True
            style.paragraph_format.line_spacing = {1: 2.4, 2: 1.75, 3: 1.75, 4: 1.5}[level]
            style.paragraph_format.space_before = Pt({1: 18, 2: 14, 3: 10, 4: 8}[level])
            style.paragraph_format.space_after = Pt({1: 10, 2: 8, 3: 6, 4: 4}[level])
            style.paragraph_format.page_break_before = False
        caption = styles["Caption"]
        caption.font.color.rgb = MUTED
        caption.paragraph_format.line_spacing = 1.5
        caption.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
        caption.paragraph_format.keep_together = True
        caption.paragraph_format.space_before = Pt(3)
        caption.paragraph_format.space_after = Pt(8)

        sec = self.doc.sections[0]
        self._configure_section(sec)
        sec.different_first_page_header_footer = True
        for part in (sec.header, sec.footer, sec.first_page_header, sec.first_page_footer):
            part.is_linked_to_previous = False
            for p in part.paragraphs:
                clear_paragraph(p)

        settings = self.doc.settings.element
        compat = settings.find(qn("w:compat"))
        if compat is not None:
            for compat_setting in list(compat.findall(qn("w:compatSetting"))):
                name = compat_setting.get(qn("w:name"))
                if name == "compatibilityMode":
                    compat_setting.set(qn("w:val"), "11")
                elif name in {
                    "overrideTableStyleFontSizeAndJustification",
                    "enableOpenTypeFeatures",
                    "doNotFlipMirrorIndents",
                }:
                    compat.remove(compat_setting)
        update = OxmlElement("w:updateFields")
        update.set(qn("w:val"), "true")
        settings.append(update)

    @staticmethod
    def _configure_section(sec, *, roman: bool = False) -> None:
        sec.page_width = Cm(21.0)
        sec.page_height = Cm(29.7)
        sec.top_margin = Cm(2.54)
        sec.bottom_margin = Cm(2.54)
        sec.left_margin = Cm(2.54)
        sec.right_margin = Cm(2.54)
        sec.header_distance = Cm(1.25)
        sec.footer_distance = Cm(1.25)
        doc_grid = sec._sectPr.find(qn("w:docGrid"))
        if doc_grid is None:
            doc_grid = OxmlElement("w:docGrid")
            sec._sectPr.append(doc_grid)
        doc_grid.set(qn("w:type"), "lines")
        doc_grid.set(qn("w:linePitch"), "312")
        doc_grid.set(qn("w:charSpace"), "0")
        if roman:
            set_page_numbering(sec, "lowerRoman", 1)

    def _build_cover(self) -> None:
        for text in ("北京师范大学珠海校区", "《软件工程》", "期末考查作业"):
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.0
            run = p.add_run(text)
            set_run_font(
                run,
                cn=HEADING_FONT_CN,
                en=HEADING_FONT_EN,
                size=24,
                bold=True,
                color=INK,
            )

        self._cover_para("", before=4, after=4)
        self._cover_para(
            f"项目名称：{C.PROJECT_NAME}",
            size=17,
            bold=True,
            before=8,
            after=6,
        )
        self._cover_member_table()
        self._cover_para("2026年12月", size=15, bold=True, before=8, after=4)
        self._cover_para("", size=8, before=0, after=0)
        self._cover_comments_table()

    def _cover_para(
        self,
        text: str,
        *,
        size: float = 12,
        bold: bool = False,
        before: float = 0,
        after: float = 0,
    ) -> None:
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(before)
        p.paragraph_format.space_after = Pt(after)
        p.paragraph_format.line_spacing = 1.2
        if text:
            run = p.add_run(text)
            set_run_font(run, cn=HEADING_FONT_CN, en=HEADING_FONT_EN, size=size, bold=bold)

    def _cover_member_table(self) -> None:
        table = self.doc.add_table(rows=1, cols=3)
        remove_table_style(table)
        headers = ["序号", "学号", "姓名"]
        for idx, text in enumerate(headers):
            self._set_cell_text(
                table.rows[0].cells[idx],
                text,
                bold=True,
                color=RGBColor(255, 255, 255),
                center=True,
                size=9,
            )
            set_cell_shading(table.rows[0].cells[idx], BLUE)
        repeat_table_header(table.rows[0])
        for seq, (name, student_id, _) in enumerate(C.TEAM_MEMBERS, start=1):
            row = table.add_row()
            self._set_cell_text(row.cells[0], str(seq), center=True, size=9)
            self._set_cell_text(row.cells[1], student_id, center=True, size=9)
            self._set_cell_text(row.cells[2], name, center=True, size=9)
        set_table_borders(table)
        set_table_fixed_layout(table, [1.5, 5.2, 3.4])
        for row in table.rows:
            prevent_row_split(row)
            row.height = Cm(0.56)
            row.height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 0.8

    def _cover_comments_table(self) -> None:
        table = self.doc.add_table(rows=4, cols=2)
        remove_table_style(table)
        merged = table.rows[0].cells[0].merge(table.rows[0].cells[1])
        self._set_cell_text(
            merged,
            "教师评语",
            bold=True,
            color=RGBColor(255, 255, 255),
            center=True,
            size=11,
        )
        set_cell_shading(merged, BLUE)
        for cell in table.rows[1].cells:
            set_cell_shading(cell, "FFFFFF")
        # 第二行跨两列，留出书面评语空间。
        table.rows[1].cells[0].merge(table.rows[1].cells[1])
        table.rows[1].height = Cm(4.4)
        table.rows[1].height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
        self._set_cell_text(table.rows[2].cells[0], "成绩", bold=True, center=True, size=10)
        self._set_cell_text(table.rows[2].cells[1], "", size=10)
        self._set_cell_text(
            table.rows[3].cells[0], "任课教师签名", bold=True, center=True, size=10
        )
        self._set_cell_text(table.rows[3].cells[1], "", size=10)
        for row in table.rows[2:]:
            row.height = Cm(0.85)
            row.height_rule = WD_ROW_HEIGHT_RULE.AT_LEAST
        set_table_borders(table, "94A3B8", 8)
        set_table_fixed_layout(table, [4.2, 11.0])
        for row in table.rows:
            prevent_row_split(row)

    # ---------- TOC and page chrome ----------

    def _build_toc_page(self) -> None:
        sec = self.doc.add_section(WD_SECTION.NEW_PAGE)
        self._configure_section(sec, roman=True)
        self._configure_header_footer(sec, C.REPORT_TITLE)
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(16)
        token = p.add_run("目 录")
        set_run_font(
            token, cn=HEADING_FONT_CN, en=HEADING_FONT_EN, size=22, bold=True, color=INK
        )
        self.toc_anchor = self.doc.add_paragraph()
        self.toc_anchor.paragraph_format.space_after = Pt(2)

    def _start_body(self) -> None:
        sec = self.doc.add_section(WD_SECTION.NEW_PAGE)
        self._configure_section(sec)
        set_page_numbering(sec, "decimal", 1)
        self._configure_header_footer(sec, C.REPORT_TITLE)

    def _configure_header_footer(self, sec, header_text: str) -> None:
        sec.different_first_page_header_footer = False
        header = sec.header
        header.is_linked_to_previous = False
        hp = header.paragraphs[0]
        clear_paragraph(hp)
        hp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        hp.paragraph_format.space_after = Pt(0)
        run = hp.add_run(header_text)
        set_run_font(run, size=9, color=MUTED)
        add_paragraph_bottom_border(hp)

        footer = sec.footer
        footer.is_linked_to_previous = False
        fp = footer.paragraphs[0]
        clear_paragraph(fp)
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fp.paragraph_format.space_before = Pt(0)
        run = fp.add_run()
        set_run_font(run, size=9, color=MUTED)
        add_field_run(fp, "PAGE", "")

    def finalize_toc(self) -> None:
        if self.toc_anchor is None:
            return
        anchor = self.toc_anchor
        clear_paragraph(anchor)
        anchor.alignment = WD_ALIGN_PARAGRAPH.LEFT
        # TOC 域：begin + instr + separate 放在锚点段，随后插入静态结果。
        begin_run = anchor.add_run()
        begin = OxmlElement("w:fldChar")
        begin.set(qn("w:fldCharType"), "begin")
        begin.set(qn("w:dirty"), "true")
        instr = OxmlElement("w:instrText")
        instr.set(qn("xml:space"), "preserve")
        instr.text = ' TOC \\o "1-3" \\h \\z \\u '
        separate = OxmlElement("w:fldChar")
        separate.set(qn("w:fldCharType"), "separate")
        begin_run._r.extend([begin, instr, separate])

        cursor = anchor._p
        for level, text in self.headings:
            if level > 3:
                continue
            p_el = OxmlElement("w:p")
            cursor.addnext(p_el)
            cursor = p_el
            p = self._paragraph_from_element(p_el)
            p_pr = p_el.get_or_add_pPr()
            p_style = OxmlElement("w:pStyle")
            p_style.set(qn("w:val"), "Normal")
            p_pr.append(p_style)
            p.paragraph_format.left_indent = Cm(0.0 if level == 1 else (0.7 if level == 2 else 1.4))
            p.paragraph_format.first_line_indent = Cm(0)
            p.paragraph_format.space_before = Pt(4 if level == 1 else 0)
            p.paragraph_format.space_after = Pt(1)
            p.paragraph_format.line_spacing = 1.15
            p.paragraph_format.tab_stops.add_tab_stop(
                Cm(15.1), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS
            )
            run = p.add_run(text)
            set_run_font(run, size=10.5 if level == 1 else 9.5, bold=(level == 1), color=INK)
            p.add_run("\t")
            page_no = self.page_map.get(norm_title(text), 0)
            page_run = p.add_run(f"{page_no:02d}" if page_no else "—")
            set_run_font(page_run, size=9.5, bold=(level == 1), color=INK)
        end_el = OxmlElement("w:p")
        cursor.addnext(end_el)
        end_p = self._paragraph_from_element(end_el)
        end_p_pr = end_el.get_or_add_pPr()
        end_style = OxmlElement("w:pStyle")
        end_style.set(qn("w:val"), "Normal")
        end_p_pr.append(end_style)
        end_run = end_p.add_run()
        end = OxmlElement("w:fldChar")
        end.set(qn("w:fldCharType"), "end")
        end_run._r.append(end)

    @staticmethod
    def _paragraph_from_element(p_el):
        from docx.text.paragraph import Paragraph

        return Paragraph(p_el, None)

    # ---------- shared rendering ----------

    def chapter_start(self, chapter: int) -> None:
        self.chapter = chapter
        self.table_count = 0
        self.figure_count = 0

    def heading(self, text: str, level: int, *, page_break: bool = False) -> None:
        p = self.doc.add_heading(text, level=level)
        if page_break:
            p.paragraph_format.page_break_before = True
        p.paragraph_format.keep_with_next = True
        for run in p.runs:
            set_run_font(
                run,
                cn=HEADING_FONT_CN,
                en=HEADING_FONT_EN,
                size={1: 17, 2: 14, 3: 12, 4: 11}[level],
                bold=True,
                color=INK if level == 1 else BLUE_TEXT,
            )
        if level <= 3:
            self.headings.append((level, text))

    def body(
        self,
        text: str,
        *,
        indent: bool = True,
        bold_prefix: str | None = None,
        keep_with_next: bool = False,
    ) -> None:
        text = (text or "").strip()
        if not text:
            return
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.line_spacing = 1.5
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.first_line_indent = Pt(21) if indent else Pt(0)
        p.paragraph_format.keep_with_next = keep_with_next
        if bold_prefix and text.startswith(bold_prefix):
            run = p.add_run(bold_prefix)
            set_run_font(run, size=10.5, bold=True, color=INK)
            rest = text[len(bold_prefix) :]
            run2 = p.add_run(rest)
            set_run_font(run2, size=10.5)
        else:
            run = p.add_run(text)
            set_run_font(run, size=10.5)

    def caption(self, kind: str, title: str, *, keep_with_next: bool) -> str:
        if kind == "表":
            self.table_count += 1
            number = f"{self.chapter}-{self.table_count}"
        else:
            self.figure_count += 1
            number = f"{self.chapter}-{self.figure_count}"
        p = self.doc.add_paragraph(style="Caption")
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.keep_with_next = keep_with_next
        p.paragraph_format.keep_together = True
        run = p.add_run(f"{kind} {number}  {title}")
        set_run_font(run, size=9, bold=True, color=MUTED)
        return f"{kind} {number}"

    def add_table(
        self,
        headers: Sequence[str],
        rows: Sequence[Sequence[str]],
        title: str,
        *,
        widths: Sequence[float] | None = None,
        font_size: float = 8.5,
        first_col_bold: bool = False,
        header_repeat: bool = True,
        caption: bool = True,
        compact: bool = False,
        keep_table_together: bool = False,
    ):
        if caption:
            self.caption("表", title, keep_with_next=True)
        col_count = len(headers)
        table = self.doc.add_table(rows=1, cols=col_count)
        remove_table_style(table)
        for idx, heading in enumerate(headers):
            self._set_cell_text(
                table.rows[0].cells[idx],
                str(heading),
                bold=True,
                color=RGBColor(255, 255, 255),
                center=True,
                size=font_size,
            )
            set_cell_shading(table.rows[0].cells[idx], BLUE)
        if header_repeat:
            repeat_table_header(table.rows[0])
        for row_values in rows:
            row = table.add_row()
            values = list(row_values)
            for idx in range(col_count):
                value = str(values[idx]) if idx < len(values) and values[idx] is not None else ""
                self._set_cell_text(
                    row.cells[idx],
                    value,
                    bold=first_col_bold and idx == 0,
                    center=False,
                    size=font_size,
                )
        set_table_borders(table)
        if widths is None:
            widths = self._default_widths(col_count)
        padding = (20, 65, 20, 65) if compact else (70, 100, 70, 100)
        set_table_fixed_layout(table, widths, cell_padding=padding)
        for row in table.rows:
            prevent_row_split(row)
            if compact:
                for cell in row.cells:
                    for paragraph in cell.paragraphs:
                        paragraph.paragraph_format.line_spacing = 1.0
        if keep_table_together:
            for row in table.rows[:-1]:
                for cell in row.cells:
                    for paragraph in cell.paragraphs:
                        paragraph.paragraph_format.keep_with_next = True
        p = self.doc.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.line_spacing = 0.9
        return table

    @staticmethod
    def _default_widths(col_count: int) -> list[float]:
        return {
            1: [15.2],
            2: [3.7, 11.5],
            3: [3.0, 4.0, 8.2],
            4: [3.2, 3.0, 4.4, 4.6],
            5: [3.1, 2.0, 4.1, 1.4, 4.6],
        }.get(col_count, [15.2 / col_count] * col_count)

    def _set_cell_text(
        self,
        cell,
        text: str,
        *,
        bold: bool = False,
        color: RGBColor | None = None,
        center: bool = False,
        size: float = 8.5,
    ) -> None:
        cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
        lines = str(text).split("\n")
        paragraph = cell.paragraphs[0]
        clear_paragraph(paragraph)
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
        paragraph.paragraph_format.first_line_indent = Pt(0)
        paragraph.paragraph_format.line_spacing = 1.1
        paragraph.paragraph_format.space_after = Pt(0)
        for idx, line in enumerate(lines):
            if idx:
                paragraph.add_run().add_break()
            run = paragraph.add_run(line)
            set_run_font(run, size=size, bold=bold, color=color or INK)

    def add_diagram(
        self,
        filename: str,
        title: str,
        *,
        max_width_cm: float = 15.2,
        max_height_cm: float = 18.6,
    ) -> None:
        path = self.diagrams_dir / filename
        if not path.exists():
            self.missing_images.append(str(path))
            if not self.allow_missing:
                raise FileNotFoundError(
                    f"缺少设计图：{path}；如仅做脚本自测，请加 --allow-missing-diagrams"
                )
            add_shaded_paragraph(
                self.doc,
                f"【图表文件待生成】{path.name}：{title}",
                fill="FEF2F2",
                color=RED_TEXT,
            )
            self.caption("图", title, keep_with_next=False)
            return
        self._insert_image(
            path,
            max_width_cm=max_width_cm,
            max_height_cm=max_height_cm,
            center=True,
        )
        self.caption("图", title, keep_with_next=False)

    def add_sequence_diagram(self, filename: str, title: str) -> None:
        path = self.diagrams_dir / filename
        if not path.exists():
            self.add_diagram(filename, title)
            return
        with Image.open(path) as source:
            image = source.convert("RGB")
        max_height_cm = 19.5
        max_width_cm = 15.2
        min_width_cm = 14.5
        max_panel_height_px = int(image.width * max_height_cm / min_width_cm)
        scenes = split_sequence_scenes(image, max_panel_height_px=max_panel_height_px)
        total = sum(len(scene.panels) for scene in scenes)
        self.figure_count += 1
        figure_number = f"{self.chapter}-{self.figure_count}"
        sequence_index = 0
        used_cm = 3.5
        for scene in scenes:
            scene_layout = None
            if len(scene.panels) > 1:
                for candidate_width in (15.2, 14.5):
                    heights = [
                        min(max_height_cm, candidate_width * panel.height / panel.width)
                        for panel in scene.panels
                    ]
                    if sum(heights) + 0.8 * len(heights) <= 24.45:
                        scene_layout = (candidate_width, heights)
                        break
            if scene_layout is not None:
                candidate_width, heights = scene_layout
                if used_cm > 0:
                    used_cm = 0
                    first_page_break = True
                else:
                    first_page_break = False
                for part_index, (panel, height_cm) in enumerate(
                    zip(scene.panels, heights), start=1
                ):
                    sequence_index += 1
                    width_cm = candidate_width
                    if width_cm < 14.5:
                        raise ValueError(
                            f"{filename} 的序列图面板宽度 {width_cm:.2f} cm 小于 14.5 cm"
                        )
                    self._insert_pil_image(
                        panel,
                        width_cm=width_cm,
                        height_cm=height_cm,
                        page_break_before=first_page_break and part_index == 1,
                        compact=True,
                    )
                    scene_label = (
                        f"场景 {scene.letter}-{part_index}/{len(scene.panels)}"
                        if len(scene.panels) > 1
                        else f"场景 {scene.letter}"
                    )
                    cap = self.doc.add_paragraph(style="Caption")
                    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    cap.paragraph_format.space_before = Pt(0)
                    cap.paragraph_format.space_after = Pt(0)
                    cap.paragraph_format.line_spacing = 1.0
                    cap.paragraph_format.keep_together = True
                    run = cap.add_run(
                        f"图 {figure_number}  {title}"
                        f"（{sequence_index}/{total}：{scene_label}）"
                    )
                    set_run_font(run, size=8.3, bold=True, color=MUTED)
                    self.sequence_panel_stats.append(
                        {
                            "file": filename,
                            "scene": scene.letter,
                            "part": part_index,
                            "panels_in_scene": len(scene.panels),
                            "width_cm": round(width_cm, 2),
                            "height_cm": round(height_cm, 2),
                        }
                    )
                used_cm = sum(heights) + 0.8 * len(heights)
                continue
            for part_index, panel in enumerate(scene.panels, start=1):
                sequence_index += 1
                ratio = panel.height / max(panel.width, 1)
                width_cm = max_width_cm
                height_cm = width_cm * ratio
                if height_cm > max_height_cm:
                    height_cm = max_height_cm
                    width_cm = height_cm / max(ratio, 1e-6)
                if width_cm < 14.5:
                    raise ValueError(
                        f"{filename} 的序列图面板宽度 {width_cm:.2f} cm 小于 14.5 cm"
                    )
                page_break = used_cm + height_cm + 1.2 > 24.2
                p = self._insert_pil_image(
                    panel,
                    width_cm=width_cm,
                    height_cm=height_cm,
                    page_break_before=page_break,
                )
                if page_break:
                    used_cm = 0
                used_cm += height_cm + 1.2
                scene_label = (
                    f"场景 {scene.letter}-{part_index}/{len(scene.panels)}"
                    if len(scene.panels) > 1
                    else f"场景 {scene.letter}"
                )
                cap = self.doc.add_paragraph(style="Caption")
                cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cap.paragraph_format.space_before = Pt(2)
                cap.paragraph_format.space_after = Pt(6)
                cap.paragraph_format.keep_together = True
                run = cap.add_run(
                    f"图 {figure_number}  {title}"
                    f"（{sequence_index}/{total}：{scene_label}）"
                )
                set_run_font(run, size=8.8, bold=True, color=MUTED)
                self.sequence_panel_stats.append(
                    {
                        "file": filename,
                        "scene": scene.letter,
                        "part": part_index,
                        "panels_in_scene": len(scene.panels),
                        "width_cm": round(width_cm, 2),
                        "height_cm": round(height_cm, 2),
                    }
                )

    def _insert_pil_image(
        self,
        image: Image.Image,
        *,
        width_cm: float,
        height_cm: float,
        page_break_before: bool = False,
        compact: bool = False,
    ):
        buffer = BytesIO()
        image.save(buffer, format="PNG", optimize=True)
        buffer.seek(0)
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0 if compact else 4)
        p.paragraph_format.space_after = Pt(0 if compact else 4)
        p.paragraph_format.line_spacing = 1.0
        p.paragraph_format.keep_with_next = True
        p.paragraph_format.keep_together = True
        p.paragraph_format.page_break_before = page_break_before
        p.add_run().add_picture(buffer, width=Cm(width_cm), height=Cm(height_cm))
        return p

    def _insert_image(
        self,
        path: Path,
        *,
        max_width_cm: float,
        max_height_cm: float,
        center: bool = True,
        paragraph=None,
        crop_height_px: int | None = None,
    ):
        image_stream: Path | BytesIO = path
        with Image.open(path) as image:
            width_px, height_px = image.size
            if crop_height_px and height_px > crop_height_px:
                cropped = image.crop((0, 0, width_px, crop_height_px))
                buffer = BytesIO()
                cropped.save(buffer, format="PNG", optimize=True)
                buffer.seek(0)
                image_stream = buffer
                height_px = crop_height_px
        ratio = height_px / max(width_px, 1)
        width_cm = max_width_cm
        height_cm = width_cm * ratio
        if height_cm > max_height_cm:
            height_cm = max_height_cm
            width_cm = height_cm / max(ratio, 1e-6)
        if paragraph is None:
            p = self.doc.add_paragraph()
        else:
            p = paragraph
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(4)
        p.paragraph_format.line_spacing = 1.0
        p.paragraph_format.keep_with_next = True
        p.paragraph_format.keep_together = True
        run = p.add_run()
        if isinstance(image_stream, BytesIO):
            run.add_picture(image_stream, width=Cm(width_cm), height=Cm(height_cm))
        else:
            run.add_picture(str(path), width=Cm(width_cm), height=Cm(height_cm))
        return p

    def add_screenshot_grid(
        self,
        rel_paths: Sequence[tuple[str, str]],
        *,
        row_layout: Sequence[int] | None = None,
        max_heights_cm: Sequence[float] | None = None,
    ):
        if row_layout is None:
            row_layout = [2] * ((len(rel_paths) + 1) // 2)
        offset = 0
        for row_idx, requested_columns in enumerate(row_layout):
            row_items = list(rel_paths[offset : offset + requested_columns])
            if not row_items:
                break
            columns = len(row_items)
            offset += columns
            # 每行单独建表：LibreOffice 会将“无表头且禁拆行”的多行表整体保持，
            # 导致小节文字后出现整页空白；逐行表格可自然跨页。
            table = self.doc.add_table(rows=1, cols=columns)
            remove_table_style(table)
            clear_table_borders(table)
            widths = [15.2 / columns] * columns
            set_table_fixed_layout(
                table, widths, cell_padding=(20, 30, 40, 30)
            )
            for col_idx in range(columns):
                cell = table.rows[0].cells[col_idx]
                cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
                set_cell_margins(cell, top=20, start=30, bottom=40, end=30)
                p = cell.paragraphs[0]
                clear_paragraph(p)
                rel, title = row_items[col_idx]
                path = self.screenshots_dir / rel
                if not path.exists():
                    self.missing_images.append(str(path))
                    if not self.allow_missing:
                        raise FileNotFoundError(f"缺少界面截图：{path}")
                    add_shaded_paragraph(
                        self.doc,
                        f"【界面截图待生成】{rel}",
                        fill="FEF2F2",
                        color=RED_TEXT,
                    )
                else:
                    max_height = (
                        max_heights_cm[row_idx]
                        if max_heights_cm and row_idx < len(max_heights_cm)
                        else 9.4
                    )
                    self._insert_image(
                        path,
                        max_width_cm=widths[col_idx] - 0.45,
                        max_height_cm=max_height,
                        center=True,
                        paragraph=p,
                        crop_height_px=SCREENSHOT_CROPS.get(rel),
                    )
                cap = cell.add_paragraph(style="Caption")
                cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cap.paragraph_format.space_before = Pt(1)
                cap.paragraph_format.space_after = Pt(2)
                cap.paragraph_format.keep_together = True
                self.figure_count += 1
                number = f"{self.chapter}-{self.figure_count}"
                run = cap.add_run(f"图 {number}  {title}")
                set_run_font(run, size=8.2, bold=True, color=MUTED)
            prevent_row_split(table.rows[0])
            p = self.doc.add_paragraph()
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 0.5

    def bullets(self, items: Iterable[str]) -> None:
        for item in items:
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.left_indent = Pt(21)
            p.paragraph_format.first_line_indent = Pt(-10.5)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.5
            run = p.add_run("• ")
            set_run_font(run, size=10.5, bold=True, color=BLUE_TEXT)
            run = p.add_run(item)
            set_run_font(run, size=10.5)

    def numbered(self, items: Iterable[str], start: int = 1) -> None:
        for idx, item in enumerate(items, start=start):
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.left_indent = Pt(24)
            p.paragraph_format.first_line_indent = Pt(-12)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.5
            run = p.add_run(f"{idx}. ")
            set_run_font(run, size=10.5, bold=True, color=BLUE_TEXT)
            run = p.add_run(item)
            set_run_font(run, size=10.5)

    # ---------- PRS rendering ----------

    def add_prs_table(
        self,
        idx: int,
        *,
        title: str | None = None,
        font_size: float = 8.1,
        keep_table_together: bool = False,
    ):
        rows = self.prs.table_rows(idx)
        if not rows:
            raise ValueError(f"PRS 表 {idx} 为空")
        if idx in set(range(9, 25)):
            headers = ["项目", "需求内容"]
            data = rows[1:] if len(rows[0]) >= 2 and rows[0][:2] == ["字段", "需求内容"] else rows
            widths = [3.5, 11.7]
        elif idx in {37, 38}:
            headers = ["项目", "内容"]
            data = rows[1:]
            widths = [3.3, 11.9]
        elif idx == 34:
            headers = rows[0]
            data = rows[1:]
            widths = [2.0, 3.0, 2.2, 6.0, 2.0]
        elif idx == 40:
            headers = rows[0]
            data = rows[1:]
            widths = [2.2, 2.8, 6.1, 2.2, 1.9]
        else:
            headers = rows[0]
            data = rows[1:]
            col_count = len(headers)
            widths = self._default_widths(col_count)
        self.add_table(
            headers,
            data,
            title or C.PRS_TABLE_TITLES[idx],
            widths=widths,
            font_size=font_size,
            keep_table_together=keep_table_together,
        )
        self.rendered_prs_tables.add(idx)

    def add_prs_para(self, title: str) -> None:
        for text in self.prs.paragraphs(title):
            if re.match(r"^图\s*A-\d", text):
                continue
            self.body(text)

    def build_prs_baseline(self) -> None:
        self.chapter_start(2)
        self.heading("2. 系统需求分析", 1, page_break=True)
        self.heading("2.1 系统总体需求分析", 2)
        self.body(
            "本章以 AskWay-RD-PRS V1.2 为基线，完整保留 16 项功能需求、验收准则、"
            "非功能性需求、附录模型与需求确认记录；随后给出 0.5.0 的增量用例和演进对照。"
            "PRS 描述的是需求与验收目标，系统实际完成情况在第 3—5 章和测试边界中分别说明。"
        )
        self.heading("2.1.1 需求基线与文档信息", 3)
        self.body(
            "PRS V1.2 的文档状态为提交版，完成日期为 2026-10-27。该文档把需求承诺与"
            "实现状态分开说明，具体完成情况以开发记录和测试报告为准。"
        )
        self.add_prs_table(0)
        self.add_prs_table(1)
        self.body("文档参考来源如下表。")
        self.add_prs_table(2)
        self.add_prs_para("0.4 参考文档")
        self.body("需求文档使用的主要术语与缩写如下。", indent=False)
        self.add_prs_table(3)
        for title in ("0.1 文档目的", "0.2 文档范围", "0.3 读者对象"):
            self.add_prs_para(title)

        self.heading("2.1.2 产品定位、范围与用户群体", 3)
        self.add_prs_para("1. 产品介绍")
        self.body("产品面向的两类直接用户及其预期收益如下。", indent=False)
        self.add_prs_table(4)
        self.add_prs_para("2. 产品面向的用户群体")
        self.body("本期产品范围和明确边界如下。", indent=False)
        self.add_prs_table(6)
        self.add_prs_para("4. 产品范围")

        self.heading("2.1.3 遵循规范与业务规则", 3)
        self.add_prs_para("3. 产品应当遵循的标准或规范")
        self.body("由产品范围进一步形成以下业务规则，规划、校验和保存均须遵守。", indent=False)
        self.add_prs_table(5)

        self.heading("2.1.4 角色定义与总体用例", 3)
        self.add_prs_para("5. 产品中的角色")
        self.add_prs_table(7)
        self.add_prs_para("A.1 总体用例模型")
        self.body("总体用例关系见下图。图中的外部服务是协作角色，规则引擎与本地估算属于系统内部降级实现。")
        self.add_diagram("fig2_1_use_case.png", C.DIAGRAMS[2][0][1])
        self.add_prs_table(30)

        self.heading("2.1.5 核心业务流程与状态", 3)
        self.add_prs_para("A.2 核心业务流程与状态")
        self.body("跨端核心业务活动及其失败恢复如下图所示。")
        self.add_diagram("fig2_2_activity.png", C.DIAGRAMS[2][1][1])
        self.add_prs_table(31)
        self.body("条件、保存与访问凭据的状态转移如下表。", indent=False)
        self.add_prs_table(32)

        self.heading("2.1.6 0.5.0 需求演进与增量说明", 3)
        self.body(
            "0.5.0 不替换 PRS V1.2 的 16 项 P0，也未改变单城单日、电脑局域网服务和显式降级的范围。"
            "增量集中在产品入口、完整路线点、可追溯的跨端执行、内容社区和 Windows 客户端；"
            "下表用于衔接第 3 章架构与第 4 章实现。"
        )
        self.add_table(
            ["维度", "PRS V1.2 基线", "0.5.0 增量", "约束与证据"],
            C.EVOLUTION_ROWS,
            "PRS V1.2 与 0.5.0 需求演进对照",
            widths=[2.5, 4.2, 5.2, 3.3],
            font_size=8.0,
            first_col_bold=True,
        )
        self.body(
            "因此，0.5.0 的新增功能被定义为扩展用例 UC17—UC24；任何新增能力都必须继续服从"
            "账号作用域、服务端权威校验、未知事实显式标注和不静默修改保存版本的原则。"
        )

    def build_functional_requirements(self) -> None:
        self.heading("2.2 功能性需求与用例描述", 2)
        self.body(
            "本节完整合并 PRS V1.2 第 6 章的 16 项功能需求及其 AC01—AC16。每项功能保留"
            "参与者、前置条件、输入、处理、输出、补充说明和验收准则；随后列出 0.5.0 的扩展用例。"
        )
        self.heading("2.2.1 功能性需求分类", 3)
        self.add_prs_para("6.0 功能性需求分类")
        self.add_prs_table(8)
        for group_index, (group_title, requirements) in enumerate(
            C.REQUIREMENT_GROUPS, start=2
        ):
            self.heading(f"2.2.{group_index} {group_title}", 3)
            for req_index, (code, name, _, table_idx) in enumerate(requirements, start=1):
                self.heading(f"2.2.{group_index}.{req_index} {code} {name}", 4)
                self.add_prs_table(table_idx)

        self.heading("2.2.6 0.5.0 扩展用例", 3)
        self.body(
            "以下扩展用例覆盖发现、社区、内容治理、媒体和 Windows 客户端。它们是在 PRS V1.2 "
            "提交后为 0.5.0 产品体验改造新增的验收范围，不与 AC01—AC16 混写；AC17—AC24 "
            "在测试章节按实际执行层级报告。"
        )
        self.add_table(
            ["编号", "用例", "参与者与前置", "主流程", "验收准则"],
            C.EXTENDED_USE_CASES,
            "0.5.0 扩展用例与验收准则 AC17—AC24",
            widths=[1.4, 2.9, 3.2, 4.2, 3.5],
            font_size=7.8,
            first_col_bold=True,
        )

    def build_nfr_and_confirmation(self) -> None:
        self.heading("2.3 非功能性需求、数据字典与需求确认", 2)
        self.body(
            "本节完整合并 PRS V1.2 第 7 章、附录 A.3—A.5 和附录 B。性能与恢复目标"
            "属于课程验收目标，已执行/未执行情况在第 4.5 节按真实证据报告。"
        )
        self.heading("2.3.1 用户界面需求", 3)
        self.add_prs_table(25)
        self.heading("2.3.2 软硬件环境需求", 3)
        self.add_prs_table(26)
        self.heading("2.3.3 产品质量需求", 3)
        self.add_prs_para("7.3 产品质量需求")
        self.add_prs_table(27)
        self.heading("2.3.4 接口与通信需求", 3)
        self.add_prs_para("7.4 接口与通信需求")
        self.add_prs_table(28)
        self.heading("2.3.5 数据与信息保护需求", 3)
        self.add_prs_table(29)
        self.heading("2.3.6 资源约束与需求变更", 3)
        self.add_prs_para("7.6 资源约束与需求变更")
        self.heading("2.3.7 业务数据与数据字典", 3)
        self.add_prs_para("A.3 业务数据与数据字典")
        self.add_prs_table(33)
        self.heading("2.3.8 需求来源与验收追踪", 3)
        self.add_prs_table(34)
        self.body("业务目标与验收范围安排如下表。", indent=False)
        self.add_prs_table(35)
        self.heading("2.3.9 需求分析结论与待验证事项", 3)
        self.add_prs_para("A.5 需求分析结论与待验证事项")
        self.add_prs_table(36)
        self.heading("2.3.10 需求确认", 3)
        self.body("PRS 附录 B 记录需求评审摘要、项目组承诺、检查项目与五人签认。以下为完整摘要。")
        for text in self.prs.paragraphs("附录B 需求确认"):
            if text.startswith(("以下列出文档编制成员", "项目经理签认重点")):
                continue
            self.body(text)
        self.add_prs_table(37)
        self.add_prs_table(38)
        self.add_prs_table(39, keep_table_together=True)
        b4_paragraphs = self.prs.paragraphs("B.4 团队成员署名与签认")
        self.heading("B.4 团队成员署名与签认", 4)
        if b4_paragraphs:
            self.body(b4_paragraphs[0], keep_with_next=True)
        self.add_prs_table(40, keep_table_together=True)
        if len(b4_paragraphs) > 1:
            self.body(b4_paragraphs[1])

        expected = set(range(41))
        missing = expected - self.rendered_prs_tables
        if missing:
            raise ValueError(f"PRS 表格未完整合并，缺少索引：{sorted(missing)}")

    # ---------- chapters 1, 3, 4, 5 ----------

    def build_chapter_1(self) -> None:
        self.chapter_start(1)
        self.heading("1. 项目总体描述", 1)
        self.body(
            "本章从项目直接背景、目标用户和预期使用环境出发，说明问途的业务边界与完整闭环。"
            "核心判断：项目以珠海单日自由行为最小场景，把商讨条件、可行路线、版本传递和现场讲解"
            "连接成一条可验证链路。"
        )
        for text in C.CHAPTER_1["intro"]:
            self.body(text)
        self.heading("1.1 项目背景", 2)
        self.heading("1.1.1 目标用户类", 3)
        self.body(
            "目标用户围绕“谁在什么设备上完成什么旅行任务”划分，而不是按人口统计标签堆叠角色。"
            "同一个人可在出游前担任规划者，在现场转为游客；发现与社区参与者也可能同时是规划者。"
        )
        self.add_table(
            ["用户类", "主要场景", "直接收益"],
            C.CHAPTER_1["target_users"],
            "目标用户类与任务收益",
            widths=[3.0, 7.3, 4.9],
            font_size=8.4,
            first_col_bold=True,
        )
        for text in C.CHAPTER_1["target_note"]:
            self.body(text)
        self.heading("1.1.2 预期使用环境", 3)
        self.body(
            "课程验收以同一局域网中的 Web、Android、可选 Windows 客户端和一台服务电脑为主。"
            "使用环境同时限定设备、网络、数据位置与外部能力降级方式。"
        )
        self.add_table(
            ["环境/部件", "建议配置与入口", "运行边界"],
            C.CHAPTER_1["environment_rows"],
            "预期使用环境与运行边界",
            widths=[2.8, 6.0, 6.4],
            font_size=8.2,
            first_col_bold=True,
        )
        self.body(
            "局域网 HTTP 仅用于可信课程试用；对外公开部署需要 HTTPS、独立密钥和更完整的运维条件。"
            "手机不能用 localhost 访问电脑，真机应填写电脑当前局域网 IPv4。"
        )
        self.heading("1.2 总体业务描述", 2)
        self.body(
            "问途不是把聊天、地图和播放器简单并列，而是让它们围绕同一份已确认条件和不可变版本协作。"
            "下文先概述闭环，再用表格给出各环节的输入、支撑机制与结果。"
        )
        for text in C.CHAPTER_1["business_intro"]:
            self.body(text)
        self.add_table(
            ["业务环节", "主要支撑", "结果与边界"],
            C.CHAPTER_1["business_rows"],
            "问途核心业务闭环",
            widths=[2.7, 4.7, 7.8],
            font_size=8.3,
            first_col_bold=True,
        )
        self.body(
            "0.5.0 新增的发现、社区和管理能力围绕同一账号体系扩展内容体验，但不把编辑精选、"
            "用户帖子或管理员审核结果当成现场已验证事实。由此，第 2 章的 PRS 需求、"
            "0.5.0 扩展用例与第 3—4 章实现能够沿着同一状态和权限边界对齐。"
        )

    def build_chapter_3(self) -> None:
        self.chapter_start(3)
        self.heading("3. 系统架构设计", 1, page_break=True)
        self.body(
            "系统采用一个模块化 Node 后端连接 Web、Windows 与 Android 三端。模块化单体先保证"
            "课程项目的事务、联调和部署可控制，再通过清晰模块边界承接独立演进；三端不是三套后端。"
        )
        self.heading("3.1 系统模块划分", 2)
        self.add_diagram("fig3_1_modules.png", C.DIAGRAMS[3][0][1])
        self.body(
            "后端恰好包含 11 个业务模块，其中 model 与 validator 是内部能力模块，不单独挂载 "
            "HTTP 路由。下表列出真实职责、入口和依赖边界。"
        )
        self.add_table(
            ["模块", "核心职责", "HTTP 入口", "依赖与边界"],
            C.MODULE_ROWS,
            "后端 11 个业务模块职责与边界",
            widths=[2.3, 6.4, 3.4, 3.1],
            font_size=7.9,
            first_col_bold=True,
        )
        self.heading("3.1.1 三端职责", 3)
        self.add_table(
            ["端", "职责与本地边界"],
            C.END_RESPONSIBILITIES,
            "Web、Windows 与 Android 三端职责",
            widths=[3.1, 12.1],
            font_size=8.4,
            first_col_bold=True,
        )
        self.body(
            "当前 auth 与 experience 在访问控制上存在真实双向引用，planning 与 tripplan 也有局部"
            "读取依赖；这些是现有模块边界，不应在架构图中伪装成完全单向无环。"
        )

        self.heading("3.2 系统技术架构", 2)
        self.add_diagram("fig3_2_architecture.png", C.DIAGRAMS[3][1][1])
        self.body(
            "下图和表共同描述运行形态、端口与数据边界。在线地图几何、模型输出和供应商字段"
            "不持久化到业务库；Android 仅缓存自有执行快照和进度。"
        )
        self.add_table(
            ["部件", "技术与默认入口", "数据/连接边界"],
            C.DEPLOYMENT_ROWS,
            "0.5.0 运行形态、端口与数据边界",
            widths=[2.5, 6.7, 6.0],
            font_size=8.1,
            first_col_bold=True,
        )
        self.body("核心架构决策如下，后续设计与测试均以此为前提。", indent=False)
        self.add_table(
            ["决策", "说明"],
            C.ARCH_DECISIONS,
            "核心架构决策",
            widths=[3.4, 11.8],
            font_size=8.3,
            first_col_bold=True,
        )
        self.body(
            "HTTP 响应统一为 {code, data, message}，成功 code=0；规划业务码 3001/3002/3003 "
            "以 HTTP 200 携带可读业务结果，不应画成普通 5xx。下面按真实路由前缀汇总完整 API 面。"
        )
        self.add_table(
            ["分组", "端点数", "主要路径/动作", "鉴权与边界"],
            C.API_GROUPS,
            "后端 HTTP API 分组摘要（共 65 个方法入口）",
            widths=[2.2, 1.3, 6.7, 5.0],
            font_size=7.8,
            first_col_bold=True,
        )

        self.heading("3.3 数据库设计", 2)
        self.body(
            "服务端 SQLite 共 24 张业务/技术表。外部地图几何不落库；查询得到的高德结果只用于"
            "当前在线展示，保存版本由自有景点事实与估算快照重建。"
        )
        self.heading("3.3.1 系统主要实体关系图", 3)
        self.body(
            "两张 E-R 图按域拆分：核心规划与行程域 13 表，发现/社区/治理域 11 表。"
            "USER 在第二张图中作为参照节点复用，不重复计数。"
        )
        self.add_diagram("fig3_3_er_core.png", C.DIAGRAMS[3][2][1])
        self.add_diagram("fig3_4_er_experience.png", C.DIAGRAMS[3][3][1])
        self.body(
            "Android 端使用 Room askway_progress.db v3，只有 3 张表；SharedPreferences 另存服务地址、"
            "会话与显示偏好。Room 按 origin + userId 的 scopeKey 隔离，逐版本保留执行进度。"
        )
        self.add_table(
            ["表", "主键", "主要字段", "用途"],
            C.ROOM_ROWS,
            C.ANDROID_ROOM_CAPTION,
            widths=[3.0, 4.2, 4.7, 3.3],
            font_size=8.0,
            first_col_bold=True,
        )
        for text in C.ROOM_NOTES:
            self.body(text)
        self.body(
            "v1→v2 的旧进度没有可靠账号归属，因此迁入不可达的 legacy-unscoped 作用域；"
            "不猜测旧资料属于哪个账号。Web 仅保存 token、外观和按用户隔离的会话草稿；"
            "Windows 只保存连接配置和分区会话，无业务表。"
        )

        self.heading("3.3.2 数据库表设计", 3)
        self.heading("3.3.2.1 服务端 SQLite 表清单", 4, page_break=True)
        self.add_table(
            self.inventory.table_list[0],
            self.inventory.table_list[1:],
            "服务端 SQLite 数据表总清单",
            widths=[1.1, 1.4, 3.2, 5.7, 3.8],
            font_size=7.7,
        )
        self.heading("3.3.2.2 核心规划与行程域逐字段设计", 4)
        self.body(
            "SQLite 仅做类型亲和性校验；未写 NOT NULL 的字段允许 NULL。JSON 字段的实际结构由"
            "TypeScript/Zod 业务层校验。以下 13 张表覆盖账号、条件、旅行、景点、版本、凭证与迁移。"
        )
        for db_table in self.inventory.tables[:13]:
            self._add_db_field_table(db_table)
        self.heading("3.3.2.3 发现、社区与治理域逐字段设计", 4)
        self.body(
            "体验域 11 张表由追加迁移创建，并保留既有用户与行程数据。管理角色由运维脚本设置，"
            "普通注册不会自动获得 ADMIN。"
        )
        for db_table in self.inventory.tables[13:]:
            self._add_db_field_table(db_table)

    def _add_db_field_table(self, table: DBTable) -> None:
        if table.purpose:
            p = self.doc.add_paragraph()
            p.paragraph_format.space_before = Pt(7)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = True
            run = p.add_run(f"作用：{table.purpose}")
            set_run_font(run, size=9.2, color=MUTED)
        rows: list[list[str]] = []
        for row in table.rows:
            if len(row) < 4:
                continue
            field, sql_type, constraint, meaning = row[:4]
            null_value = "否" if (
                "PRIMARY KEY" in constraint.upper() or "NOT NULL" in constraint.upper()
            ) else "是"
            rows.append([field, sql_type, constraint or "—", null_value, meaning])
        self.add_table(
            ["字段名称", "字段类型", "长度/约束", "是否为空", "备注"],
            rows,
            f"{table.name}（{table.cn_name}）",
            widths=[3.05, 2.15, 4.55, 1.35, 4.1],
            font_size=7.6,
            first_col_bold=True,
        )
        if table.notes:
            p = self.doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(5)
            run = p.add_run("；".join(table.notes))
            set_run_font(run, size=8.2, color=MUTED)

    def build_chapter_4(self) -> None:
        self.chapter_start(4)
        self.heading("4. 系统设计与实现", 1, page_break=True)
        self.body(
            "本章按四个核心模块说明类/模块设计、用例实现与界面效果。TypeScript 模块在类图中"
            "使用真实文件名与构造型，只有实际存在的类才画成 class。"
        )
        self._build_4_1()
        self._build_4_2()
        self._build_4_3()
        self._build_4_4()
        self._build_4_5()

    def _build_4_1(self) -> None:
        self.heading("4.1 账号认证与多端连接模块", 2)
        self.body(
            "本模块负责口令认证、JWT 会话、账号访问控制、桌面代理与 Android 会话作用域；"
            "客户端只持短期令牌，不接触服务端模型或地图 Key。"
        )
        self.heading("4.1.1 类设计", 3)
        self.add_table(
            ["分层", "真实组件/模块", "核心方法与职责"],
            C.MODULE_4_1_ROWS,
            "账号认证与多端连接核心组件",
            widths=[2.4, 4.9, 7.9],
            font_size=7.6,
            first_col_bold=True,
            compact=True,
            keep_table_together=True,
        )
        self.body(
            "服务端每次受保护请求都由 requireAuth 重新验证 JWT 并调用 requireActiveAccount，"
            "因此被限制账号的既有 token 也不能继续访问。桌面产品的 BrowserWindow 均启用 "
            "contextIsolation、sandbox 并禁用 nodeIntegration；产品页仅通过 contextBridge 获得最小 API。"
        )
        self.add_diagram(
            "fig4_1_class_auth.png",
            C.DIAGRAMS[4][0][1],
            max_height_cm=7.5,
        )
        self.heading("4.1.2 用例实现", 3)
        self.numbered(C.MODULE_4_1_STEPS)
        self.add_sequence_diagram("fig4_2_seq_auth.png", C.DIAGRAMS[4][1][1])
        self.heading("4.1.3 界面效果", 3)
        self.body(
            "下述界面来自 0.5.0 真实运行记录。连接页用于输入并检查服务地址；已安装客户端显示"
            "当前账号、服务连接状态、主题/字号和手机继续说明。",
            keep_with_next=True,
        )
        self.add_screenshot_grid(
            C.SCREENSHOT_GROUPS["4.1.3"],
            row_layout=[2],
            max_heights_cm=[9.4],
        )

    def _build_4_2(self) -> None:
        self.heading("4.2 商讨规划、路线编辑与硬约束校验模块", 2)
        self.body(
            "本模块把自然语言和结构化编辑统一到条件集，再由规划器生成完整方案，并由独立 validator "
            "重新检查硬约束。模型只负责提出结构化字段，地点、路线、时间、预算与步行合法性仍由程序校验。"
        )
        self.heading("4.2.1 类设计", 3)
        self.add_diagram(
            "fig4_3_class_planning.png",
            C.DIAGRAMS[4][2][1],
            max_height_cm=10.0,
        )
        self.add_table(
            ["子域", "真实组件/模块", "核心方法与职责"],
            C.MODULE_4_2_ROWS,
            "商讨规划与硬约束校验核心组件",
            widths=[2.4, 4.9, 7.9],
            font_size=7.6,
            first_col_bold=True,
            compact=True,
            keep_table_together=True,
        )
        self.body(
            "路线点模式要求 2—7 个有序锚点，角色必须为 ORIGIN、WAYPOINT*、DESTINATION；"
            "库内点必须携带真实 attractionId 且坐标一致，库外点不得伪造 ID。停留 0 分钟只表示经过。"
        )
        self.body(
            "validator 输出 FEASIBLE、ESTIMATED 或 INFEASIBLE：有硬违规为 INFEASIBLE；无硬违规但有"
            "未知为 ESTIMATED；全部满足才 FEASIBLE。未知开放、费用、公交票价与未核验资料分别提示，"
            "不能当免费或已确认。"
        )
        self.heading("4.2.2 用例实现", 3)
        self.add_sequence_diagram("fig4_4_seq_planning.png", C.DIAGRAMS[4][3][1])
        self.numbered(C.MODULE_4_2_STEPS)
        self.heading("4.2.3 界面效果", 3)
        self.body(
            "规划工作台同时显示条件、地图、时间轴、停留/费用和校验提示。窄屏与深色大字模式"
            "仍保留确认、生成等关键入口；Android 路线点预览支持上下移动、移除和停留编辑。",
            keep_with_next=True,
        )
        self.add_screenshot_grid(
            C.SCREENSHOT_GROUPS["4.2.3"],
            row_layout=[3],
            max_heights_cm=[8.2],
        )

    def _build_4_3(self) -> None:
        self.heading("4.3 行程版本管理、跨端同步与现场游览讲解模块", 2)
        self.body(
            "本模块解决“电脑定稿如何可信地到达手机”和“现场进度如何按修订保留”。服务端保存"
            "不可变版本并校验归属；Android 区分保存基准与在线参考，只在游客明确选择时切换执行版本。"
        )
        self.heading("4.3.1 类设计", 3)
        self.add_diagram(
            "fig4_5_class_execution.png",
            C.DIAGRAMS[4][4][1],
            max_height_cm=9.0,
        )
        self.body(
            "保存请求携带 planReceipt/reviewToken、活动选择和 expectedVersionNo。服务端用内容哈希"
            "识别幂等，用乐观锁识别版本冲突；同一条件重复提交不会创建重复版本。"
        )
        self.add_table(
            ["层次", "真实组件/模块", "核心方法与职责"],
            C.MODULE_4_3_ROWS,
            "行程版本与现场讲解核心组件",
            widths=[2.4, 4.9, 7.9],
            font_size=7.2,
            first_col_bold=True,
            compact=True,
            keep_table_together=True,
        )
        self.heading("4.3.2 用例实现", 3)
        self.numbered(C.MODULE_4_3_STEPS)
        self.body(
            "TriggerEngine 默认使用景点触发半径（缺省 300 米），要求同一最近景点连续 3 次有效命中、"
            "10 分钟冷却并过滤已播；粗略、陈旧和重复位置不计入。音频优先播放 assets/audio 下预置 MP3，"
            "文本与字节双哈希校验失败或文件缺失时才进入系统 TTS。"
        )
        self.add_sequence_diagram("fig4_6_seq_execution.png", C.DIAGRAMS[4][5][1])
        self.heading("4.3.3 界面效果", 3)
        self.body(
            "以下截图覆盖 Web 读取 Android 保存的 V3、Android 修订选择与逐版本进度、现场讲解与"
            "路线点详情。Web 截图中的地图为本地自绘/离线估算降级态，不能标注为真实高德在线路况。",
            keep_with_next=True,
        )
        self.add_screenshot_grid(
            C.SCREENSHOT_GROUPS["4.3.3"],
            row_layout=[3, 2],
            max_heights_cm=[7.8, 7.8],
        )

    def _build_4_4(self) -> None:
        self.heading("4.4 发现精选、社区互动与内容治理模块", 2)
        self.body(
            "本模块把路线灵感、用户内容与审核治理接入同一账号体系。发现精选可浏览、收藏并显式应用；"
            "社区内容先审后公开；媒体在写入磁盘前完成结构校验和元数据清理。"
        )
        self.heading("4.4.1 类设计", 3)
        self.add_diagram(
            "fig4_7_class_experience.png",
            C.DIAGRAMS[4][6][1],
            max_height_cm=10.0,
        )
        self.add_table(
            ["子域", "真实组件/模块", "核心方法与职责"],
            C.MODULE_4_4_ROWS,
            "发现、社区与内容治理核心组件",
            widths=[2.4, 4.9, 7.9],
            font_size=7.2,
            first_col_bold=True,
            compact=True,
            keep_table_together=True,
        )
        self.body(
            "媒体限制为单图 ≤4 MiB、每帖 ≤6 张、账号累计 ≤100 MiB；仅接收 JPEG/PNG/WebP，"
            "并校验实际结构。非管理文章只返回 PUBLISHED；待审内容和图片按作者/管理员可见性控制。"
        )
        self.heading("4.4.2 用例实现", 3)
        self.add_sequence_diagram("fig4_8_seq_experience.png", C.DIAGRAMS[4][7][1])
        self.numbered(C.MODULE_4_4_STEPS)
        self.heading("4.4.3 界面效果", 3)
        self.body(
            "以下界面覆盖 Web 发现与管理、Android 精选路线明确应用和跨账号公开图片验收。"
            "社区截图中的标题、图片和评论为隔离验收测试内容，不应伪装为真实游客内容。",
            keep_with_next=True,
        )
        self.add_screenshot_grid(
            C.SCREENSHOT_GROUPS["4.4.3"],
            row_layout=[2, 2],
            max_heights_cm=[8.8, 8.8],
        )

    def _build_4_5(self) -> None:
        self.heading("4.5 系统测试与跨端验收结果", 2)
        self.body(
            "测试结果按证据层级分别报告。PR #12 的 GitHub Actions 为 3 个 job，不是 4 个；"
            "CI、0.5.0 交付记录、真实浏览器、模拟器和 Windows 安装回答的问题不同，不能简单相加。"
        )
        self.body(
            "PR #12 合并提交为 68e56151dc346e821541949cf3a7a2dfd6146bfc，CI run 49116595700，"
            "整体 success。Android CI 只执行静态 XML 检查和 JVM 单测，不打包 APK、不跑真机。"
        )
        self.add_table(
            ["CI job", "实际内容", "结果", "精确数字/证据"],
            C.CI_ROWS,
            "PR #12 三 job CI 结果",
            widths=[2.6, 6.4, 1.4, 4.8],
            font_size=8.0,
            first_col_bold=True,
        )
        self.add_table(
            ["验证层", "实际结果", "状态与边界"],
            C.MEASURED_ROWS,
            "0.5.0 交付记录与跨端实测结果",
            widths=[3.2, 6.5, 5.5],
            font_size=8.0,
            first_col_bold=True,
        )
        self.body(
            "Android 标准 504 与独立 JVM 524 有重叠，不能相加为 1028；Server 477 是本次 CI 数字，"
            "交付记录中的 456 是更早、不同范围的证据。Web 380 通过后只删除了一个重复 region id，"
            "后续仅完成类型、构建和目标检查，因此不宣称重跑了全部 380 项。"
        )
        self.body("以下事项未执行或被明确限制，不能由现有证据外推：", indent=False)
        self.bullets(C.UNEXECUTED)
        self.body(
            "综上，本项目已在实现、自动化测试、浏览器、MuMu 模拟器和当前主机安装范围内形成"
            "可复核结果；但课程交付不等同生产验收，干净环境、物理设备和真实供应商能力仍需后续验证。"
        )

    def build_chapter_5(self) -> None:
        self.chapter_start(5)
        self.heading("5. 总结", 1, page_break=True)
        self.body(
            "问途从一个课程构思逐步形成 Web、Android、Windows 与服务端协同的可运行系统。"
            "迭代没有只追求功能数量，而是不断把条件状态、硬约束、保存版本、现场执行和内容治理"
            "落到可验证的工程边界。"
        )
        self.heading("5.1 迭代历程（0.2.0→0.5.0）", 2)
        self.add_table(
            ["版本/阶段", "时间", "主题", "主要交付"],
            C.ITERATION_ROWS,
            "问途 0.2.0→0.5.0 迭代历程",
            widths=[2.1, 2.4, 4.3, 6.4],
            font_size=7.9,
            first_col_bold=True,
        )
        self.body(
            "0.2.0—0.4.x 以规划、保存和现场执行闭环为主线；G1—G5 逐步增加路线点、自由选点、"
            "沿途 POI、轻提醒和无障碍可用性；0.5.0 在既有闭环上完成产品体验、内容治理与桌面端交付。"
        )
        self.heading("5.2 团队成员分工", 2)
        self.body(
            "成员名单与学号统一采用 PRS 附录 B.4 的签认信息。下表“负责内容”沿用签认分工，"
            "后续模块由团队按代码评审、联调和测试任务协作完成，不根据提交账号反推个人贡献。"
        )
        self.add_table(
            ["姓名", "学号", "负责内容", "署名/日期"],
            C.MEMBER_ROWS,
            "团队成员与签认分工",
            widths=[2.0, 2.9, 8.3, 2.0],
            font_size=8.2,
            first_col_bold=True,
        )
        self.heading("5.3 工程体会", 2)
        for idx, (title, text) in enumerate(C.REFLECTIONS, start=1):
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
            p.paragraph_format.space_before = Pt(5)
            p.paragraph_format.space_after = Pt(3)
            p.paragraph_format.line_spacing = 1.5
            run = p.add_run(f"（{idx}）{title}。")
            set_run_font(run, size=10.5, bold=True, color=INK)
            run = p.add_run(text)
            set_run_font(run, size=10.5)
        self.heading("5.4 改进建议", 2)
        self.numbered(C.IMPROVEMENTS)
        self.body(
            "项目当前最适合被定位为“有记录、有阶段复核的课程原型”。下一阶段应先把未执行的真实"
            "环境验证补齐，再讨论扩展场景；不以功能数量替代现场事实、运行成本和用户价值证据。"
        )

    def build(self) -> DocumentObject:
        self._start_body()
        self.build_chapter_1()
        self.build_prs_baseline()
        self.build_functional_requirements()
        self.build_nfr_and_confirmation()
        self.build_chapter_3()
        self.build_chapter_4()
        self.build_chapter_5()
        self.finalize_toc()
        props = self.doc.core_properties
        now = datetime.now().replace(microsecond=0)
        props.title = "问途 AskWay 软件工程项目报告"
        props.subject = "北京师范大学珠海校区软件工程期末考查作业"
        props.author = "问途 AskWay 开发小组"
        props.last_modified_by = "问途 AskWay 开发小组"
        props.keywords = "AskWay；问途；软件工程；需求；架构；设计；测试"
        props.comments = "由可复现 Python 构建脚本生成，内容依据 PRS V1.2、立项材料与 0.5.0 设计盘点。"
        props.category = "课程作业"
        props.language = "zh-CN"
        props.revision = 1
        props.created = now
        props.modified = now
        props.last_printed = now
        return self.doc


def convert_to_pdf(docx_path: Path, output_dir: Path) -> Path:
    libreoffice = subprocess.run(
        ["bash", "-lc", "command -v libreoffice"],
        capture_output=True,
        text=True,
        check=False,
    )
    if libreoffice.returncode != 0:
        raise RuntimeError("未找到 libreoffice，无法生成验证 PDF")
    result = subprocess.run(
        [
            "libreoffice",
            "--headless",
            "--convert-to",
            "pdf",
            "--outdir",
            str(output_dir),
            str(docx_path),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(
            f"LibreOffice 转换失败：{result.returncode}\nSTDOUT:\n{result.stdout}\nSTDERR:\n{result.stderr}"
        )
    pdf = output_dir / f"{docx_path.stem}.pdf"
    if not pdf.exists():
        raise RuntimeError(f"LibreOffice 未生成预期 PDF：{pdf}")
    return pdf


def extract_pdf_pages(pdf_path: Path) -> list[str]:
    result = subprocess.run(
        ["pdftotext", "-layout", str(pdf_path), "-"],
        capture_output=True,
        text=True,
        check=False,
    )
    if result.returncode != 0:
        raise RuntimeError(f"pdftotext 读取失败：{result.stderr}")
    return result.stdout.split("\f")


def derive_page_map(
    pdf_path: Path,
    headings: Sequence[tuple[int, str]],
    body_marker: str,
) -> tuple[dict[str, int], int]:
    pages = extract_pdf_pages(pdf_path)
    normalized_pages = [norm_for_search(page) for page in pages]
    marker = norm_for_search(body_marker)
    body_start = next(
        (idx for idx, page in enumerate(normalized_pages) if marker in page),
        None,
    )
    if body_start is None:
        raise RuntimeError("无法定位正文首页，目录页码生成中止")
    result: dict[str, int] = {}
    for level, text in headings:
        if level > 3:
            continue
        needle = norm_for_search(text)
        for idx in range(body_start, len(pages)):
            if needle and needle in normalized_pages[idx]:
                result[norm_title(text)] = idx - body_start + 1
                break
    return result, body_start


def write_build(
    *,
    builder: ReportBuilder,
    output: Path,
) -> Path:
    doc = builder.build()
    output.parent.mkdir(parents=True, exist_ok=True)
    doc.save(str(output))
    return output


def build_once(
    *,
    prs: Path,
    inventory: Path,
    diagrams_dir: Path,
    screenshots_dir: Path,
    allow_missing: bool,
    output: Path,
    page_map: dict[str, int] | None,
) -> tuple[ReportBuilder, list[tuple[int, str]], list[str]]:
    builder = ReportBuilder(
        prs=prs,
        inventory=inventory,
        diagrams_dir=diagrams_dir,
        screenshots_dir=screenshots_dir,
        allow_missing=allow_missing,
        page_map=page_map,
    )
    write_build(builder=builder, output=output)
    return builder, builder.headings, builder.missing_images


def validate_output(
    *,
    docx_path: Path,
    prs_path: Path,
    expected_tables_min: int,
    allow_missing: bool,
    missing_images: Sequence[str],
) -> dict:
    doc = Document(str(docx_path))
    all_text = "\n".join(
        [p.text for p in doc.paragraphs]
        + [cell.text for table in doc.tables for row in table.rows for cell in row.cells]
    )
    for i in range(1, 17):
        if f"AC{i:02d}" not in all_text:
            raise ValueError(f"输出缺少 AC{i:02d}")
    for i in range(17, 25):
        if f"AC{i:02d}" not in all_text:
            raise ValueError(f"输出缺少扩展验收准则 AC{i:02d}")
    if "（略）" in all_text:
        raise ValueError("输出仍包含“（略）”，PRS 未完整合并")
    for table_name in C.DB_TABLE_CN:
        if table_name not in all_text:
            raise ValueError(f"输出缺少数据库表 {table_name}")
    prs = Document(str(prs_path))
    normalized_output = norm_for_search(all_text)
    started = False
    missing_prs_paragraphs: list[str] = []
    for paragraph in prs.paragraphs:
        text = paragraph.text.strip()
        if text == "0. 文档介绍":
            started = True
        if not started or not text:
            continue
        style_name = paragraph.style.name if paragraph.style else ""
        if style_name.lower().startswith("toc") or style_name.startswith("Heading"):
            continue
        if text.startswith("图A-"):
            continue
        if norm_for_search(text) not in normalized_output:
            missing_prs_paragraphs.append(text[:80])
    if missing_prs_paragraphs:
        raise ValueError(f"PRS 正文段落未完整合并：{missing_prs_paragraphs[:5]}")
    missing_prs_cells: list[str] = []
    for table in prs.tables:
        for row in table.rows:
            for cell in row.cells:
                cell_text = cell.text.strip()
                if cell_text and norm_for_search(cell_text) not in normalized_output:
                    missing_prs_cells.append(cell_text[:80])
    if missing_prs_cells:
        raise ValueError(f"PRS 表格单元格未完整合并：{missing_prs_cells[:5]}")
    if "教师评语" not in all_text or "任课教师签名" not in all_text:
        raise ValueError("封面教师评语表不完整")
    if len(doc.tables) < expected_tables_min:
        raise ValueError(f"表格数量异常：{len(doc.tables)} < {expected_tables_min}")
    settings_xml = etree.tostring(doc.settings.element, encoding="unicode")
    if "updateFields" not in settings_xml:
        raise ValueError("未设置 updateFields")
    if missing_images and not allow_missing:
        raise ValueError(f"缺少图片：{missing_images[:3]}")
    heading_count = sum(
        1 for p in doc.paragraphs if p.style is not None and p.style.name.startswith("Heading")
    )
    return {
        "paragraphs": len(doc.paragraphs),
        "tables": len(doc.tables),
        "inline_shapes": len(doc.inline_shapes),
        "sections": len(doc.sections),
        "headings": heading_count,
        "characters": len(all_text),
        "missing_images": list(missing_images),
        "updateFields": True,
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="构建问途 AskWay 项目报告")
    parser.add_argument("--prs", type=Path, default=DEFAULT_PRS)
    parser.add_argument("--inventory", type=Path, default=DEFAULT_INVENTORY)
    parser.add_argument("--diagrams-dir", type=Path, default=DEFAULT_DIAGRAMS)
    parser.add_argument("--screenshots-dir", type=Path, default=DEFAULT_SCREENSHOTS)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument(
        "--allow-missing-diagrams",
        action="store_true",
        help="设计图未齐时插入占位框，用于脚本与 PRS 合并自测",
    )
    parser.add_argument(
        "--no-pdf",
        action="store_true",
        help="不生成 PDF，也不扫描目录页码",
    )
    parser.add_argument(
        "--stats-json",
        type=Path,
        default=None,
        help="将构建统计写入 JSON 文件",
    )
    args = parser.parse_args(argv)

    for path, label in (
        (DEFAULT_SKELETON, "内置样式骨架"),
        (args.prs, "PRS"),
        (args.inventory, "设计盘点"),
    ):
        if not path.exists():
            raise FileNotFoundError(f"{label}不存在：{path}")

    design_files = [
        args.diagrams_dir / name
        for names in C.DIAGRAMS.values()
        for name, _ in names
    ]
    missing_designs = [str(p) for p in design_files if not p.exists()]
    if missing_designs and not args.allow_missing_diagrams:
        raise FileNotFoundError(
            "设计图尚未齐全：\n"
            + "\n".join(missing_designs)
            + "\n如仅做脚本自测，请加 --allow-missing-diagrams。"
        )

    body_marker = (
        "本章从项目直接背景、目标用户和预期使用环境出发，说明问途的业务边界与完整闭环。"
    )
    pdf_enabled = not args.no_pdf and not args.allow_missing_diagrams
    page_map: dict[str, int] = {}
    pdf_path: Path | None = None
    pdf_pages: int | None = None
    toc_pages = 0
    with tempfile.TemporaryDirectory(prefix="askway-report-") as tmp:
        tmpdir = Path(tmp)
        builder, headings, missing_images = build_once(
            prs=args.prs,
            inventory=args.inventory,
            diagrams_dir=args.diagrams_dir,
            screenshots_dir=args.screenshots_dir,
            allow_missing=args.allow_missing_diagrams,
            output=args.output,
            page_map=None,
        )
        if pdf_enabled:
            first_pdf = convert_to_pdf(args.output, tmpdir)
            page_map, body_start = derive_page_map(first_pdf, headings, body_marker)
            toc_pages = body_start - 1
            # 使用实测页码重建；TOC 条目数量不变，正文分页不应改变。
            builder, headings, missing_images = build_once(
                prs=args.prs,
                inventory=args.inventory,
                diagrams_dir=args.diagrams_dir,
                screenshots_dir=args.screenshots_dir,
                allow_missing=args.allow_missing_diagrams,
                output=args.output,
                page_map=page_map,
            )
            final_pdf_dir = tmpdir / "final-pdf"
            final_pdf_dir.mkdir(parents=True, exist_ok=True)
            pdf_path = convert_to_pdf(args.output, final_pdf_dir)
            info = subprocess.run(
                ["pdfinfo", str(pdf_path)],
                capture_output=True,
                text=True,
                check=False,
            )
            if info.returncode == 0:
                match = re.search(r"^Pages:\s+(\d+)", info.stdout, flags=re.MULTILINE)
                if match:
                    pdf_pages = int(match.group(1))

    stats = validate_output(
        docx_path=args.output,
        prs_path=args.prs,
        expected_tables_min=85,
        allow_missing=args.allow_missing_diagrams,
        missing_images=missing_images,
    )
    stats.update(
        {
            "output": str(args.output),
            "pdf_validation": "temporary" if pdf_path else None,
            "pdf_pages": pdf_pages,
            "toc_entries": sum(1 for level, _ in headings if level <= 3),
            "toc_pages": toc_pages,
            "page_map_entries": len(page_map),
            "missing_design_diagrams": missing_designs,
            "all_design_diagrams_present": not missing_designs,
            "sequence_panels": builder.sequence_panel_stats,
        }
    )
    print(json.dumps(stats, ensure_ascii=False, indent=2))
    if args.stats_json:
        args.stats_json.parent.mkdir(parents=True, exist_ok=True)
        args.stats_json.write_text(
            json.dumps(stats, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as exc:
        print(f"构建失败：{exc}", file=sys.stderr)
        raise
