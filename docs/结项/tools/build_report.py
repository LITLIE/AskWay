#!/usr/bin/env python3
"""问途 AskWay 0.5.0 项目报告 Word 构建器。

功能：
- 从 Document() 全程序化构建样式、封面、前置页与正文，不依赖旧版 DOCX 骨架；
- 完整解析并合入 PRS V1.2 的 41 张表、10 条 BR、16 条 FR（每条 9 个原字段）与附录 A/B；
- 排布 7 组连续 A4 横向分节（每组 2 页、一页一图、图宽 26.0 cm）；
- 插入 14 张实测截图，长网页在内存中裁切并保留比例；
- 两遍调用 LibreOffice 转临时 PDF，用 pdftotext 回填并校验静态目录页码；
- 严格模式校验 14 张设计图与 14 张截图；--allow-missing-diagrams 仅对缺失设计图生成结构示意框。
"""

from __future__ import annotations

import argparse
import importlib.util
import io
import math
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Any, Iterable, Sequence

from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from docx.table import Table, _Cell
from docx.text.paragraph import Paragraph
from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[3]
REPORT_DIR = ROOT / "docs" / "结项"
TOOLS_DIR = REPORT_DIR / "tools"
DIAGRAMS_DIR = REPORT_DIR / "diagrams"
PRS_PATH = ROOT / "docs" / "需求" / "AskWay-RD-PRS_V1.2_产品需求规格说明书.docx"
DEFAULT_OUTPUT = REPORT_DIR / "问途AskWay_项目报告.docx"

sys.path.insert(0, str(TOOLS_DIR))
sys.dont_write_bytecode = True
import report_content as rc  # noqa: E402


# 与 docs/结项/diagrams/theme.py 严格对齐
DEEP_SEA = "082D3D"
PRIMARY = "0B6E99"
GOLD = "E8A33D"
PAPER = "FAF9F6"
SURFACE = "FFFFFF"
SOFT_BAND = "F2F1EC"
INK = "173441"
MUTED = "52646D"
HAIRLINE = "D7DEE0"
ROW_ALT = "F6F5F0"
BLUE_TINT = "EAF4F8"
TEAL_TINT = "DFEDF0"
GOLD_TINT = "FBF1DF"
GOLD_STROKE = "B87818"
RUST = "B85038"
RUST_INK = "8A3527"
RUST_TINT = "FBF0EC"
ON_DARK = "F7F5EF"
ON_DARK_MUTED = "B9CCD2"

SERIF = "Noto Serif CJK SC"
SANS = "Noto Sans CJK SC"
LATIN = "Inter"
MONO = "JetBrains Mono"

CONTENT_WIDTH_CM = 16.2
LANDSCAPE_CONTENT_WIDTH_CM = 26.0
A4_WIDTH_CM = 21.0
A4_HEIGHT_CM = 29.7

FIGURE_IMAGE_WIDTH_CM = 26.0
MAX_FIGURE_HEIGHT_CM = 17.1


def cm_to_twips(value_cm: float) -> int:
    return int(round(value_cm / 2.54 * 1440))


def cm_to_emu(value_cm: float) -> int:
    return int(round(value_cm * 360000))


def _norm_ws(text: str) -> str:
    return re.sub(r"\s+", "", text or "")


def _hex_color(value: str) -> str:
    return value.lstrip("#").upper()


def _rgb(value: str) -> RGBColor:
    return RGBColor.from_string(_hex_color(value))


# ---------------------------------------------------------------------------
# 主题与图表元数据
# ---------------------------------------------------------------------------


def load_theme() -> dict[str, Any]:
    """读取 diagrams/theme.py 的 FIG_META、CANVAS 与 PALETTE；缺失时使用对齐回退值。"""
    meta: dict[str, dict[str, str]] = {}
    canvas: dict[str, tuple[int, int]] = {"plate": (1600, 1000), "wide": (1600, 900)}
    palette: dict[str, str] = {}
    theme_path = DIAGRAMS_DIR / "theme.py"
    if theme_path.exists():
        spec = importlib.util.spec_from_file_location("askway_report_theme", theme_path)
        if spec and spec.loader:
            module = importlib.util.module_from_spec(spec)
            sys.modules[spec.name] = module
            spec.loader.exec_module(module)
            meta = dict(getattr(module, "FIG_META", {}))
            canvas = dict(getattr(module, "CANVAS", canvas))
            palette = dict(getattr(module, "PALETTE", {}))
    if not meta:
        meta = {
            item["key"]: {
                "num": item["num"],
                "title": item["title"],
                "kind": item["kind"],
                "eyebrow": "",
            }
            for item in rc.DIAGRAM_SPECS
        }
    expected_keys = [item["key"] for item in rc.DIAGRAM_SPECS]
    if set(meta.keys()) != set(expected_keys):
        raise RuntimeError(
            f"theme.py FIG_META 与报告约定不一致：缺少 {sorted(set(expected_keys) - set(meta))}，"
            f"多出 {sorted(set(meta) - set(expected_keys))}"
        )
    expected_palette = {
        "DEEP_SEA": DEEP_SEA,
        "PRIMARY": PRIMARY,
        "GOLD": GOLD,
        "PAPER": PAPER,
        "INK": INK,
        "MUTED": MUTED,
        "HAIRLINE": HAIRLINE,
        "RUST": RUST,
        "RUST_INK": RUST_INK,
    }
    for key, expected in expected_palette.items():
        actual = palette.get(key)
        if actual and _hex_color(actual) != expected:
            raise RuntimeError(f"theme.py 色板 {key}={actual} 与报告约定 #{expected} 不一致")
    return {"meta": meta, "canvas": canvas, "palette": palette}


# ---------------------------------------------------------------------------
# PRS V1.2 解析与完整性校验
# ---------------------------------------------------------------------------


@dataclass
class PRSBlock:
    kind: str  # "p" | "table"
    style: str = ""
    text: str = ""
    level: int = 0
    table_index: int | None = None


@dataclass
class PRSModel:
    blocks: list[PRSBlock]
    tables: list[list[list[str]]]
    fr_entries: list[dict[str, Any]]
    ac_text: dict[str, str]
    stats: dict[str, Any]


FR_FIELDS = [
    "名称、标识符",
    "功能描述",
    "优先级",
    "参与者与前置条件",
    "输入",
    "操作序列",
    "输出",
    "补充说明",
    "验收准则",
]


PRS_TABLE_CAPTIONS = [
    "PRS 文件属性",
    "PRS 版本历史",
    "PRS 参考文档",
    "PRS 术语与缩写解释",
    "PRS 产品面向的用户群体",
    "PRS 业务规则 BR01–BR10",
    "PRS 产品范围",
    "PRS 产品中的角色",
    "PRS 功能性需求分类",
    "FR01 设置出游偏好（9 个原字段）",
    "FR02 生成初始行程（9 个原字段）",
    "FR03 商讨调整行程（9 个原字段）",
    "FR04 替换景点（9 个原字段）",
    "FR05 查看景点详情（9 个原字段）",
    "FR06 查看地图路线（9 个原字段）",
    "FR09 检索真实地点（9 个原字段）",
    "FR10 查询景点间路线（9 个原字段）",
    "FR07 保存行程（9 个原字段）",
    "FR08 账号登录与后端连接（9 个原字段）",
    "FR11 读取行程（9 个原字段）",
    "FR12 查看移动端行程（9 个原字段）",
    "FR13 查看文字讲解（9 个原字段）",
    "FR14 播放语音讲解（9 个原字段）",
    "FR15 前台到点讲解（9 个原字段）",
    "FR16 取得讲解语音（9 个原字段）",
    "PRS 用户界面需求 UI01–UI05",
    "PRS 软硬件环境需求 ENV01–ENV05",
    "PRS 产品质量需求 NFR01–NFR12",
    "PRS 接口与通信需求 IF01–IF07",
    "PRS 数据与信息保护需求 DATA01–DATA06",
    "PRS A.1 总体用例关系",
    "PRS A.2 核心业务流程",
    "PRS A.2 状态与转移",
    "PRS A.3 业务数据与数据字典",
    "PRS A.4 需求来源与验收追踪",
    "PRS A.4 业务目标与验收安排",
    "PRS A.5 待验证事项",
    "PRS B.1 需求评审报告摘要",
    "PRS B.2 需求承诺",
    "PRS B.3 评审检查项目",
    "PRS B.4 团队成员署名与签认",
]


PRS_TABLE_WIDTHS: dict[int, list[float]] = {
    0: [3.4, 12.8],
    1: [2.5, 2.8, 2.2, 2.4, 6.3],
    2: [2.0, 8.4, 5.8],
    3: [3.2, 13.0],
    4: [2.6, 7.6, 6.0],
    5: [1.8, 2.8, 11.6],
    6: [3.0, 13.2],
    7: [3.4, 12.8],
    8: [4.6, 3.2, 8.4],
    25: [4.4, 11.8],
    26: [4.4, 11.8],
    27: [3.0, 9.0, 4.2],
    28: [1.8, 4.4, 10.0],
    29: [4.6, 11.6],
    30: [2.6, 13.6],
    31: [2.0, 3.6, 6.2, 4.4],
    32: [3.0, 6.8, 6.4],
    33: [3.6, 12.6],
    34: [2.0, 3.6, 1.8, 4.6, 4.2],
    35: [4.2, 4.8, 7.2],
    36: [4.0, 6.2, 6.0],
    37: [3.4, 12.8],
    38: [3.4, 12.8],
    39: [5.0, 11.2],
    40: [2.2, 2.6, 5.2, 2.8, 3.4],
}
for _fr_idx in range(9, 25):
    PRS_TABLE_WIDTHS[_fr_idx] = [3.0, 13.2]


def _style_heading_level(style_name: str) -> int:
    match = re.match(r"(?:Heading|标题)\s*(\d)", style_name or "", re.IGNORECASE)
    return int(match.group(1)) if match else 0


def _extract_first_id(text: str, prefix: str) -> str | None:
    match = re.search(rf"\b{re.escape(prefix)}\d{{2}}\b", text or "")
    return match.group(0) if match else None


def _extract_id_list(rows: list[list[str]], prefix: str, expected_count: int) -> list[str]:
    ids: list[str] = []
    for row in rows[1:]:
        if not row:
            continue
        found = _extract_first_id(row[0], prefix)
        if found:
            ids.append(found)
    expected = [f"{prefix}{i:02d}" for i in range(1, expected_count + 1)]
    if ids != expected:
        raise RuntimeError(f"PRS 表 {prefix} 编号不完整：实际 {ids}，期望 {expected}")
    return ids


def parse_prs(path: Path) -> PRSModel:
    """解析 PRS V1.2 正文块与全部表格，并验证核心资产完整。"""
    doc = Document(path)
    blocks: list[PRSBlock] = []
    tables: list[list[list[str]]] = []

    for child in doc.element.body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            para = Paragraph(child, doc)
            style = para.style.name if para.style is not None else ""
            text = para.text.strip()
            if text:
                blocks.append(
                    PRSBlock(
                        kind="p",
                        style=style,
                        text=text,
                        level=_style_heading_level(style),
                    )
                )
        elif tag == "tbl":
            table = Table(child, doc)
            rows = [[cell.text.strip() for cell in row.cells] for row in table.rows]
            tables.append(rows)
            blocks.append(PRSBlock(kind="table", table_index=len(tables) - 1))

    if len(tables) != 41:
        raise RuntimeError(f"PRS 表格数量异常：解析到 {len(tables)} 张，期望 41 张")

    # 核心规则与分类表
    br_rows = tables[5]
    _extract_id_list(br_rows, "BR", 10)
    _extract_id_list(tables[25], "UI", 5)
    _extract_id_list(tables[26], "ENV", 5)
    _extract_id_list(tables[27], "NFR", 12)
    _extract_id_list(tables[28], "IF", 7)
    _extract_id_list(tables[29], "DATA", 6)

    # 16 条 FR：每条 9 个原字段
    fr_entries: list[dict[str, Any]] = []
    ac_text: dict[str, str] = {}
    for idx in range(9, 25):
        rows = tables[idx]
        if len(rows) != 10 or any(len(row) != 2 for row in rows):
            raise RuntimeError(f"PRS FR 表 T{idx} 结构异常：{len(rows)} 行")
        if rows[0][0].strip() != "字段" or rows[0][1].strip() != "需求内容":
            raise RuntimeError(f"PRS FR 表 T{idx} 表头异常：{rows[0]}")
        field_names = [row[0].strip() for row in rows[1:]]
        if field_names != FR_FIELDS:
            raise RuntimeError(f"PRS FR 表 T{idx} 字段不完整：{field_names}")
        if any(not row[1].strip() for row in rows[1:]):
            raise RuntimeError(f"PRS FR 表 T{idx} 存在空字段值")
        name_id = rows[1][1]
        fr_match = re.search(r"\bFR\d{2}\b", name_id)
        uc_match = re.search(r"\bUC\d{2}\b", name_id)
        ac_match = re.search(r"\bAC\d{2}\b", rows[9][1])
        if not (fr_match and uc_match and ac_match):
            raise RuntimeError(f"PRS FR 表 T{idx} 缺少 FR/UC/AC 标识：{name_id} / {rows[9][1]}")
        fr_name = rows[1][1].split(fr_match.group(0))[0].strip()
        fr_entries.append(
            {
                "table_index": idx,
                "fr": fr_match.group(0),
                "uc": uc_match.group(0),
                "ac": ac_match.group(0),
                "name": fr_name,
                "rows": rows,
            }
        )
        ac_text[ac_match.group(0)] = rows[9][1].strip()

    fr_ids = {entry["fr"] for entry in fr_entries}
    expected_fr = {f"FR{i:02d}" for i in range(1, 17)}
    if fr_ids != expected_fr:
        raise RuntimeError(f"PRS FR01–FR16 不完整：{sorted(fr_ids)}")
    ac_ids = set(ac_text)
    expected_ac = {f"AC{i:02d}" for i in range(1, 17)}
    if ac_ids != expected_ac:
        raise RuntimeError(f"PRS AC01–AC16 不完整：{sorted(ac_ids)}")

    # 附录 A.1–A.5、B.1–B.4 标题
    heading_texts = [b.text for b in blocks if b.kind == "p" and b.level == 2]
    for prefix in ["A.1", "A.2", "A.3", "A.4", "A.5", "B.1", "B.2", "B.3", "B.4"]:
        if not any(_norm_ws(text).startswith(prefix) for text in heading_texts):
            raise RuntimeError(f"PRS 缺少附录小节 {prefix}")

    stats = {
        "tables": len(tables),
        "br": 10,
        "fr": len(fr_entries),
        "fr_fields": sum(len(entry["rows"]) - 1 for entry in fr_entries),
        "ui": 5,
        "env": 5,
        "nfr": 12,
        "if": 7,
        "data": 6,
        "appendix_a_sub": 5,
        "appendix_b_sub": 4,
        "appendix_tables": 11,
    }
    return PRSModel(blocks=blocks, tables=tables, fr_entries=fr_entries, ac_text=ac_text, stats=stats)


def _find_heading_index(prs: PRSModel, prefix: str, level: int) -> int:
    target = _norm_ws(prefix)
    for idx, block in enumerate(prs.blocks):
        if block.kind == "p" and block.level == level and _norm_ws(block.text).startswith(target):
            return idx
    raise RuntimeError(f"PRS 中找不到标题 {prefix!r}（level {level}）")


def _section_end(prs: PRSModel, start_idx: int, level: int) -> int:
    for idx in range(start_idx + 1, len(prs.blocks)):
        block = prs.blocks[idx]
        if block.kind == "p" and block.level and block.level <= level:
            return idx
    return len(prs.blocks)


def _child_headings(prs: PRSModel, start_idx: int, end_idx: int, level: int) -> list[tuple[int, int, PRSBlock]]:
    result: list[tuple[int, int, PRSBlock]] = []
    idx = start_idx
    while idx < end_idx:
        block = prs.blocks[idx]
        if block.kind == "p" and block.level == level:
            child_end = min(_section_end(prs, idx, level), end_idx)
            result.append((idx, child_end, block))
            idx = child_end
        else:
            idx += 1
    return result


def _prs_label(text: str) -> str:
    """把 PRS 原编号标题转为 “PRS 7.1　用户界面需求” 形式。"""
    match = re.match(r"^(\S+)\s+(.*)$", text.strip())
    if match:
        return f"PRS {match.group(1)}　{match.group(2)}"
    return f"PRS {text.strip()}"


# ---------------------------------------------------------------------------
# 图片准备：设计图严格校验 / 结构示意框，截图内存裁切
# ---------------------------------------------------------------------------


@dataclass
class PreparedImage:
    bytes_data: bytes
    width: int
    height: int
    original_width: int
    original_height: int
    placeholder: bool = False
    cropped: bool = False
    source_path: str = ""


def _pil_font(size: int, *, serif: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = [
        ("/usr/share/fonts/noto-cjk/NotoSerifCJK-Medium.ttc" if serif else "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc"),
        ("/usr/share/fonts/noto-cjk/NotoSerifCJK-Regular.ttc" if serif else "/usr/share/fonts/noto-cjk/NotoSansCJK-Regular.ttc"),
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for candidate in candidates:
        path = Path(candidate)
        if path.exists():
            try:
                return ImageFont.truetype(str(path), size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def _wrap_for_placeholder(text: str, max_chars: int) -> list[str]:
    lines: list[str] = []
    current = ""
    for ch in text:
        if len(current) >= max_chars:
            lines.append(current)
            current = ch
        else:
            current += ch
    if current:
        lines.append(current)
    return lines


def _make_placeholder(meta: dict[str, str], kind: str, size: tuple[int, int]) -> PreparedImage:
    width, height = size
    image = Image.new("RGB", (width, height), f"#{SOFT_BAND}")
    draw = ImageDraw.Draw(image)
    header_h = 88 if kind == "plate" else 78
    draw.rectangle([0, 0, width, header_h], fill=f"#{DEEP_SEA}")
    draw.rectangle([0, header_h, width, header_h + 6], fill=f"#{GOLD}")
    draw.rectangle([2, 2, width - 3, height - 3], outline=f"#{HAIRLINE}", width=3)

    eyebrow_font = _pil_font(18, serif=False)
    num_font = _pil_font(26, serif=True)
    title_font = _pil_font(38, serif=True)
    body_font = _pil_font(22, serif=False)
    small_font = _pil_font(18, serif=False)

    draw.text((40, 18), "DESIGN PLACEHOLDER · 等待设计图生成", fill=f"#{ON_DARK_MUTED}", font=eyebrow_font)
    draw.text((40, 44), f"{meta.get('num', '')}  {meta.get('title', '')}"[:58], fill=f"#{ON_DARK}", font=num_font)

    card = [90, header_h + 80, width - 90, height - 110]
    draw.rounded_rectangle(card, radius=24, fill=f"#{SURFACE}", outline=f"#{HAIRLINE}", width=3)
    title_lines = _wrap_for_placeholder(meta.get("title", "设计图结构示意"), 22)
    cursor_y = card[1] + 120
    for line in title_lines:
        draw.text((140, cursor_y), line, fill=f"#{DEEP_SEA}", font=title_font)
        cursor_y += 56
    ratio = "16:10" if kind == "plate" else "16:9"
    draw.text(
        (140, cursor_y + 40),
        f"{meta.get('num', '')} · {ratio} · {width}×{height}",
        fill=f"#{PRIMARY}",
        font=body_font,
    )
    draw.text(
        (140, cursor_y + 86),
        "本图将在 diagrams 目录生成后由正式构建自动替换；结构示意框不写入仓库。",
        fill=f"#{MUTED}",
        font=small_font,
    )
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return PreparedImage(
        bytes_data=buffer.getvalue(),
        width=width,
        height=height,
        original_width=width,
        original_height=height,
        placeholder=True,
    )


def prepare_diagrams(theme: dict[str, Any], allow_missing: bool, warnings: list[str]) -> dict[str, PreparedImage]:
    meta = theme["meta"]
    canvas = theme["canvas"]
    prepared: dict[str, PreparedImage] = {}
    missing: list[str] = []
    invalid: list[str] = []

    def display_path(path: Path) -> str:
        try:
            return str(path.relative_to(ROOT))
        except ValueError:
            return str(path)

    for spec in rc.DIAGRAM_SPECS:
        key = spec["key"]
        info = meta[key]
        kind = info.get("kind", "plate")
        expected = tuple(canvas.get(kind, (1600, 1000)))
        path = DIAGRAMS_DIR / f"{key}.png"
        if not path.exists():
            missing.append(display_path(path))
            if allow_missing:
                prepared[key] = _make_placeholder(info, kind, expected)
            continue
        try:
            with Image.open(path) as im:
                width, height = im.size
            logical_w, logical_h = expected
            ratio_ok = abs(width / max(1, height) - logical_w / logical_h) <= 0.002
            size_ok = width >= logical_w and height >= logical_h
            if not (ratio_ok and size_ok):
                invalid.append(
                    f"{display_path(path)}: {width}×{height}，"
                    f"期望 {logical_w}:{logical_h} 比例且不低于 {logical_w}×{logical_h}"
                )
                if allow_missing:
                    warnings.append(f"设计图尺寸不符，改用结构示意框：{path.name} ({width}×{height})")
                    prepared[key] = _make_placeholder(info, kind, expected)
                continue
            prepared[key] = PreparedImage(
                bytes_data=path.read_bytes(),
                width=width,
                height=height,
                original_width=width,
                original_height=height,
                source_path=display_path(path),
            )
        except Exception as exc:  # noqa: BLE001
            invalid.append(f"{display_path(path)}: {exc}")
            if allow_missing:
                warnings.append(f"设计图无法读取，改用结构示意框：{path.name}")
                prepared[key] = _make_placeholder(info, kind, expected)

    if not allow_missing and (missing or invalid):
        details = []
        if missing:
            details.append("缺少设计图：\n  - " + "\n  - ".join(missing))
        if invalid:
            details.append("设计图尺寸/内容无效：\n  - " + "\n  - ".join(invalid))
        raise RuntimeError(
            "严格模式校验失败。\n"
            + "\n".join(details)
            + "\n如仅需并行检查文档结构与目录，可加 --allow-missing-diagrams。"
        )
    if allow_missing:
        placeholder_count = sum(1 for item in prepared.values() if item.placeholder)
        if placeholder_count:
            warnings.append(f"--allow-missing-diagrams 生效：{placeholder_count} 张设计图使用 16:10/16:9 结构示意框")
    return prepared


def prepare_screenshots() -> dict[str, PreparedImage]:
    prepared: dict[str, PreparedImage] = {}
    seen: set[str] = set()
    for spec in rc.SCREENSHOTS:
        sid = spec["id"]
        if sid in seen:
            raise RuntimeError(f"截图 ID 重复：{sid}")
        seen.add(sid)
        path = ROOT / spec["path"]
        if not path.exists():
            raise RuntimeError(f"截图不存在：{spec['path']}")
        try:
            with Image.open(path) as im:
                im.load()
                original_w, original_h = im.size
                if original_w < 300 or original_h < 300:
                    raise RuntimeError(f"截图尺寸过小：{spec['path']} ({original_w}×{original_h})")
                work = im.copy()
                cropped = False
                crop_height = spec.get("crop_height")
                if crop_height and work.height > int(crop_height):
                    work = work.crop((0, 0, work.width, int(crop_height)))
                    cropped = True
                buffer = io.BytesIO()
                work.save(buffer, format="PNG", compress_level=6)
                prepared[sid] = PreparedImage(
                    bytes_data=buffer.getvalue(),
                    width=work.width,
                    height=work.height,
                    original_width=original_w,
                    original_height=original_h,
                    cropped=cropped,
                    source_path=spec["path"],
                )
        except RuntimeError:
            raise
        except Exception as exc:  # noqa: BLE001
            raise RuntimeError(f"截图无法读取：{spec['path']}：{exc}") from exc
    if len(prepared) != 14:
        raise RuntimeError(f"截图数量异常：{len(prepared)}/14")
    return prepared


# ---------------------------------------------------------------------------
# OOXML 底层样式与布局工具
# ---------------------------------------------------------------------------


def _insert_before(parent, child, successors: Sequence[str]):
    for tag in successors:
        found = parent.find(qn(tag))
        if found is not None:
            found.addprevious(child)
            return
    parent.append(child)


def _replace_child(parent, tag: str, child, successors: Sequence[str]):
    existing = parent.find(qn(tag))
    if existing is not None:
        parent.remove(existing)
    _insert_before(parent, child, successors)


def _set_rfonts(rPr, ascii_font: str, east_asia_font: str, cs_font: str | None = None):
    rfonts = rPr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts")
        rPr.insert(0, rfonts)
    rfonts.set(qn("w:ascii"), ascii_font)
    rfonts.set(qn("w:hAnsi"), ascii_font)
    rfonts.set(qn("w:eastAsia"), east_asia_font)
    rfonts.set(qn("w:cs"), cs_font or ascii_font)


def apply_run_font(
    run,
    *,
    east_asia_font: str = SANS,
    ascii_font: str = LATIN,
    size: float = 10.5,
    color: str = INK,
    bold: bool | None = None,
    italic: bool | None = None,
):
    rPr = run._r.get_or_add_rPr()
    _set_rfonts(rPr, ascii_font, east_asia_font, ascii_font)
    run.font.size = Pt(size)
    run.font.color.rgb = _rgb(color)
    if bold is not None:
        run.font.bold = bold
    if italic is not None:
        run.font.italic = italic


def apply_style_font(
    style,
    *,
    east_asia_font: str,
    ascii_font: str,
    size: float,
    color: str,
    bold: bool | None = None,
):
    rPr = style.element.get_or_add_rPr()
    _set_rfonts(rPr, ascii_font, east_asia_font, ascii_font)
    style.font.size = Pt(size)
    style.font.color.rgb = _rgb(color)
    if bold is not None:
        style.font.bold = bold
    style.font.italic = False


def _border_element(edge: str, spec: dict[str, Any] | None):
    element = OxmlElement(f"w:{edge}")
    if not spec or spec.get("val") == "nil":
        element.set(qn("w:val"), "nil")
        return element
    element.set(qn("w:val"), spec.get("val", "single"))
    element.set(qn("w:sz"), str(spec.get("sz", 4)))
    element.set(qn("w:space"), str(spec.get("space", 0)))
    element.set(qn("w:color"), _hex_color(spec.get("color", HAIRLINE)))
    return element


def set_paragraph_borders(
    paragraph_or_pPr,
    *,
    top: dict[str, Any] | None = None,
    bottom: dict[str, Any] | None = None,
    left: dict[str, Any] | None = None,
    right: dict[str, Any] | None = None,
):
    pPr = paragraph_or_pPr if hasattr(paragraph_or_pPr, "tag") else paragraph_or_pPr._p.get_or_add_pPr()
    pBdr = OxmlElement("w:pBdr")
    for edge, spec in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        if spec is not None:
            pBdr.append(_border_element(edge, spec))
    _replace_child(
        pPr,
        "w:pBdr",
        pBdr,
        (
            "w:shd",
            "w:tabs",
            "w:suppressAutoHyphens",
            "w:kinsoku",
            "w:wordWrap",
            "w:overflowPunct",
            "w:topLinePunct",
            "w:autoSpaceDE",
            "w:autoSpaceDN",
            "w:bidi",
            "w:adjustRightInd",
            "w:snapToGrid",
            "w:spacing",
            "w:ind",
            "w:contextualSpacing",
            "w:mirrorIndents",
            "w:suppressOverlap",
            "w:jc",
            "w:textDirection",
            "w:textAlignment",
            "w:textboxTightWrap",
            "w:outlineLvl",
            "w:divId",
            "w:cnfStyle",
            "w:rPr",
            "w:sectPr",
            "w:pPrChange",
        ),
    )


def set_cell_shading(cell: _Cell, fill: str):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), _hex_color(fill))
    _replace_child(
        tcPr,
        "w:shd",
        shd,
        (
            "w:noWrap",
            "w:tcMar",
            "w:textDirection",
            "w:tcFitText",
            "w:vAlign",
            "w:hideMark",
            "w:headers",
            "w:cellIns",
            "w:cellDel",
            "w:cellMerge",
            "w:tcPrChange",
        ),
    )


def set_cell_borders(
    cell: _Cell,
    *,
    top: dict[str, Any] | None = None,
    bottom: dict[str, Any] | None = None,
    left: dict[str, Any] | None = None,
    right: dict[str, Any] | None = None,
):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for edge, spec in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        if spec is not None:
            borders.append(_border_element(edge, spec))
    _replace_child(
        tcPr,
        "w:tcBorders",
        borders,
        (
            "w:shd",
            "w:noWrap",
            "w:tcMar",
            "w:textDirection",
            "w:tcFitText",
            "w:vAlign",
            "w:hideMark",
            "w:headers",
            "w:cellIns",
            "w:cellDel",
            "w:cellMerge",
            "w:tcPrChange",
        ),
    )


def set_table_borders(
    table: Table,
    *,
    top: dict[str, Any] | None = None,
    bottom: dict[str, Any] | None = None,
    left: dict[str, Any] | None = None,
    right: dict[str, Any] | None = None,
    insideH: dict[str, Any] | None = None,
    insideV: dict[str, Any] | None = None,
):
    tblPr = table._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge, spec in (
        ("top", top),
        ("left", left),
        ("bottom", bottom),
        ("right", right),
        ("insideH", insideH),
        ("insideV", insideV),
    ):
        if spec is not None:
            borders.append(_border_element(edge, spec))
    _replace_child(
        tblPr,
        "w:tblBorders",
        borders,
        (
            "w:shd",
            "w:tblLayout",
            "w:tblCellMar",
            "w:tblLook",
            "w:tblCaption",
            "w:tblDescription",
            "w:tblPrChange",
        ),
    )


def _margin_child(tag: str, twips: int):
    el = OxmlElement(f"w:{tag}")
    el.set(qn("w:w"), str(twips))
    el.set(qn("w:type"), "dxa")
    return el


def set_table_cell_margins(table: Table, top: float, bottom: float, left: float, right: float):
    tblPr = table._tbl.tblPr
    mar = OxmlElement("w:tblCellMar")
    for tag, cm_val in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        mar.append(_margin_child(tag, cm_to_twips(cm_val)))
    _replace_child(
        tblPr,
        "w:tblCellMar",
        mar,
        ("w:tblLook", "w:tblCaption", "w:tblDescription", "w:tblPrChange"),
    )


def set_cell_margins(cell: _Cell, top: float, bottom: float, left: float, right: float):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = OxmlElement("w:tcMar")
    for tag, cm_val in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        mar.append(_margin_child(tag, cm_to_twips(cm_val)))
    _replace_child(
        tcPr,
        "w:tcMar",
        mar,
        (
            "w:textDirection",
            "w:tcFitText",
            "w:vAlign",
            "w:hideMark",
            "w:headers",
            "w:cellIns",
            "w:cellDel",
            "w:cellMerge",
            "w:tcPrChange",
        ),
    )


def set_row_properties(
    row,
    *,
    cant_split: bool = True,
    header: bool = False,
    height_cm: float | None = None,
    height_rule: str = "exact",
):
    trPr = row._tr.get_or_add_trPr()
    for tag in ("w:cantSplit", "w:trHeight", "w:tblHeader"):
        old = trPr.find(qn(tag))
        if old is not None:
            trPr.remove(old)
    if cant_split:
        trPr.append(OxmlElement("w:cantSplit"))
    if height_cm is not None:
        tr_height = OxmlElement("w:trHeight")
        tr_height.set(qn("w:val"), str(cm_to_twips(height_cm)))
        tr_height.set(qn("w:hRule"), height_rule)
        trPr.append(tr_height)
    if header:
        tbl_header = OxmlElement("w:tblHeader")
        tbl_header.set(qn("w:val"), "true")
        trPr.append(tbl_header)


def set_table_fixed_layout(
    table: Table,
    widths_cm: Sequence[float],
    total_width_cm: float = CONTENT_WIDTH_CM,
):
    if not widths_cm:
        raise ValueError("表格列宽不能为空")
    width_sum = sum(widths_cm)
    if width_sum <= 0:
        raise ValueError("表格列宽总和必须大于 0")
    normalized = [w * total_width_cm / width_sum for w in widths_cm]
    table.autofit = False
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    tblPr = table._tbl.tblPr

    tblW = OxmlElement("w:tblW")
    tblW.set(qn("w:w"), str(cm_to_twips(total_width_cm)))
    tblW.set(qn("w:type"), "dxa")
    _replace_child(
        tblPr,
        "w:tblW",
        tblW,
        (
            "w:jc",
            "w:tblCellSpacing",
            "w:tblInd",
            "w:tblBorders",
            "w:shd",
            "w:tblLayout",
            "w:tblCellMar",
            "w:tblLook",
            "w:tblCaption",
            "w:tblDescription",
            "w:tblPrChange",
        ),
    )

    tblLayout = OxmlElement("w:tblLayout")
    tblLayout.set(qn("w:type"), "fixed")
    _replace_child(
        tblPr,
        "w:tblLayout",
        tblLayout,
        ("w:tblCellMar", "w:tblLook", "w:tblCaption", "w:tblDescription", "w:tblPrChange"),
    )

    for col_idx, width_cm in enumerate(normalized):
        table.columns[col_idx].width = Cm(width_cm)
        for row in table.rows:
            row.cells[col_idx].width = Cm(width_cm)
    return normalized


def set_page_numbering(section, fmt: str | None, start: int | None):
    sectPr = section._sectPr
    old = sectPr.find(qn("w:pgNumType"))
    if old is not None:
        sectPr.remove(old)
    if fmt is None:
        return
    pg = OxmlElement("w:pgNumType")
    pg.set(qn("w:fmt"), fmt)
    if start is not None:
        pg.set(qn("w:start"), str(start))
    _insert_before(
        sectPr,
        pg,
        (
            "w:cols",
            "w:formProt",
            "w:vAlign",
            "w:noEndnote",
            "w:titlePg",
            "w:textDirection",
            "w:bidi",
            "w:rtlGutter",
            "w:docGrid",
            "w:printerSettings",
            "w:sectPrChange",
        ),
    )


def _add_field_char(paragraph: Paragraph, char_type: str):
    run = paragraph.add_run()
    fld = OxmlElement("w:fldChar")
    fld.set(qn("w:fldCharType"), char_type)
    run._r.append(fld)
    return run


def _add_instr_text(paragraph: Paragraph, instruction: str):
    run = paragraph.add_run()
    instr = OxmlElement("w:instrText")
    instr.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
    instr.text = f" {instruction} "
    run._r.append(instr)
    return run


def add_field(
    paragraph: Paragraph,
    instruction: str,
    cached_text: str,
    *,
    size: float = 8.2,
    color: str = MUTED,
):
    _add_field_char(paragraph, "begin")
    _add_instr_text(paragraph, instruction)
    _add_field_char(paragraph, "separate")
    run = paragraph.add_run(cached_text)
    apply_run_font(run, size=size, color=color)
    _add_field_char(paragraph, "end")


def set_update_fields(doc: Document):
    settings = doc.settings.element
    for existing in settings.findall(qn("w:updateFields")):
        settings.remove(existing)
    update = OxmlElement("w:updateFields")
    update.set(qn("w:val"), "true")
    settings.append(update)


def clear_header_footer_container(container):
    element = container._element
    for child in list(element):
        if child.tag in (qn("w:p"), qn("w:tbl")):
            element.remove(child)
    return container.add_paragraph()


def _get_or_add_style(doc: Document, name: str, style_type=WD_STYLE_TYPE.PARAGRAPH):
    try:
        return doc.styles[name]
    except KeyError:
        return doc.styles.add_style(name, style_type)


def setup_document_defaults(doc: Document):
    styles_el = doc.styles.element
    doc_defaults = styles_el.find(qn("w:docDefaults"))
    if doc_defaults is None:
        doc_defaults = OxmlElement("w:docDefaults")
        styles_el.insert(0, doc_defaults)
    rpr_default = doc_defaults.find(qn("w:rPrDefault"))
    if rpr_default is None:
        rpr_default = OxmlElement("w:rPrDefault")
        doc_defaults.insert(0, rpr_default)
    rPr = rpr_default.find(qn("w:rPr"))
    if rPr is None:
        rPr = OxmlElement("w:rPr")
        rpr_default.append(rPr)
    _set_rfonts(rPr, LATIN, SANS, LATIN)
    lang = OxmlElement("w:lang")
    lang.set(qn("w:val"), "zh-CN")
    lang.set(qn("w:eastAsia"), "zh-CN")
    _replace_child(rPr, "w:lang", lang, ())

    ppr_default = doc_defaults.find(qn("w:pPrDefault"))
    if ppr_default is None:
        ppr_default = OxmlElement("w:pPrDefault")
        doc_defaults.append(ppr_default)
    pPr = ppr_default.find(qn("w:pPr"))
    if pPr is None:
        pPr = OxmlElement("w:pPr")
        ppr_default.append(pPr)
    spacing = OxmlElement("w:spacing")
    spacing.set(qn("w:after"), "80")
    spacing.set(qn("w:line"), "360")
    spacing.set(qn("w:lineRule"), "auto")
    _replace_child(
        pPr,
        "w:spacing",
        spacing,
        (
            "w:ind",
            "w:contextualSpacing",
            "w:mirrorIndents",
            "w:suppressOverlap",
            "w:jc",
            "w:rPr",
            "w:sectPr",
            "w:pPrChange",
        ),
    )


def setup_styles(doc: Document):
    setup_document_defaults(doc)

    normal = doc.styles["Normal"]
    apply_style_font(normal, east_asia_font=SANS, ascii_font=LATIN, size=10.5, color=INK)
    normal.font.italic = False
    normal.paragraph_format.line_spacing = 1.55
    normal.paragraph_format.space_after = Pt(4)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    h1 = doc.styles["Heading 1"]
    apply_style_font(h1, east_asia_font=SERIF, ascii_font=SERIF, size=20, color=DEEP_SEA, bold=False)
    h1.font.italic = False
    h1.paragraph_format.page_break_before = True
    h1.paragraph_format.keep_with_next = True
    h1.paragraph_format.space_before = Pt(0)
    h1.paragraph_format.space_after = Pt(14)
    h1.paragraph_format.line_spacing = 1.2
    h1.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    set_paragraph_borders(
        h1.element.get_or_add_pPr(),
        bottom={"val": "single", "sz": 8, "space": 5, "color": HAIRLINE},
    )

    h2 = doc.styles["Heading 2"]
    apply_style_font(h2, east_asia_font=SANS, ascii_font=SANS, size=15, color=DEEP_SEA, bold=True)
    h2.font.italic = False
    h2.paragraph_format.keep_with_next = True
    h2.paragraph_format.space_before = Pt(14)
    h2.paragraph_format.space_after = Pt(6)
    h2.paragraph_format.line_spacing = 1.25
    h2.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    h3 = doc.styles["Heading 3"]
    apply_style_font(h3, east_asia_font=SANS, ascii_font=SANS, size=12.5, color=PRIMARY, bold=True)
    h3.font.italic = False
    h3.paragraph_format.keep_with_next = True
    h3.paragraph_format.space_before = Pt(11)
    h3.paragraph_format.space_after = Pt(4)
    h3.paragraph_format.line_spacing = 1.3
    h3.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    h4 = doc.styles["Heading 4"]
    apply_style_font(h4, east_asia_font=SANS, ascii_font=SANS, size=10.8, color=INK, bold=True)
    h4.font.italic = False
    h4.paragraph_format.keep_with_next = True
    h4.paragraph_format.space_before = Pt(8)
    h4.paragraph_format.space_after = Pt(3)
    h4.paragraph_format.line_spacing = 1.3
    h4.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    body = _get_or_add_style(doc, "Report Body")
    apply_style_font(body, east_asia_font=SANS, ascii_font=LATIN, size=10.5, color=INK)
    body.paragraph_format.line_spacing = 1.55
    body.paragraph_format.space_after = Pt(4)
    body.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    body.paragraph_format.widow_control = True

    front_title = _get_or_add_style(doc, "Front Title")
    apply_style_font(front_title, east_asia_font=SERIF, ascii_font=SERIF, size=20, color=DEEP_SEA, bold=False)
    front_title.paragraph_format.keep_with_next = True
    front_title.paragraph_format.space_before = Pt(0)
    front_title.paragraph_format.space_after = Pt(14)
    front_title.paragraph_format.line_spacing = 1.2
    set_paragraph_borders(
        front_title.element.get_or_add_pPr(),
        bottom={"val": "single", "sz": 8, "space": 5, "color": HAIRLINE},
    )

    table_caption = _get_or_add_style(doc, "Table Caption")
    apply_style_font(table_caption, east_asia_font=SANS, ascii_font=LATIN, size=9.2, color=DEEP_SEA)
    table_caption.paragraph_format.keep_with_next = True
    table_caption.paragraph_format.space_before = Pt(8)
    table_caption.paragraph_format.space_after = Pt(3)
    table_caption.paragraph_format.line_spacing = 1.25
    table_caption.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    table_body = _get_or_add_style(doc, "Table Body")
    apply_style_font(table_body, east_asia_font=SANS, ascii_font=LATIN, size=8.8, color=INK)
    table_body.paragraph_format.space_before = Pt(0)
    table_body.paragraph_format.space_after = Pt(0)
    table_body.paragraph_format.line_spacing = 1.25
    table_body.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT

    figure_caption = _get_or_add_style(doc, "Figure Caption")
    apply_style_font(figure_caption, east_asia_font=SANS, ascii_font=LATIN, size=9.5, color=MUTED)
    figure_caption.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    figure_caption.paragraph_format.space_before = Pt(2)
    figure_caption.paragraph_format.space_after = Pt(0)
    figure_caption.paragraph_format.line_spacing = 1.25

    screenshot_caption = _get_or_add_style(doc, "Screenshot Caption")
    apply_style_font(screenshot_caption, east_asia_font=SANS, ascii_font=LATIN, size=8.8, color=MUTED)
    screenshot_caption.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    screenshot_caption.paragraph_format.space_before = Pt(2)
    screenshot_caption.paragraph_format.space_after = Pt(6)
    screenshot_caption.paragraph_format.line_spacing = 1.25

    callout_label = _get_or_add_style(doc, "Callout Label")
    apply_style_font(callout_label, east_asia_font=SANS, ascii_font=LATIN, size=9.2, color=DEEP_SEA, bold=True)
    callout_label.paragraph_format.keep_with_next = True
    callout_label.paragraph_format.space_before = Pt(0)
    callout_label.paragraph_format.space_after = Pt(2)
    callout_label.paragraph_format.line_spacing = 1.2

    callout_body = _get_or_add_style(doc, "Callout Body")
    apply_style_font(callout_body, east_asia_font=SANS, ascii_font=LATIN, size=9.8, color=INK)
    callout_body.paragraph_format.space_before = Pt(0)
    callout_body.paragraph_format.space_after = Pt(2)
    callout_body.paragraph_format.line_spacing = 1.42

    toc1 = _get_or_add_style(doc, "TOC 1")
    apply_style_font(toc1, east_asia_font=SANS, ascii_font=LATIN, size=10, color=DEEP_SEA, bold=True)
    toc1.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    toc1.paragraph_format.line_spacing = Pt(20)
    toc1.paragraph_format.space_before = Pt(2)
    toc1.paragraph_format.space_after = Pt(0)
    toc1.paragraph_format.keep_together = True

    toc2 = _get_or_add_style(doc, "TOC 2")
    apply_style_font(toc2, east_asia_font=SANS, ascii_font=LATIN, size=9.3, color=INK)
    toc2.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    toc2.paragraph_format.line_spacing = Pt(17.5)
    toc2.paragraph_format.left_indent = Cm(0.55)
    toc2.paragraph_format.space_before = Pt(0)
    toc2.paragraph_format.space_after = Pt(0)
    toc2.paragraph_format.keep_together = True

    # 避免 Word 对未显式命名的样式使用默认主题字体
    for style_name in ("Header", "Footer", "Caption"):
        try:
            style = doc.styles[style_name]
            apply_style_font(style, east_asia_font=SANS, ascii_font=LATIN, size=8.5, color=MUTED)
        except KeyError:
            pass


# ---------------------------------------------------------------------------
# 报告构建器
# ---------------------------------------------------------------------------


EXPECTED_FIGURE_BANDS = [
    ["fig2_1_use_case", "fig2_2_activity"],
    ["fig3_1_modules", "fig3_2_architecture"],
    ["fig3_3_er_core", "fig3_4_er_experience"],
    ["fig4_1_class_auth", "fig4_2_seq_auth"],
    ["fig4_3_class_planning", "fig4_4_seq_planning"],
    ["fig4_5_class_execution", "fig4_6_seq_execution"],
    ["fig4_7_class_experience", "fig4_8_seq_experience"],
]


class ReportBuilder:
    def __init__(
        self,
        doc: Document,
        prs: PRSModel,
        theme: dict[str, Any],
        heading_plan: list[tuple[int, str]],
        page_map: dict[str, int],
        *,
        allow_missing_diagrams: bool,
        prepared_diagrams: dict[str, PreparedImage],
        prepared_screenshots: dict[str, PreparedImage],
    ):
        self.doc = doc
        self.prs = prs
        self.theme = theme
        self.heading_plan = heading_plan
        self.page_map = page_map
        self.allow_missing_diagrams = allow_missing_diagrams
        self.prepared_diagrams = prepared_diagrams
        self.prepared_screenshots = prepared_screenshots

        self.toc_cursor = 0
        self.current_chapter = "0"
        self.table_counters: dict[str, int] = {}
        self.prs_rendered_tables: set[int] = set()
        self.inserted_diagram_keys: list[str] = []
        self.inserted_screenshot_ids: list[str] = []
        self.figure_bands: list[list[str]] = []
        self.first_body_h1 = False
        self.created_figure_pages: list[str] = []

    # ---- 基础布局辅助 ----

    def _last_body_element(self):
        body = self.doc.element.body
        for child in reversed(list(body)):
            if child.tag == qn("w:sectPr"):
                continue
            return child
        return None

    def _ensure_table_separator(self):
        last = self._last_body_element()
        if last is not None and last.tag == qn("w:tbl"):
            p = self.doc.add_paragraph()
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
            p.paragraph_format.line_spacing = Pt(1)
            r = p.add_run(" ")
            apply_run_font(r, size=1, color=INK)

    def _shrink_last_section_break(self):
        last_p = None
        for p in self.doc.element.body.findall(qn("w:p")):
            pPr = p.find(qn("w:pPr"))
            if pPr is not None and pPr.find(qn("w:sectPr")) is not None:
                last_p = p
        if last_p is None:
            return
        pPr = last_p.find(qn("w:pPr"))
        if pPr is None:
            pPr = OxmlElement("w:pPr")
            last_p.insert(0, pPr)
        spacing = OxmlElement("w:spacing")
        spacing.set(qn("w:before"), "0")
        spacing.set(qn("w:after"), "0")
        spacing.set(qn("w:line"), "20")
        spacing.set(qn("w:lineRule"), "exact")
        _replace_child(
            pPr,
            "w:spacing",
            spacing,
            (
                "w:ind",
                "w:contextualSpacing",
                "w:mirrorIndents",
                "w:suppressOverlap",
                "w:jc",
                "w:textDirection",
                "w:textAlignment",
                "w:textboxTightWrap",
                "w:outlineLvl",
                "w:divId",
                "w:cnfStyle",
                "w:rPr",
                "w:sectPr",
                "w:pPrChange",
            ),
        )
        rPr = pPr.find(qn("w:rPr"))
        if rPr is None:
            rPr = OxmlElement("w:rPr")
            _insert_before(pPr, rPr, ("w:sectPr", "w:pPrChange"))
        sz = OxmlElement("w:sz")
        sz.set(qn("w:val"), "2")
        szcs = OxmlElement("w:szCs")
        szcs.set(qn("w:val"), "2")
        _replace_child(rPr, "w:sz", sz, ("w:szCs", "w:highlight", "w:u", "w:effect", "w:bdr", "w:shd", "w:fitText", "w:vertAlign", "w:rtl", "w:cs", "w:em", "w:lang", "w:eastAsianLayout", "w:specVanish", "w:oMath"))
        _replace_child(rPr, "w:szCs", szcs, ("w:highlight", "w:u", "w:effect", "w:bdr", "w:shd", "w:fitText", "w:vertAlign", "w:rtl", "w:cs", "w:em", "w:lang", "w:eastAsianLayout", "w:specVanish", "w:oMath"))

    def _configure_section(
        self,
        section,
        *,
        landscape: bool,
        header_footer: bool,
        page_num_fmt: str | None,
        page_start: int | None,
        cover: bool = False,
    ):
        if landscape:
            section.orientation = WD_ORIENT.LANDSCAPE
            section.page_width = Cm(29.7)
            section.page_height = Cm(21.0)
            section.top_margin = Cm(1.15)
            section.bottom_margin = Cm(1.15)
            section.left_margin = Cm(1.85)
            section.right_margin = Cm(1.85)
            section.header_distance = Cm(0.45)
            section.footer_distance = Cm(0.45)
            content_width = LANDSCAPE_CONTENT_WIDTH_CM
        else:
            section.orientation = WD_ORIENT.PORTRAIT
            section.page_width = Cm(A4_WIDTH_CM)
            section.page_height = Cm(A4_HEIGHT_CM)
            if cover:
                section.top_margin = Cm(0)
                section.bottom_margin = Cm(0)
                section.left_margin = Cm(0)
                section.right_margin = Cm(0)
                section.header_distance = Cm(0)
                section.footer_distance = Cm(0)
            else:
                section.top_margin = Cm(2.1)
                section.bottom_margin = Cm(2.0)
                section.left_margin = Cm(2.4)
                section.right_margin = Cm(2.4)
                section.header_distance = Cm(0.8)
                section.footer_distance = Cm(0.8)
            content_width = CONTENT_WIDTH_CM
        section.gutter = Cm(0)
        section.different_first_page_header_footer = False
        set_page_numbering(section, page_num_fmt, page_start)
        if not cover:
            self._configure_header_footer(section, content_width, page_num_fmt, header_footer)

    def _configure_header_footer(self, section, content_width_cm: float, page_fmt: str | None, enabled: bool):
        header = section.header
        footer = section.footer
        header.is_linked_to_previous = False
        footer.is_linked_to_previous = False

        hp = clear_header_footer_container(header)
        fp = clear_header_footer_container(footer)
        if not enabled:
            return

        hp.paragraph_format.space_before = Pt(0)
        hp.paragraph_format.space_after = Pt(0)
        hp.paragraph_format.line_spacing = 1.0
        hp.paragraph_format.tab_stops.add_tab_stop(
            Cm(content_width_cm), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.SPACES
        )
        left_run = hp.add_run(rc.REPORT_META["short_title"])
        apply_run_font(left_run, size=8.0, color=MUTED)
        hp.add_run("\t")
        right_run = hp.add_run(f"{rc.REPORT_META['date']} · 内部交付")
        apply_run_font(right_run, size=8.0, color=MUTED)
        set_paragraph_borders(
            hp,
            bottom={"val": "single", "sz": 4, "space": 3, "color": HAIRLINE},
        )

        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        fp.paragraph_format.space_before = Pt(0)
        fp.paragraph_format.space_after = Pt(0)
        fp.paragraph_format.line_spacing = 1.0
        dash_left = fp.add_run("— ")
        apply_run_font(dash_left, size=8.2, color=MUTED)
        instruction = "PAGE \\* ROMAN" if page_fmt == "upperRoman" else "PAGE \\* ARABIC"
        cached = "I" if page_fmt == "upperRoman" else "1"
        add_field(fp, instruction, cached, size=8.2, color=MUTED)
        dash_right = fp.add_run(" —")
        apply_run_font(dash_right, size=8.2, color=MUTED)

    # ---- 文本与行内格式 ----

    def _add_inline_runs(
        self,
        paragraph: Paragraph,
        text: str,
        *,
        east_asia_font: str,
        ascii_font: str,
        size: float,
        color: str,
        bold: bool = False,
        code_color: str = PRIMARY,
        code_ascii_font: str = MONO,
    ):
        def add_plain(chunk: str, is_bold: bool):
            if not chunk:
                return
            for piece_idx, piece in enumerate(re.split(r"(`[^`]+`)", chunk)):
                if not piece:
                    continue
                if piece.startswith("`") and piece.endswith("`") and len(piece) >= 2:
                    run = paragraph.add_run(piece[1:-1])
                    apply_run_font(
                        run,
                        east_asia_font=SANS,
                        ascii_font=code_ascii_font,
                        size=max(7.4, size - 0.4),
                        color=code_color,
                        bold=is_bold,
                        italic=False,
                    )
                else:
                    run = paragraph.add_run(piece)
                    apply_run_font(
                        run,
                        east_asia_font=east_asia_font,
                        ascii_font=ascii_font,
                        size=size,
                        color=color,
                        bold=is_bold,
                        italic=False,
                    )

        for part in re.split(r"(\*\*.*?\*\*)", text):
            if not part:
                continue
            if part.startswith("**") and part.endswith("**") and len(part) >= 4:
                add_plain(part[2:-2], True)
            else:
                add_plain(part, bold)

    def add_front_title(self, text: str, *, page_break_before: bool = False):
        p = self.doc.add_paragraph(style="Front Title")
        p.paragraph_format.page_break_before = page_break_before
        p.paragraph_format.keep_with_next = True
        self._add_inline_runs(
            p,
            text,
            east_asia_font=SERIF,
            ascii_font=SERIF,
            size=20,
            color=DEEP_SEA,
            bold=False,
        )
        return p

    def add_heading(self, level: int, text: str):
        if level not in (1, 2, 3, 4):
            raise ValueError(f"不支持的标题级别：{level}")
        if level in (1, 2):
            if self.toc_cursor >= len(self.heading_plan):
                raise RuntimeError(f"标题超出目录计划：({level}, {text!r})")
            expected = self.heading_plan[self.toc_cursor]
            if expected != (level, text):
                raise RuntimeError(f"标题顺序与目录计划不一致：实际 {(level, text)!r}，期望 {expected!r}")
            self.toc_cursor += 1
        if level == 1:
            self.current_chapter = self._chapter_key(text)
        p = self.doc.add_paragraph(style=f"Heading {level}")
        p.paragraph_format.keep_with_next = True
        if level == 1:
            if self.first_body_h1:
                p.paragraph_format.page_break_before = False
                self.first_body_h1 = False
            else:
                p.paragraph_format.page_break_before = True
        font = SERIF if level == 1 else SANS
        size = {1: 20.0, 2: 15.0, 3: 12.5, 4: 10.8}[level]
        color = {1: DEEP_SEA, 2: DEEP_SEA, 3: PRIMARY, 4: INK}[level]
        bold = level in (2, 3, 4)
        self._add_inline_runs(
            p,
            text,
            east_asia_font=font,
            ascii_font=font,
            size=size,
            color=color,
            bold=bold,
            code_color=color,
        )
        return p

    def _chapter_key(self, text: str) -> str:
        match = re.match(r"第\s*(\d+)\s*章", text)
        if match:
            return match.group(1)
        match = re.match(r"附录\s*([A-Z])", text)
        if match:
            return match.group(1)
        if "参考资料" in text:
            return "R"
        return "0"

    def _next_table_label(self) -> str:
        key = self.current_chapter
        count = self.table_counters.get(key, 0) + 1
        self.table_counters[key] = count
        return f"{key}-{count}"

    def add_p(self, text: str, *, style: str = "Report Body", size: float = 10.5, color: str = INK):
        p = self.doc.add_paragraph(style=style)
        p.paragraph_format.keep_with_next = False
        self._add_inline_runs(
            p,
            text,
            east_asia_font=SANS,
            ascii_font=LATIN,
            size=size,
            color=color,
            bold=False,
        )
        return p

    def add_caption_note(self, text: str):
        p = self.doc.add_paragraph(style="Figure Caption")
        self._add_inline_runs(
            p,
            text,
            east_asia_font=SANS,
            ascii_font=LATIN,
            size=9.0,
            color=MUTED,
            bold=False,
        )
        return p

    def add_bullets(self, items: Sequence[str]):
        paragraphs = []
        for item in items:
            p = self.doc.add_paragraph(style="Report Body")
            p.paragraph_format.left_indent = Cm(0.58)
            p.paragraph_format.first_line_indent = Cm(-0.36)
            p.paragraph_format.line_spacing = 1.45
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = False
            bullet = p.add_run("• ")
            apply_run_font(bullet, size=10.5, color=PRIMARY, bold=True)
            self._add_inline_runs(
                p,
                item,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=10.5,
                color=INK,
                bold=False,
            )
            paragraphs.append(p)
        return paragraphs

    def add_numbers(self, items: Sequence[str]):
        paragraphs = []
        for idx, item in enumerate(items, start=1):
            p = self.doc.add_paragraph(style="Report Body")
            p.paragraph_format.left_indent = Cm(0.66)
            p.paragraph_format.first_line_indent = Cm(-0.44)
            p.paragraph_format.line_spacing = 1.45
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.keep_with_next = False
            prefix = p.add_run(f"{idx}. ")
            apply_run_font(prefix, size=10.5, color=PRIMARY, bold=True)
            self._add_inline_runs(
                p,
                item,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=10.5,
                color=INK,
                bold=False,
            )
            paragraphs.append(p)
        return paragraphs

    # ---- 提示框 ----

    def add_callout(self, kind: str, label: str, paragraphs: Sequence[str]):
        self._ensure_table_separator()
        mapping = {
            "deep": (DEEP_SEA, BLUE_TINT, DEEP_SEA),
            "rust": (RUST, RUST_TINT, RUST_INK),
            "gold": (GOLD, GOLD_TINT, GOLD_STROKE),
        }
        if kind not in mapping:
            raise ValueError(f"未知提示框类型：{kind}")
        accent, tint, label_color = mapping[kind]

        table = self.doc.add_table(rows=1, cols=1)
        set_table_fixed_layout(table, [CONTENT_WIDTH_CM], CONTENT_WIDTH_CM)
        nil = {"val": "nil"}
        set_table_borders(
            table,
            top=nil,
            bottom=nil,
            left=nil,
            right=nil,
            insideH=nil,
            insideV=nil,
        )
        set_table_cell_margins(table, 0.16, 0.16, 0.30, 0.30)
        cell = table.cell(0, 0)
        set_cell_shading(cell, tint)
        set_cell_borders(
            cell,
            top=nil,
            bottom=nil,
            right=nil,
            left={"val": "single", "sz": 24, "space": 0, "color": accent},
        )
        cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
        set_cell_margins(cell, 0.16, 0.16, 0.34, 0.30)

        lp = cell.paragraphs[0]
        lp.style = self.doc.styles["Callout Label"]
        lp.paragraph_format.space_before = Pt(0)
        lp.paragraph_format.space_after = Pt(2)
        lp.paragraph_format.keep_with_next = True
        self._add_inline_runs(
            lp,
            label,
            east_asia_font=SANS,
            ascii_font=LATIN,
            size=9.2,
            color=label_color,
            bold=True,
        )
        for text in paragraphs:
            p = cell.add_paragraph(style="Callout Body")
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(2)
            p.paragraph_format.line_spacing = 1.42
            if text.lstrip().startswith(("• ", "1.", "2.", "3.", "4.", "5.", "6.", "7.", "8.", "9.")):
                p.paragraph_format.left_indent = Cm(0.28)
                p.paragraph_format.first_line_indent = Cm(-0.28)
            self._add_inline_runs(
                p,
                text,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=9.8,
                color=INK,
                bold=False,
            )
        should_keep = len(paragraphs) <= 10 and sum(len(x) for x in paragraphs) <= 1600
        set_row_properties(table.rows[0], cant_split=should_keep)
        return table

    # ---- 表格 ----

    def _compute_widths(self, headers: Sequence[str], rows: Sequence[Sequence[str]]) -> list[float]:
        cols = len(headers)
        weights = []
        for col in range(cols):
            texts = [headers[col]] + [row[col] for row in rows if col < len(row)]
            avg_len = sum(len(_norm_ws(t)) for t in texts) / max(1, len(texts))
            weights.append(max(0.8, min(45.0, avg_len)) ** 0.58)
        total = sum(weights) or 1.0
        widths = [max(1.4, w * CONTENT_WIDTH_CM / total) for w in weights]
        scale = CONTENT_WIDTH_CM / sum(widths)
        return [w * scale for w in widths]

    def _clear_cell(self, cell: _Cell):
        for p in list(cell.paragraphs):
            p._p.getparent().remove(p._p)
        return cell.add_paragraph()

    def add_table(
        self,
        headers: Sequence[str],
        rows: Sequence[Sequence[str]],
        caption: str = "",
        *,
        widths: Sequence[float] | None = None,
        font_size: float | None = None,
        keep_together: bool = False,
        prs_index: int | None = None,
    ):
        self._ensure_table_separator()
        cols = len(headers)
        if cols == 0:
            raise ValueError("表格至少需要一列")
        normalized_rows: list[list[str]] = []
        for row in rows:
            if len(row) != cols:
                raise ValueError(f"表格列数不一致：表头 {cols}，数据 {len(row)}（{caption}）")
            normalized_rows.append([str(cell) for cell in row])

        if caption:
            cap = self.doc.add_paragraph(style="Table Caption")
            cap.paragraph_format.keep_with_next = True
            label_run = cap.add_run(f"表 {self._next_table_label()}　")
            apply_run_font(label_run, east_asia_font=SANS, ascii_font=LATIN, size=9.2, color=PRIMARY, bold=True)
            self._add_inline_runs(
                cap,
                caption,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=9.2,
                color=DEEP_SEA,
                bold=False,
                code_color=PRIMARY,
            )

        widths_cm = list(widths) if widths else self._compute_widths(headers, normalized_rows)
        if len(widths_cm) != cols:
            raise ValueError(f"列宽数量 {len(widths_cm)} 与列数 {cols} 不一致（{caption}）")
        if font_size is None:
            if cols >= 5:
                font_size = 8.0
            elif cols == 4:
                font_size = 8.2
            else:
                font_size = 8.3
        font_size = max(7.6, min(9.0, font_size))

        table = self.doc.add_table(rows=len(normalized_rows) + 1, cols=cols)
        set_table_fixed_layout(table, widths_cm, CONTENT_WIDTH_CM)
        set_table_borders(
            table,
            top={"val": "single", "sz": 10, "space": 0, "color": DEEP_SEA},
            bottom={"val": "single", "sz": 10, "space": 0, "color": DEEP_SEA},
            left={"val": "nil"},
            right={"val": "nil"},
            insideH={"val": "single", "sz": 4, "space": 0, "color": HAIRLINE},
            insideV={"val": "nil"},
        )
        set_table_cell_margins(table, 0.085, 0.085, 0.15, 0.15)

        header_row = table.rows[0]
        set_row_properties(header_row, cant_split=True, header=True)
        for col_idx, header_text in enumerate(headers):
            cell = header_row.cells[col_idx]
            set_cell_shading(cell, DEEP_SEA)
            set_cell_borders(
                cell,
                top={"val": "nil"},
                left={"val": "nil"},
                right={"val": "nil"},
                bottom={"val": "single", "sz": 8, "space": 0, "color": DEEP_SEA},
            )
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = self._clear_cell(cell)
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.2
            self._add_inline_runs(
                p,
                str(header_text),
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=font_size,
                color=SURFACE,
                bold=True,
                code_color=SURFACE,
            )

        for r_idx, row_data in enumerate(normalized_rows):
            row = table.rows[r_idx + 1]
            set_row_properties(row, cant_split=True)
            for c_idx, raw_text in enumerate(row_data):
                cell = row.cells[c_idx]
                if r_idx % 2 == 1:
                    set_cell_shading(cell, ROW_ALT)
                cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
                lines = [line.rstrip() for line in str(raw_text).split("\n")]
                lines = [line for line in lines if line.strip()] or [""]
                first_p = self._clear_cell(cell)
                for line_idx, line in enumerate(lines):
                    p = first_p if line_idx == 0 else cell.add_paragraph()
                    p.style = self.doc.styles["Table Body"]
                    p.paragraph_format.space_before = Pt(0)
                    p.paragraph_format.space_after = Pt(0)
                    p.paragraph_format.line_spacing = 1.25
                    p.paragraph_format.keep_with_next = bool(keep_together and r_idx < len(normalized_rows) - 1)
                    if line:
                        self._add_inline_runs(
                            p,
                            line,
                            east_asia_font=SANS,
                            ascii_font=LATIN,
                            size=font_size,
                            color=INK,
                            bold=False,
                            code_color=PRIMARY,
                        )
        if prs_index is not None:
            if prs_index in self.prs_rendered_tables:
                raise RuntimeError(f"PRS 表 T{prs_index} 被重复渲染")
            self.prs_rendered_tables.add(prs_index)
        return table

    def add_prs_table(
        self,
        table_index: int,
        *,
        caption: str | None = None,
        widths: Sequence[float] | None = None,
        font_size: float | None = None,
    ):
        rows = self.prs.tables[table_index]
        if not rows or len(rows) < 2:
            raise RuntimeError(f"PRS 表 T{table_index} 缺少数据")
        header = rows[0]
        data = rows[1:]
        caption = caption or PRS_TABLE_CAPTIONS[table_index]
        widths = widths or PRS_TABLE_WIDTHS.get(table_index)
        if font_size is None:
            cols = len(header)
            font_size = 8.0 if cols >= 5 else 8.2 if cols == 4 else 8.3
        return self.add_table(
            header,
            data,
            caption,
            widths=widths,
            font_size=font_size,
            prs_index=table_index,
        )

    # ---- 截图布局 ----

    def _add_picture_run(
        self,
        paragraph: Paragraph,
        image: PreparedImage,
        *,
        width_cm: float | None = None,
        height_cm: float | None = None,
        max_width_cm: float | None = None,
    ):
        width = width_cm
        height = height_cm
        if width is not None and height is None:
            if max_width_cm is not None:
                width = min(width, max_width_cm)
            height = width * image.height / image.width
        elif height is not None and width is None:
            width = height * image.width / image.height
        elif width is None and height is None:
            width = min(15.0, max_width_cm or 15.0)
            height = width * image.height / image.width
        if width is None:
            width = (height or 10.0) * image.width / image.height
        run = paragraph.add_run()
        stream = io.BytesIO(image.bytes_data)
        if height_cm is not None and width_cm is None:
            run.add_picture(stream, height=Cm(height))
        else:
            run.add_picture(stream, width=Cm(width))

    def _screenshot_caption_paragraph(self, paragraph: Paragraph, caption: str):
        paragraph.style = self.doc.styles["Screenshot Caption"]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        paragraph.paragraph_format.space_before = Pt(2)
        paragraph.paragraph_format.space_after = Pt(6)
        paragraph.paragraph_format.line_spacing = 1.25
        number, sep, rest = caption.partition("　")
        if sep:
            r = paragraph.add_run(number)
            apply_run_font(r, east_asia_font=SANS, ascii_font=LATIN, size=8.8, color=PRIMARY, bold=True)
            self._add_inline_runs(
                paragraph,
                "　" + rest,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=8.8,
                color=MUTED,
                bold=False,
            )
        else:
            self._add_inline_runs(
                paragraph,
                caption,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=8.8,
                color=MUTED,
                bold=False,
            )

    def _layout_table(self, rows: int, cols: int):
        table = self.doc.add_table(rows=rows, cols=cols)
        col_w = CONTENT_WIDTH_CM / cols
        set_table_fixed_layout(table, [col_w] * cols, CONTENT_WIDTH_CM)
        nil = {"val": "nil"}
        set_table_borders(
            table,
            top=nil,
            bottom=nil,
            left=nil,
            right=nil,
            insideH=nil,
            insideV=nil,
        )
        set_table_cell_margins(table, 0.06, 0.04, 0.14, 0.14)
        return table, col_w

    def _insert_single_screenshot(self, spec: dict[str, Any], width_cm: float):
        image = self.prepared_screenshots[spec["id"]]
        max_height = 18.6
        display_w = min(width_cm, CONTENT_WIDTH_CM)
        if display_w * image.height / image.width > max_height:
            display_w = max_height * image.width / image.height
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.0
        p.paragraph_format.keep_with_next = True
        p.paragraph_format.keep_together = True
        self._add_picture_run(p, image, width_cm=display_w)
        cap = self.doc.add_paragraph()
        self._screenshot_caption_paragraph(cap, spec["caption"])
        cap.paragraph_format.keep_with_next = False
        self.inserted_screenshot_ids.append(spec["id"])

    def _insert_screenshot_grid(
        self,
        specs: Sequence[dict[str, Any]],
        *,
        cols: int,
        mode: str,
        size_cm: float,
    ):
        rows = math.ceil(len(specs) / cols)
        table, cell_w = self._layout_table(rows, cols)
        cell_inner = cell_w - 0.32
        images = [self.prepared_screenshots[spec["id"]] for spec in specs]
        common_h = None
        if mode in ("pair_height", "grid"):
            limits = [cell_inner * img.height / img.width for img in images]
            common_h = min(size_cm, min(limits), 15.5)
        for idx, spec in enumerate(specs):
            row_idx = idx // cols
            col_idx = idx % cols
            cell = table.cell(row_idx, col_idx)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            image = self.prepared_screenshots[spec["id"]]
            img_p = self._clear_cell(cell)
            img_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            img_p.paragraph_format.space_before = Pt(2)
            img_p.paragraph_format.space_after = Pt(0)
            img_p.paragraph_format.line_spacing = 1.0
            img_p.paragraph_format.keep_with_next = True
            img_p.paragraph_format.keep_together = True
            if mode == "pair_width":
                self._add_picture_run(img_p, image, width_cm=min(size_cm, cell_inner))
            else:
                self._add_picture_run(img_p, image, height_cm=common_h)
            cap = cell.add_paragraph()
            self._screenshot_caption_paragraph(cap, spec["caption"])
            if row_idx < rows - 1:
                cap.paragraph_format.keep_with_next = True
            self.inserted_screenshot_ids.append(spec["id"])
        for row in table.rows:
            set_row_properties(row, cant_split=True)

    def add_screenshot_group(self, group_id: str):
        layouts = rc.SCREENSHOT_GROUPS[group_id]
        spec_by_id = {item["id"]: item for item in rc.SCREENSHOTS}
        for layout in layouts:
            kind = layout["layout"]
            if kind == "single":
                self._insert_single_screenshot(spec_by_id[layout["id"]], float(layout["width_cm"]))
            elif kind == "pair_width":
                specs = [spec_by_id[sid] for sid in layout["ids"]]
                self._insert_screenshot_grid(specs, cols=2, mode="pair_width", size_cm=float(layout["width_cm"]))
            elif kind == "pair_height":
                specs = [spec_by_id[sid] for sid in layout["ids"]]
                self._insert_screenshot_grid(specs, cols=2, mode="pair_height", size_cm=float(layout["height_cm"]))
            elif kind == "grid":
                specs = [spec_by_id[sid] for sid in layout["ids"]]
                self._insert_screenshot_grid(
                    specs,
                    cols=int(layout.get("cols", 2)),
                    mode="grid",
                    size_cm=float(layout["height_cm"]),
                )
            else:
                raise ValueError(f"未知截图布局：{kind}")

    # ---- 横向设计图版 ----

    def add_figure_band(self, keys: Sequence[str]):
        if len(keys) != 2:
            raise ValueError("每组横向图版必须正好 2 张图")
        for key in keys:
            if key not in self.prepared_diagrams:
                raise RuntimeError(f"设计图未准备：{key}")

        sec = self.doc.add_section(WD_SECTION.NEW_PAGE)
        self._shrink_last_section_break()
        self._configure_section(
            sec,
            landscape=True,
            header_footer=True,
            page_num_fmt="decimal",
            page_start=None,
        )

        for idx, key in enumerate(keys):
            meta = self.theme["meta"][key]
            image = self.prepared_diagrams[key]
            display_w = min(
                FIGURE_IMAGE_WIDTH_CM,
                MAX_FIGURE_HEIGHT_CM * image.width / image.height,
            )
            p = self.doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(4)
            p.paragraph_format.line_spacing = 1.0
            p.paragraph_format.keep_with_next = True
            p.paragraph_format.keep_together = True
            if idx == 1:
                p.paragraph_format.page_break_before = True
            run = p.add_run()
            run.add_picture(io.BytesIO(image.bytes_data), width=Cm(display_w))

            cap = self.doc.add_paragraph(style="Figure Caption")
            cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
            cap.paragraph_format.keep_with_next = False
            cap.paragraph_format.space_before = Pt(2)
            cap.paragraph_format.space_after = Pt(0)
            num_run = cap.add_run(f"{meta['num']}　")
            apply_run_font(num_run, east_asia_font=SANS, ascii_font=LATIN, size=9.5, color=DEEP_SEA, bold=True)
            title_run = cap.add_run(meta["title"])
            apply_run_font(title_run, east_asia_font=SANS, ascii_font=LATIN, size=9.5, color=INK, bold=False)

        portrait = self.doc.add_section(WD_SECTION.NEW_PAGE)
        self._shrink_last_section_break()
        self._configure_section(
            portrait,
            landscape=False,
            header_footer=True,
            page_num_fmt="decimal",
            page_start=None,
        )
        self.inserted_diagram_keys.extend(keys)
        self.figure_bands.append(list(keys))

    # ---- 目录 ----

    def add_toc(self):
        note = self.doc.add_paragraph(style="Report Body")
        note.paragraph_format.space_before = Pt(0)
        note.paragraph_format.space_after = Pt(8)
        note.paragraph_format.line_spacing = 1.3
        self._add_inline_runs(
            note,
            "静态页码经两遍 LibreOffice PDF 扫描回填；目录保留为 Word TOC 域并启用打开时更新。",
            east_asia_font=SANS,
            ascii_font=LATIN,
            size=8.6,
            color=MUTED,
        )
        total = len(self.heading_plan)
        for idx, (level, text) in enumerate(self.heading_plan):
            page_num: Any = self.page_map.get(text, "00") if self.page_map else "00"
            p = self.doc.add_paragraph(style="TOC 1" if level == 1 else "TOC 2")
            left_indent = 0.0 if level == 1 else 0.55
            p.paragraph_format.left_indent = Cm(left_indent)
            p.paragraph_format.right_indent = Cm(0)
            p.paragraph_format.tab_stops.add_tab_stop(
                Cm(CONTENT_WIDTH_CM - left_indent),
                WD_TAB_ALIGNMENT.RIGHT,
                WD_TAB_LEADER.DOTS,
            )
            p.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
            p.paragraph_format.line_spacing = Pt(20 if level == 1 else 17.5)
            p.paragraph_format.space_before = Pt(2 if level == 1 else 0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.keep_together = True
            if idx == 0:
                _add_field_char(p, "begin")
                _add_instr_text(p, 'TOC \\o "1-2" \\h \\z \\u')
                _add_field_char(p, "separate")
            text_run = p.add_run(text)
            apply_run_font(
                text_run,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=10 if level == 1 else 9.3,
                color=DEEP_SEA if level == 1 else INK,
                bold=(level == 1),
            )
            p.add_run("\t")
            page_run = p.add_run(str(page_num))
            apply_run_font(
                page_run,
                east_asia_font=SANS,
                ascii_font=LATIN,
                size=10 if level == 1 else 9.3,
                color=DEEP_SEA if level == 1 else MUTED,
                bold=(level == 1),
            )
            if idx == total - 1:
                _add_field_char(p, "end")

    def assert_completed(self):
        if self.toc_cursor != len(self.heading_plan):
            raise RuntimeError(f"目录计划未完全输出：{self.toc_cursor}/{len(self.heading_plan)}")
        if self.prs_rendered_tables != set(range(41)):
            missing = sorted(set(range(41)) - self.prs_rendered_tables)
            extra = sorted(self.prs_rendered_tables - set(range(41)))
            raise RuntimeError(f"PRS 表未全部合入：缺少 {missing}，多余 {extra}")
        expected_diagrams = [key for group in EXPECTED_FIGURE_BANDS for key in group]
        if self.inserted_diagram_keys != expected_diagrams:
            raise RuntimeError("设计图嵌入顺序或数量与 7 组图版不一致")
        expected_screenshots = [item["id"] for item in rc.SCREENSHOTS]
        if sorted(self.inserted_screenshot_ids) != sorted(expected_screenshots):
            missing = set(expected_screenshots) - set(self.inserted_screenshot_ids)
            extra = set(self.inserted_screenshot_ids) - set(expected_screenshots)
            raise RuntimeError(f"截图嵌入不完整：缺少 {sorted(missing)}，多出 {sorted(extra)}")
        if self.figure_bands != EXPECTED_FIGURE_BANDS:
            raise RuntimeError(f"横向图版分组不一致：{self.figure_bands}")


# ---------------------------------------------------------------------------
# 封面与前置页
# ---------------------------------------------------------------------------


def _add_cover_paragraph(
    cell: _Cell,
    *,
    first: bool,
    text: str,
    east_asia_font: str,
    ascii_font: str,
    size: float,
    color: str,
    bold: bool = False,
    space_before: float = 0,
    space_after: float = 0,
    line_spacing: float = 1.1,
):
    p = cell.paragraphs[0] if first else cell.add_paragraph()
    p.paragraph_format.space_before = Pt(space_before)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = line_spacing
    p.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    run = p.add_run(text)
    apply_run_font(
        run,
        east_asia_font=east_asia_font,
        ascii_font=ascii_font,
        size=size,
        color=color,
        bold=bold,
    )
    return p


def build_cover(doc: Document):
    # 单张 3 行通栏表格：深海蓝标题带 + 暖金细锚线 + 纸白正文区
    cover = doc.add_table(rows=3, cols=1)
    set_table_fixed_layout(cover, [A4_WIDTH_CM], A4_WIDTH_CM)
    nil = {"val": "nil"}
    set_table_borders(
        cover,
        top=nil,
        bottom=nil,
        left=nil,
        right=nil,
        insideH=nil,
        insideV=nil,
    )
    set_table_cell_margins(cover, 0, 0, 0, 0)

    band_row, line_row, body_row = cover.rows
    band_cell = band_row.cells[0]
    line_cell = line_row.cells[0]
    body_cell = body_row.cells[0]

    set_row_properties(band_row, cant_split=True, height_cm=8.0, height_rule="exact")
    set_cell_shading(band_cell, DEEP_SEA)
    set_cell_margins(band_cell, 0, 0, 2.1, 2.1)

    _add_cover_paragraph(
        band_cell,
        first=True,
        text="ASKWAY 0.5.0 · 结项项目报告",
        east_asia_font=SANS,
        ascii_font=LATIN,
        size=10,
        color=GOLD,
        bold=True,
        space_before=38,
        space_after=10,
    )
    _add_cover_paragraph(
        band_cell,
        first=False,
        text="问途 AskWay",
        east_asia_font=SERIF,
        ascii_font=SERIF,
        size=27,
        color=ON_DARK,
        bold=False,
        space_after=4,
        line_spacing=1.05,
    )
    _add_cover_paragraph(
        band_cell,
        first=False,
        text="商讨式 AI 导游 · 从需求规格到四端实现与验证",
        east_asia_font=SANS,
        ascii_font=LATIN,
        size=12.5,
        color=ON_DARK_MUTED,
        space_after=0,
    )

    set_row_properties(line_row, cant_split=True, height_cm=0.18, height_rule="exact")
    set_cell_shading(line_cell, GOLD)
    set_cell_margins(line_cell, 0, 0, 0, 0)
    gp = line_cell.paragraphs[0]
    gp.paragraph_format.space_before = Pt(0)
    gp.paragraph_format.space_after = Pt(0)
    gp.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    gp.paragraph_format.line_spacing = Pt(1)
    gr = gp.add_run("")
    apply_run_font(gr, size=1, color=GOLD)

    set_row_properties(body_row, cant_split=True, height_cm=20.4, height_rule="exact")
    set_cell_shading(body_cell, PAPER)
    set_cell_margins(body_cell, 0, 0, 2.2, 2.2)

    _add_cover_paragraph(
        body_cell,
        first=True,
        text="SOFTWARE ENGINEERING PROJECT REPORT · 2026",
        east_asia_font=SANS,
        ascii_font=LATIN,
        size=9.2,
        color=GOLD_STROKE,
        bold=True,
        space_before=44,
        space_after=10,
    )
    _add_cover_paragraph(
        body_cell,
        first=False,
        text="问途 AskWay",
        east_asia_font=SERIF,
        ascii_font=SERIF,
        size=40,
        color=DEEP_SEA,
        bold=False,
        space_after=2,
        line_spacing=1.0,
    )
    _add_cover_paragraph(
        body_cell,
        first=False,
        text="商讨式 AI 导游 0.5.0 结项项目报告",
        east_asia_font=SERIF,
        ascii_font=SERIF,
        size=20,
        color=DEEP_SEA,
        space_after=10,
        line_spacing=1.15,
    )

    # 短暖金分隔
    rule_table = body_cell.add_table(rows=1, cols=1)
    set_table_fixed_layout(rule_table, [4.8], 4.8)
    set_table_borders(rule_table, top=nil, bottom=nil, left=nil, right=nil, insideH=nil, insideV=nil)
    set_table_cell_margins(rule_table, 0, 0, 0, 0)
    set_row_properties(rule_table.rows[0], cant_split=True, height_cm=0.12, height_rule="exact")
    rule_cell = rule_table.cell(0, 0)
    set_cell_shading(rule_cell, GOLD)
    set_cell_margins(rule_cell, 0, 0, 0, 0)
    rp = rule_cell.paragraphs[0]
    rp.paragraph_format.space_before = Pt(0)
    rp.paragraph_format.space_after = Pt(0)
    rp.paragraph_format.line_spacing_rule = WD_LINE_SPACING.EXACTLY
    rp.paragraph_format.line_spacing = Pt(1)
    rr = rp.add_run("")
    apply_run_font(rr, size=1, color=GOLD)

    _add_cover_paragraph(
        body_cell,
        first=False,
        text="从需求规格到四端实现、实测证据与未验收边界",
        east_asia_font=SANS,
        ascii_font=LATIN,
        size=12,
        color=MUTED,
        space_before=10,
        space_after=17,
    )

    for label, value in rc.COVER_FACTS:
        p = body_cell.add_paragraph()
        p.paragraph_format.space_before = Pt(5)
        p.paragraph_format.space_after = Pt(5)
        p.paragraph_format.line_spacing = 1.2
        p.paragraph_format.tab_stops.add_tab_stop(Cm(3.2), WD_TAB_ALIGNMENT.LEFT, WD_TAB_LEADER.SPACES)
        set_paragraph_borders(
            p,
            bottom={"val": "single", "sz": 4, "space": 3, "color": HAIRLINE},
        )
        label_run = p.add_run(label + "\t")
        apply_run_font(label_run, east_asia_font=SANS, ascii_font=LATIN, size=8.8, color=MUTED, bold=True)
        value_run = p.add_run(value)
        apply_run_font(value_run, east_asia_font=SANS, ascii_font=LATIN, size=9.8, color=INK)

    _add_cover_paragraph(
        body_cell,
        first=False,
        text="课程项目报告 · 内部交付 · 2026-12-14",
        east_asia_font=SANS,
        ascii_font=LATIN,
        size=8.5,
        color=MUTED,
        space_before=14,
        space_after=0,
    )


def build_front_matter(doc: Document, builder: ReportBuilder):
    builder.add_front_title("摘要")
    render_blocks(builder, rc.SUMMARY_BLOCKS)
    builder.add_front_title("事实口径声明", page_break_before=True)
    render_blocks(builder, rc.FACT_STATEMENT_BLOCKS)
    builder.add_front_title("目　录", page_break_before=True)
    builder.add_toc()


# ---------------------------------------------------------------------------
# 通用块渲染与第 2 章 PRS 合入
# ---------------------------------------------------------------------------


def render_blocks(builder: ReportBuilder, blocks: Sequence[Any]):
    for block in blocks:
        kind = block[0]
        if kind == "h2":
            builder.add_heading(2, block[1])
        elif kind == "h3":
            builder.add_heading(3, block[1])
        elif kind == "h4":
            builder.add_heading(4, block[1])
        elif kind == "p":
            builder.add_p(block[1])
        elif kind == "bullets":
            builder.add_bullets(block[1])
        elif kind == "numbers":
            builder.add_numbers(block[1])
        elif kind == "callout":
            data = block[1]
            builder.add_callout(data["kind"], data["label"], data["paragraphs"])
        elif kind == "table":
            data = block[1]
            builder.add_table(
                data["headers"],
                data["rows"],
                data["caption"],
                widths=data.get("widths"),
                font_size=data.get("font_size"),
                keep_together=bool(data.get("keep_together", False)),
            )
        elif kind == "screenshots":
            builder.add_screenshot_group(block[1])
        elif kind == "figure_band":
            builder.add_figure_band(block[1])
        elif kind == "ac01_16_table":
            add_ac01_16_table(builder)
        else:
            raise ValueError(f"未知内容块：{kind}")


def add_ac01_16_table(builder: ReportBuilder):
    evidence = {row[0]: row for row in rc.AC01_16_EVIDENCE}
    rows = []
    for i in range(1, 17):
        ac = f"AC{i:02d}"
        ev = evidence[ac]
        rows.append([ac, ev[1], builder.prs.ac_text[ac], f"{ev[2]}；{ev[3]}"])
    builder.add_table(
        ["AC", "FR/UC", "PRS 验收准则（原文）", "0.5.0 证据与状态"],
        rows,
        "AC01–AC16 原验收准则与 0.5.0 证据映射",
        widths=[1.2, 1.7, 6.6, 6.7],
        font_size=8.1,
    )


def render_prs_range(builder: ReportBuilder, prs: PRSModel, start: int, end: int):
    for block in prs.blocks[start:end]:
        if block.kind == "p":
            if block.level == 2:
                builder.add_heading(3, _prs_label(block.text))
            elif block.level == 3:
                builder.add_heading(4, block.text)
            else:
                text = block.text.strip()
                norm = _norm_ws(text)
                if norm.startswith("图A-1") and len(norm) <= 20:
                    builder.add_caption_note(f"{text}（PRS 原图；本报告重绘为图 2-1）")
                elif norm.startswith("图A-2") and len(norm) <= 20:
                    builder.add_caption_note(f"{text}（PRS 原图；本报告重绘为图 2-2）")
                else:
                    builder.add_p(text)
        elif block.kind == "table":
            builder.add_prs_table(block.table_index)


CHAPTER_2_H2_TITLES = [
    "2.1 PRS 文档说明与版本基线",
    "2.2 产品、用户与角色",
    "2.3 标准、范围与业务规则",
    "2.4 功能需求 FR01–FR16",
    "2.5 非功能需求、接口与数据保护",
    "2.6 0.5.0 相对 V1.2 的演进与 UC17–UC24 / AC17–AC24",
    "2.7 PRS V1.2 附录 A/B 完整合入",
]


def render_chapter_2(builder: ReportBuilder, prs: PRSModel):
    builder.add_heading(1, "第 2 章 需求分析")
    builder.add_p(rc.CHAPTER_2_INTRO)

    # 2.1 文档说明
    builder.add_heading(2, CHAPTER_2_H2_TITLES[0])
    builder.add_prs_table(0)
    builder.add_prs_table(1)
    first_h1 = next(i for i, b in enumerate(prs.blocks) if b.kind == "p" and b.level == 1)
    wanted_prefixes = (
        "本版明确珠海一日游",
        "本版在V1.1基础上",
        "文档状态与系统实现状态",
    )
    for block in prs.blocks[:first_h1]:
        if block.kind == "p" and block.text.startswith(wanted_prefixes):
            builder.add_p(block.text)
    sec0_idx = _find_heading_index(prs, "0. 文档介绍", 1)
    sec0_end = _section_end(prs, sec0_idx, 1)
    for h2_idx, h2_end, h2_block in _child_headings(prs, sec0_idx + 1, sec0_end, 2):
        builder.add_heading(3, h2_block.text)
        render_prs_range(builder, prs, h2_idx + 1, h2_end)

    # 2.2 产品、用户与角色
    builder.add_heading(2, CHAPTER_2_H2_TITLES[1])
    for prefix, label in (
        ("1. 产品介绍", "PRS 1　产品介绍"),
        ("2. 产品面向的用户群体", "PRS 2　产品面向的用户群体"),
        ("5. 产品中的角色", "PRS 5　产品中的角色"),
    ):
        idx = _find_heading_index(prs, prefix, 1)
        end = _section_end(prs, idx, 1)
        builder.add_heading(3, label)
        render_prs_range(builder, prs, idx + 1, end)

    # 2.3 标准、范围与业务规则
    builder.add_heading(2, CHAPTER_2_H2_TITLES[2])
    builder.add_p("总体用例与核心活动链路分别见图 2-1、图 2-2；两图按 0.5.0 四端范围重绘。")
    for prefix, label in (
        ("3. 产品应当遵循的标准或规范", "PRS 3　产品应当遵循的标准或规范"),
        ("4. 产品范围", "PRS 4　产品范围"),
    ):
        idx = _find_heading_index(prs, prefix, 1)
        end = _section_end(prs, idx, 1)
        builder.add_heading(3, label)
        render_prs_range(builder, prs, idx + 1, end)
    builder.add_figure_band(["fig2_1_use_case", "fig2_2_activity"])

    # 2.4 功能需求 FR01–FR16
    builder.add_heading(2, CHAPTER_2_H2_TITLES[3])
    sec6_idx = _find_heading_index(prs, "6. 产品的功能性需求", 1)
    sec6_end = _section_end(prs, sec6_idx, 1)
    h2_sections = _child_headings(prs, sec6_idx + 1, sec6_end, 2)
    for h2_idx, h2_end, h2_block in h2_sections:
        if _norm_ws(h2_block.text).startswith("6.0"):
            builder.add_heading(3, _prs_label(h2_block.text))
            render_prs_range(builder, prs, h2_idx + 1, h2_end)
            break

    fr_by_table = {entry["table_index"]: entry for entry in prs.fr_entries}
    fr_position: dict[int, tuple[str, str]] = {}
    for h2_idx, h2_end, h2_block in h2_sections:
        for h3_idx, h3_end, h3_block in _child_headings(prs, h2_idx + 1, h2_end, 3):
            for block in prs.blocks[h3_idx + 1 : h3_end]:
                if block.kind == "table" and block.table_index is not None:
                    fr_position[block.table_index] = (h2_block.text, h3_block.text)

    sorted_frs = sorted(prs.fr_entries, key=lambda item: item["fr"])
    index_rows = [
        [
            fr["fr"],
            fr["uc"],
            fr["ac"],
            fr["name"],
            fr_position.get(fr["table_index"], ("", ""))[1],
        ]
        for fr in sorted_frs
    ]
    builder.add_table(
        ["FR", "UC", "AC", "名称", "PRS 小节"],
        index_rows,
        "FR01–FR16 索引与验收追踪",
        widths=[1.2, 1.2, 1.2, 4.2, 8.4],
        font_size=8.3,
    )

    for h2_idx, h2_end, h2_block in h2_sections:
        if _norm_ws(h2_block.text).startswith("6.0"):
            continue
        builder.add_heading(3, _prs_label(h2_block.text))
        for h3_idx, h3_end, h3_block in _child_headings(prs, h2_idx + 1, h2_end, 3):
            tables = [
                b.table_index
                for b in prs.blocks[h3_idx + 1 : h3_end]
                if b.kind == "table" and b.table_index is not None
            ]
            if len(tables) != 1:
                raise RuntimeError(f"PRS {h3_block.text} 应包含且仅包含 1 张 FR 表")
            fr = fr_by_table.get(tables[0])
            if fr is None:
                raise RuntimeError(f"PRS {h3_block.text} 未匹配 FR 编号")
            builder.add_heading(4, f"{h3_block.text}（{fr['fr']} / {fr['uc']}）")
            builder.add_prs_table(
                tables[0],
                caption=f"{fr['fr']} {fr['name']}（9 个原字段）",
                widths=[3.0, 13.2],
                font_size=8.4,
            )
    if not set(range(9, 25)).issubset(builder.prs_rendered_tables):
        raise RuntimeError("FR01–FR16 对应 16 张表未全部渲染")
    builder.add_callout(
        "deep",
        "功能资产完整性",
        [
            "16 条 FR 与每条 9 个原字段（共 144 个字段值）均按 PRS V1.2 原文合入；未删减字段、未改写操作序列与验收准则。FR 编号按原 PRS 类别顺序展示，索引表按 FR01–FR16 排列。",
        ],
    )

    # 2.5 非功能、接口与数据保护
    builder.add_heading(2, CHAPTER_2_H2_TITLES[4])
    sec7_idx = _find_heading_index(prs, "7. 产品的非功能性需求", 1)
    sec7_end = _section_end(prs, sec7_idx, 1)
    for h2_idx, h2_end, h2_block in _child_headings(prs, sec7_idx + 1, sec7_end, 2):
        builder.add_heading(3, _prs_label(h2_block.text))
        render_prs_range(builder, prs, h2_idx + 1, h2_end)

    # 2.6 0.5.0 演进
    render_blocks(builder, rc.CHAPTER_2_EVOLUTION_BLOCKS)

    # 2.7 PRS 附录 A/B
    builder.add_heading(2, CHAPTER_2_H2_TITLES[6])
    builder.add_callout(
        "deep",
        "附录合入",
        [
            "PRS V1.2 附录 A 的 7 张表与附录 B 的 4 张表均按原文合入，覆盖用例关系、业务流程、状态转移、数据字典、追踪表、未决事项、评审摘要、需求承诺、检查项与成员签认。PRS 原图 A-1/A-2 的模型已由本报告图 2-1/图 2-2 重绘，图注保留原编号说明。",
        ],
    )

    app_a_idx = _find_heading_index(prs, "附录A 需求建模与分析报告", 1)
    app_a_end = _section_end(prs, app_a_idx, 1)
    builder.add_heading(3, "PRS 附录 A　需求建模与分析报告")
    first_h2 = next(
        (
            idx
            for idx in range(app_a_idx + 1, app_a_end)
            if prs.blocks[idx].kind == "p" and prs.blocks[idx].level == 2
        ),
        app_a_end,
    )
    render_prs_range(builder, prs, app_a_idx + 1, first_h2)
    for h2_idx, h2_end, h2_block in _child_headings(prs, first_h2, app_a_end, 2):
        builder.add_heading(4, h2_block.text)
        render_prs_range(builder, prs, h2_idx + 1, h2_end)

    app_b_idx = _find_heading_index(prs, "附录B 需求确认", 1)
    app_b_end = _section_end(prs, app_b_idx, 1)
    builder.add_heading(3, "PRS 附录 B　需求确认")
    first_h2 = next(
        (
            idx
            for idx in range(app_b_idx + 1, app_b_end)
            if prs.blocks[idx].kind == "p" and prs.blocks[idx].level == 2
        ),
        app_b_end,
    )
    render_prs_range(builder, prs, app_b_idx + 1, first_h2)
    for h2_idx, h2_end, h2_block in _child_headings(prs, first_h2, app_b_end, 2):
        builder.add_heading(4, h2_block.text)
        render_prs_range(builder, prs, h2_idx + 1, h2_end)

    builder.add_heading(3, "PRS 资产完整性校验")
    stats = prs.stats
    asset_rows = [
        ["业务规则 BR01–BR10", f"{stats['br']} / 10", "通过"],
        ["功能需求 FR01–FR16", f"{stats['fr']} / 16", "通过"],
        ["FR 原字段（每条 9 个）", f"{stats['fr_fields']} / 144", "通过"],
        ["用户界面需求 UI01–UI05", f"{stats['ui']} / 5", "通过"],
        ["环境需求 ENV01–ENV05", f"{stats['env']} / 5", "通过"],
        ["非功能需求 NFR01–NFR12", f"{stats['nfr']} / 12", "通过"],
        ["接口需求 IF01–IF07", f"{stats['if']} / 7", "通过"],
        ["数据保护需求 DATA01–DATA06", f"{stats['data']} / 6", "通过"],
        ["附录 A.1–A.5 / 附录 B.1–B.4", "5 / 5、4 / 4", "通过"],
        ["PRS 原表合入", f"{len(builder.prs_rendered_tables)} / 41", "通过"],
    ]
    builder.add_table(
        ["资产", "合入数量", "校验"],
        asset_rows,
        "PRS V1.2 核心资产完整性校验",
        widths=[9.0, 4.2, 3.0],
        font_size=8.5,
    )

    if builder.prs_rendered_tables != set(range(41)):
        raise RuntimeError(f"PRS 原表合入不完整：{sorted(builder.prs_rendered_tables)}")


def render_chapter(builder: ReportBuilder, chapter: dict[str, Any]):
    builder.add_heading(1, chapter["h1"])
    if chapter.get("intro"):
        builder.add_p(chapter["intro"])
    render_blocks(builder, chapter["blocks"])


def render_references(builder: ReportBuilder):
    builder.add_heading(1, rc.REFERENCES["h1"])
    render_blocks(builder, rc.REFERENCES["blocks"])


def render_appendix(builder: ReportBuilder, appendix: dict[str, Any]):
    builder.add_heading(1, appendix["h1"])
    render_blocks(builder, appendix["blocks"])


def collect_heading_plan() -> list[tuple[int, str]]:
    plan: list[tuple[int, str]] = []

    def add_chapter(ch: dict[str, Any]):
        plan.append((1, ch["h1"]))
        for block in ch.get("blocks", []):
            if block[0] == "h2":
                plan.append((2, block[1]))

    add_chapter(rc.CHAPTER_1)
    plan.append((1, "第 2 章 需求分析"))
    for title in CHAPTER_2_H2_TITLES:
        plan.append((2, title))
    add_chapter(rc.CHAPTER_3)
    add_chapter(rc.CHAPTER_4)
    add_chapter(rc.CHAPTER_5)
    add_chapter(rc.REFERENCES)
    add_chapter(rc.APPENDIX_A)
    add_chapter(rc.APPENDIX_B)
    add_chapter(rc.APPENDIX_C)
    return plan


# ---------------------------------------------------------------------------
# 文档渲染入口
# ---------------------------------------------------------------------------


def render_document(
    prs: PRSModel,
    theme: dict[str, Any],
    heading_plan: list[tuple[int, str]],
    page_map: dict[str, int],
    *,
    update_fields: bool,
    allow_missing_diagrams: bool,
    prepared_diagrams: dict[str, PreparedImage],
    prepared_screenshots: dict[str, PreparedImage],
) -> tuple[Document, ReportBuilder]:
    doc = Document()
    setup_styles(doc)

    props = doc.core_properties
    props.title = rc.REPORT_META["title"]
    props.subject = "问途 AskWay 0.5.0 课程结项报告"
    props.author = rc.REPORT_META["team"]
    props.last_modified_by = rc.REPORT_META["team"]
    props.keywords = "AskWay, 问途, 0.5.0, 需求分析, 概要设计, 详细设计, 验收"
    props.comments = "按 2026-12-14 代码、PRS V1.2 与三套测试口径生成；未验边界见 4.5。"
    props.created = datetime(2026, 12, 14, 10, 0, 0)
    props.modified = datetime(2026, 12, 14, 10, 0, 0)

    builder = ReportBuilder(
        doc,
        prs,
        theme,
        heading_plan,
        page_map,
        allow_missing_diagrams=allow_missing_diagrams,
        prepared_diagrams=prepared_diagrams,
        prepared_screenshots=prepared_screenshots,
    )

    cover_section = doc.sections[0]
    builder._configure_section(
        cover_section,
        landscape=False,
        header_footer=False,
        page_num_fmt=None,
        page_start=None,
        cover=True,
    )
    build_cover(doc)

    front_section = doc.add_section(WD_SECTION.NEW_PAGE)
    builder._shrink_last_section_break()
    builder._configure_section(
        front_section,
        landscape=False,
        header_footer=True,
        page_num_fmt="upperRoman",
        page_start=1,
    )
    build_front_matter(doc, builder)

    body_section = doc.add_section(WD_SECTION.NEW_PAGE)
    builder._shrink_last_section_break()
    builder._configure_section(
        body_section,
        landscape=False,
        header_footer=True,
        page_num_fmt="decimal",
        page_start=1,
    )
    builder.first_body_h1 = True

    render_chapter(builder, rc.CHAPTER_1)
    render_chapter_2(builder, prs)
    render_chapter(builder, rc.CHAPTER_3)
    render_chapter(builder, rc.CHAPTER_4)
    render_chapter(builder, rc.CHAPTER_5)
    render_references(builder)
    render_appendix(builder, rc.APPENDIX_A)
    render_appendix(builder, rc.APPENDIX_B)
    render_appendix(builder, rc.APPENDIX_C)
    builder.assert_completed()
    if update_fields:
        set_update_fields(doc)
    return doc, builder


# ---------------------------------------------------------------------------
# LibreOffice 两遍 PDF 扫描与目录校验
# ---------------------------------------------------------------------------


def convert_to_pdf(docx_path: Path, work_dir: Path) -> Path:
    profile_dir = work_dir / f"lo_profile_{docx_path.stem}"
    cmd = [
        "soffice",
        "--headless",
        "--norestore",
        "--nolockcheck",
        f"-env:UserInstallation={profile_dir.as_uri()}",
        "--convert-to",
        "pdf",
        "--outdir",
        str(work_dir),
        str(docx_path),
    ]
    result = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    pdf_path = work_dir / f"{docx_path.stem}.pdf"
    if result.returncode != 0 or not pdf_path.exists():
        raise RuntimeError(
            "LibreOffice 转换 PDF 失败："
            f"exit={result.returncode}\nstdout={result.stdout[-1200:]}\nstderr={result.stderr[-1200:]}"
        )
    return pdf_path


def extract_pdf_pages(pdf_path: Path) -> list[str]:
    result = subprocess.run(
        ["pdftotext", "-layout", "-enc", "UTF-8", str(pdf_path), "-"],
        capture_output=True,
        text=True,
        timeout=180,
    )
    if result.returncode != 0:
        raise RuntimeError(f"pdftotext 失败：{result.stderr[-1000:]}")
    pages = result.stdout.split("\f")
    while pages and not pages[-1].strip():
        pages.pop()
    if not pages:
        raise RuntimeError("PDF 文本提取为空")
    return pages


def pdf_page_sizes(pdf_path: Path, page_count: int) -> dict[int, tuple[float, float]]:
    result = subprocess.run(
        ["pdfinfo", "-f", "1", "-l", str(page_count), str(pdf_path)],
        capture_output=True,
        text=True,
        timeout=120,
    )
    if result.returncode != 0:
        raise RuntimeError(f"pdfinfo 失败：{result.stderr[-1000:]}")
    sizes: dict[int, tuple[float, float]] = {}
    for line in result.stdout.splitlines():
        match = re.match(r"\s*Page\s+(\d+)\s+size:\s+([\d.]+)\s+x\s+([\d.]+)", line)
        if match:
            sizes[int(match.group(1))] = (float(match.group(2)), float(match.group(3)))
    return sizes


FOOTER_PATTERN = re.compile(r"[—–]\s*([0-9]+|[IVXLCDM]+)\s*[—–]")


def parse_footer_label(page_text: str) -> str | None:
    lines = [line.strip() for line in page_text.splitlines() if line.strip()]
    for line in reversed(lines[-3:]):
        match = FOOTER_PATTERN.search(line)
        if match:
            return match.group(1)
    if lines:
        last = lines[-1]
        if re.fullmatch(r"[0-9]+|[IVXLCDM]+", last):
            return last
    return None


def _roman_to_int(value: str) -> int:
    numerals = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
    total = 0
    prev = 0
    for ch in reversed(value):
        current = numerals[ch]
        if current < prev:
            total -= current
        else:
            total += current
            prev = current
    return total


def _page_has_heading(page_text: str, target_norm: str) -> bool:
    lines = [_norm_ws(line) for line in page_text.splitlines() if line.strip()]
    for line in lines:
        if line.startswith(target_norm):
            return True
    for idx in range(len(lines) - 1):
        if (lines[idx] + lines[idx + 1]).startswith(target_norm):
            return True
    return target_norm in _norm_ws(page_text)


@dataclass
class BodyScan:
    page_map: dict[str, int]
    labels: list[str | None]
    body_page_indices: list[int]
    front_page_count: int
    cover_page_count: int
    roman_page_count: int
    monotonic: bool


def scan_body_headings(pages: Sequence[str], heading_plan: Sequence[tuple[int, str]]) -> BodyScan:
    labels = [parse_footer_label(page) for page in pages]
    arabic_pages: list[tuple[int, int]] = []
    roman_pages: list[tuple[int, str]] = []
    for idx, label in enumerate(labels):
        if not label:
            continue
        if label.isdigit():
            arabic_pages.append((idx, int(label)))
        else:
            roman_pages.append((idx, label))

    if not arabic_pages:
        raise RuntimeError("PDF 中未找到正文阿拉伯页码，请检查页脚 PAGE 域")
    nums = [num for _, num in arabic_pages]
    if nums != list(range(1, len(nums) + 1)):
        raise RuntimeError(f"正文阿拉伯页码不连续或发生重启：前 20 项 {nums[:20]}")
    if roman_pages:
        roman_vals = [_roman_to_int(label) for _, label in roman_pages]
        if roman_vals != list(range(1, len(roman_vals) + 1)):
            raise RuntimeError(f"前置页罗马页码不连续：{roman_vals[:20]}")
    body_indices = [idx for idx, _ in arabic_pages]
    label_by_index = {idx: num for idx, num in arabic_pages}
    body_start = body_indices[0]
    cover_page_count = body_start - len(roman_pages)
    if cover_page_count != 1:
        raise RuntimeError(
            f"封面页数为 {cover_page_count}，期望 1 页；请检查封面定高表格和页眉/页脚设置"
        )
    if labels[0] is not None:
        raise RuntimeError("封面不应显示页眉/页脚页码")

    page_map: dict[str, int] = {}
    search_cursor = body_start
    seq: list[int] = []
    for level, text in heading_plan:
        target = _norm_ws(text)
        found_idx = None
        for idx in body_indices:
            if idx < search_cursor:
                continue
            if _page_has_heading(pages[idx], target):
                found_idx = idx
                break
        if found_idx is None:
            raise RuntimeError(f"正文 PDF 中未找到标题：{text!r}（从 PDF 第 {search_cursor + 1} 页起）")
        page_num = label_by_index[found_idx]
        page_map[text] = page_num
        seq.append(page_num)
        search_cursor = found_idx

    monotonic = all(seq[i] <= seq[i + 1] for i in range(len(seq) - 1))
    h1_pages = [page_map[text] for level, text in heading_plan if level == 1]
    if not monotonic or any(h1_pages[i] >= h1_pages[i + 1] for i in range(len(h1_pages) - 1)):
        raise RuntimeError("正文标题页码不满足单调递增关系")

    return BodyScan(
        page_map=page_map,
        labels=labels,
        body_page_indices=body_indices,
        front_page_count=body_start,
        cover_page_count=cover_page_count,
        roman_page_count=len(roman_pages),
        monotonic=monotonic,
    )


def scan_toc_numbers(
    pages: Sequence[str],
    labels: Sequence[str | None],
    heading_plan: Sequence[tuple[int, str]],
) -> tuple[dict[str, int], dict[str, str]]:
    roman_indices = [idx for idx, label in enumerate(labels) if label and not label.isdigit()]
    if not roman_indices:
        raise RuntimeError("未找到罗马页码前置页，无法扫描目录")

    first_heading_norm = _norm_ws(heading_plan[0][1])
    toc_start = None
    for idx in roman_indices:
        norm = _norm_ws(pages[idx])
        if "目录" in norm and first_heading_norm in norm:
            toc_start = idx
            break
    if toc_start is None:
        raise RuntimeError("未找到目录页（需同时包含“目录”与首条标题）")

    toc_pages = [idx for idx in roman_indices if idx >= toc_start]
    raw_lines: list[str] = []
    for idx in toc_pages:
        raw_lines.extend(line.strip() for line in pages[idx].splitlines() if line.strip())

    toc_numbers: dict[str, int] = {}
    toc_lines: dict[str, str] = {}
    for _, text in heading_plan:
        target = _norm_ws(text)
        matched_value = None
        matched_line = None
        for line in raw_lines:
            norm = _norm_ws(line)
            if not norm.startswith(target):
                continue
            rest = norm[len(target) :]
            match = re.search(r"(\d+)$", rest)
            if not match:
                continue
            prefix = rest[: match.start()]
            if re.fullmatch(r"[.…·]*", prefix):
                matched_value = int(match.group(1))
                matched_line = line
                if not prefix or not any(ch in ".…·" for ch in prefix):
                    raise RuntimeError(f"目录条目缺少点导引：{line}")
                break
        if matched_value is None:
            raise RuntimeError(
                f"目录中未解析到条目：{text!r}\n目录文本样例：{raw_lines[8:20]}"
            )
        toc_numbers[text] = matched_value
        toc_lines[text] = matched_line or ""
    return toc_numbers, toc_lines


def validate_second_pass(
    pdf_path: Path,
    pages: Sequence[str],
    expected_page_map: dict[str, int],
    heading_plan: Sequence[tuple[int, str]],
    theme: dict[str, Any],
    builder: ReportBuilder,
) -> dict[str, Any]:
    scan = scan_body_headings(pages, heading_plan)
    if scan.page_map != expected_page_map:
        diffs = {
            key: (expected_page_map.get(key), scan.page_map.get(key))
            for key in set(expected_page_map) | set(scan.page_map)
            if expected_page_map.get(key) != scan.page_map.get(key)
        }
        raise RuntimeError(f"两遍分页发生变化，目录页码不稳定：{diffs}")

    toc_numbers, toc_lines = scan_toc_numbers(pages, scan.labels, heading_plan)
    mismatches = {
        text: (toc_numbers.get(text), scan.page_map.get(text))
        for _, text in heading_plan
        if toc_numbers.get(text) != scan.page_map.get(text)
    }
    if mismatches:
        raise RuntimeError(f"目录页码与正文实际页码不一致：{mismatches}")
    toc_seq = [toc_numbers[text] for _, text in heading_plan]
    if any(toc_seq[i] > toc_seq[i + 1] for i in range(len(toc_seq) - 1)):
        raise RuntimeError("目录页码不是单调递增")

    page_sizes = pdf_page_sizes(pdf_path, len(pages))
    if len(page_sizes) != len(pages):
        raise RuntimeError(f"pdfinfo 未返回全部页面尺寸：{len(page_sizes)}/{len(pages)}")
    landscape_pages = {idx - 1 for idx, (w, h) in page_sizes.items() if w > h}
    for idx, (w, h) in page_sizes.items():
        if abs(w - h) < 1:
            raise RuntimeError(f"PDF 第 {idx + 1} 页尺寸接近方形：{w}×{h}")

    meta = theme["meta"]
    caption_pages: dict[str, int] = {}
    for group in EXPECTED_FIGURE_BANDS:
        for key in group:
            caption_target = _norm_ws(f"{meta[key]['num']} {meta[key]['title']}")
            hits = [
                idx
                for idx, text in enumerate(pages)
                if caption_target in _norm_ws(text)
            ]
            if len(hits) != 1:
                raise RuntimeError(f"设计图 {key} 的图注在 PDF 中出现 {len(hits)} 次，期望 1 次")
            caption_pages[key] = hits[0]
    if len(set(caption_pages.values())) != 14:
        raise RuntimeError("14 张设计图图注未落在 14 个独立页面")
    for group in EXPECTED_FIGURE_BANDS:
        p1 = caption_pages[group[0]]
        p2 = caption_pages[group[1]]
        if p2 != p1 + 1:
            raise RuntimeError(f"图版组 {group} 未形成连续两页：PDF 页 {p1 + 1} / {p2 + 1}")
        if p1 not in landscape_pages or p2 not in landscape_pages:
            raise RuntimeError(f"图版组 {group} 未落在 A4 横向页面")
    if landscape_pages != set(caption_pages.values()):
        raise RuntimeError(
            f"横向页面与 14 张设计图图注页不一致：横向页 {sorted(i + 1 for i in landscape_pages)}，"
            f"图注页 {sorted(i + 1 for i in caption_pages.values())}"
        )
    if len(landscape_pages) != 14:
        raise RuntimeError(f"横向图版页数量为 {len(landscape_pages)}，期望 14")

    return {
        "total_pages": len(pages),
        "front_pages": scan.front_page_count,
        "cover_pages": scan.cover_page_count,
        "roman_pages": scan.roman_page_count,
        "body_pages": len(scan.body_page_indices),
        "landscape_pages": sorted(i + 1 for i in landscape_pages),
        "toc_entries": len(heading_plan),
        "toc_consistent": True,
        "toc_file_lines": toc_lines,
        "caption_pages": caption_pages,
        "page_sizes": page_sizes,
    }


# ---------------------------------------------------------------------------
# 构建入口
# ---------------------------------------------------------------------------


def build_report(allow_missing_diagrams: bool) -> dict[str, Any]:
    warnings: list[str] = []
    prs = parse_prs(PRS_PATH)
    theme = load_theme()
    prepared_diagrams = prepare_diagrams(theme, allow_missing_diagrams, warnings)
    prepared_screenshots = prepare_screenshots()
    heading_plan = collect_heading_plan()

    with tempfile.TemporaryDirectory(prefix="askway_report_build_") as tmp:
        tmpdir = Path(tmp)

        doc1, _ = render_document(
            prs,
            theme,
            heading_plan,
            {},
            update_fields=False,
            allow_missing_diagrams=allow_missing_diagrams,
            prepared_diagrams=prepared_diagrams,
            prepared_screenshots=prepared_screenshots,
        )
        pass1_docx = tmpdir / "pass1.docx"
        doc1.save(pass1_docx)
        pdf1 = convert_to_pdf(pass1_docx, tmpdir)
        pages1 = extract_pdf_pages(pdf1)
        scan1 = scan_body_headings(pages1, heading_plan)

        doc2, builder2 = render_document(
            prs,
            theme,
            heading_plan,
            scan1.page_map,
            update_fields=True,
            allow_missing_diagrams=allow_missing_diagrams,
            prepared_diagrams=prepared_diagrams,
            prepared_screenshots=prepared_screenshots,
        )
        pass2_docx = tmpdir / "pass2.docx"
        doc2.save(pass2_docx)
        pdf2 = convert_to_pdf(pass2_docx, tmpdir)
        pages2 = extract_pdf_pages(pdf2)
        pdf_stats = validate_second_pass(pdf2, pages2, scan1.page_map, heading_plan, theme, builder2)

        final_doc = Document(pass2_docx)
        if len(final_doc.inline_shapes) != 28:
            raise RuntimeError(f"最终 DOCX 图片数为 {len(final_doc.inline_shapes)}，期望 28（14 图 + 14 截图）")
        landscape_sections = [
            sec for sec in final_doc.sections if sec.orientation == WD_ORIENT.LANDSCAPE
        ]
        if len(landscape_sections) != 7:
            raise RuntimeError(f"横向分节数量为 {len(landscape_sections)}，期望 7")
        update_fields_nodes = final_doc.settings.element.findall(qn("w:updateFields"))
        if not update_fields_nodes or update_fields_nodes[-1].get(qn("w:val")) != "true":
            raise RuntimeError("最终 DOCX 缺少 w:updateFields 标记")

        # 全部校验通过后才写入最终交付文件
        DEFAULT_OUTPUT.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(pass2_docx, DEFAULT_OUTPUT)

    placeholder_count = sum(1 for image in prepared_diagrams.values() if image.placeholder)
    cropped_specs = [item["number"] for item in rc.SCREENSHOTS if item.get("crop_height")]
    stats = {
        "output": DEFAULT_OUTPUT,
        "output_bytes": DEFAULT_OUTPUT.stat().st_size,
        "warnings": warnings,
        "placeholder_count": placeholder_count,
        "cropped_specs": cropped_specs,
        "prs": prs.stats,
        "heading_plan": heading_plan,
        **pdf_stats,
    }
    return stats


def print_summary(stats: dict[str, Any]):
    output: Path = stats["output"]
    print("=" * 64)
    print("AskWay 0.5.0 项目报告构建完成")
    print("=" * 64)
    print(f"输出文件: {output} ({stats['output_bytes']:,} bytes)")
    print(
        f"PDF 校验: 总页数 {stats['total_pages']}；封面 {stats['cover_pages']}；"
        f"前置罗马页 {stats['roman_pages']}；"
        f"正文页 {stats['body_pages']}；横向图版页 {len(stats['landscape_pages'])}"
    )
    print(
        f"目录一致性: {stats['toc_entries']}/{stats['toc_entries']} 条与正文实际页码一致"
        f"（100%），目录页码单调递增"
    )
    print(
        f"设计图版: 14/14 嵌入；7 组连续横向分节通过（每组 2 页、一页一图、图注同页）"
        + (f"；结构示意框 {stats['placeholder_count']} 张" if stats["placeholder_count"] else "；全部为正式 PNG")
    )
    print(
        "实测截图: 14/14 嵌入，保持纵横比无拉伸；内存裁切 "
        + "、".join(stats["cropped_specs"])
    )
    prs = stats["prs"]
    print(
        "PRS V1.2: "
        f"原表 {prs['tables']}/41；BR {prs['br']}/10；FR {prs['fr']}/16；"
        f"FR 原字段 {prs['fr_fields']}/144；UI {prs['ui']}/5；ENV {prs['env']}/5；"
        f"NFR {prs['nfr']}/12；IF {prs['if']}/7；DATA {prs['data']}/6；"
        f"附录 A 5/5、B 4/4"
    )
    print("临时 PDF 与 LibreOffice 配置目录已在系统临时目录清理，未写入仓库。")
    if stats["warnings"]:
        print("提示:")
        for warning in stats["warnings"]:
            print(f"  - {warning}")
    else:
        print("严格校验模式: 14 张设计图与 14 张截图全部齐全且尺寸有效。")


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="构建问途 AskWay 0.5.0 项目报告 DOCX")
    parser.add_argument(
        "--allow-missing-diagrams",
        action="store_true",
        help="缺设计图时生成精确 16:10/16:9 结构示意框，用于结构/目录自测；正式构建不要使用",
    )
    args = parser.parse_args(argv)
    try:
        stats = build_report(allow_missing_diagrams=args.allow_missing_diagrams)
    except Exception as exc:  # noqa: BLE001
        print(f"构建失败：{exc}", file=sys.stderr)
        return 1
    print_summary(stats)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
