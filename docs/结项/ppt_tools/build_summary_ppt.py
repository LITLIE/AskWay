#!/usr/bin/env python3
"""生成 AskWay 0.5.0 结项项目总结 PPT（16 页）。

视觉基线遵循 AskWay 官网 3.2.1 与结项设计图 theme.py：
- 16:9 空白版式，纸白内容页与深海蓝章节页；
- 标题用 Noto Serif CJK SC，正文用 Noto Sans CJK SC，技术指标用 JetBrains Mono / Inter；
- 所有文本 run 同时写入 a:latin、a:ea、a:cs，避免中文回退；
- 仅本脚本生成 docs/结项/问途AskWay_项目总结.pptx，不修改其他文件。

运行：
    uv run --with python-pptx --with pillow python docs/结项/ppt_tools/build_summary_ppt.py

设计图尚未齐备时可临时加 --allow-missing-diagrams；所有真实截图始终严格校验。
"""

from __future__ import annotations

import argparse
import re
import sys
import zipfile
from io import BytesIO
from pathlib import Path
from typing import Sequence
from xml.etree import ElementTree as ET

from lxml import etree
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, MSO_AUTO_SIZE, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.oxml.xmlchemy import OxmlElement
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parents[3]
DOCS_DIR = ROOT / "docs" / "结项"
DIAG_DIR = DOCS_DIR / "diagrams"
RH_DIR = ROOT / "dev" / "docs" / "release-hardening-2026-12-10"
PE_DIR = ROOT / "dev" / "docs" / "product-experience-2026-11-29"
OUT_PATH = DOCS_DIR / "问途AskWay_项目总结.pptx"

SLIDE_W = 13.333
SLIDE_H = 7.5
MARGIN_L = 0.66
MARGIN_R = 0.66
CONTENT_R = SLIDE_W - MARGIN_R
CONTENT_W = CONTENT_R - MARGIN_L

# 与 docs/结项/diagrams/theme.py 对齐
DEEP_SEA = "082D3D"
PRIMARY = "0B6E99"
GOLD = "E8A33D"
GOLD_STRONG = "F6CB78"
PAPER = "FAF9F6"
SURFACE = "FFFFFF"
SOFT_BAND = "F2F1EC"
HAIRLINE = "D7DEE0"
INK = "173441"
MUTED = "52646D"
BLUE_TINT = "EAF4F8"
TEAL_TINT = "DFEDF0"
GOLD_TINT = "FBF1DF"
RUST = "B85038"
RUST_INK = "8A3527"
RUST_TINT = "FBF0EC"
DARK_SURFACE = "0D394B"
DARK_LINE = "2A586A"
ON_DARK = "F7F5EF"
ON_DARK_MUTED = "B9CCD2"

FONT_SERIF = "Noto Serif CJK SC"
FONT_SANS = "Noto Sans CJK SC"
FONT_MONO = "JetBrains Mono"
FONT_NUM = "Inter"

DESIGN_SPECS: dict[str, tuple[int, int, str]] = {
    "fig3_2_architecture.png": (1600, 1000, "16:10"),
    "fig3_1_modules.png": (1600, 1000, "16:10"),
    "fig3_3_er_core.png": (1600, 1000, "16:10"),
    "fig2_2_activity.png": (1600, 900, "16:9"),
    "fig4_4_seq_planning.png": (1600, 1000, "16:10"),
    "fig4_6_seq_execution.png": (1600, 1000, "16:10"),
}

SCREENSHOT_FILES: dict[str, Path] = {
    "desktop_plan": RH_DIR
    / "followup-browser-2026-12-12/product/desktop-plan.png",
    "mobile_dark_large": RH_DIR
    / "followup-browser-2026-12-12/product/mobile-dark-large.png",
    "preview_reordered": PE_DIR
    / "device/screenshots/002-preview-reordered.png",
    "per_version_counts": PE_DIR
    / "device/stage-b/screenshots/004-per-version-counts.png",
    "asset_audio_playing": PE_DIR
    / "device/screenshots/002-asset-audio-playing.png",
    "desktop_discover": RH_DIR
    / "followup-browser-2026-12-12/product/desktop-discover.png",
    "admin_editorial": RH_DIR
    / "followup-browser-2026-12-12/product/admin-editorial.png",
    "explicit_apply": PE_DIR
    / "device/stage-b/screenshots/003-explicit-apply.png",
    "upgraded_preferences": RH_DIR / "windows-current/upgraded-preferences.png",
}

_PICTURE_RATIOS: list[tuple[str, float, float]] = []


def rgb(hex_color: str) -> RGBColor:
    return RGBColor.from_string(hex_color.lstrip("#").upper())


def e2i(emu: int) -> float:
    return emu / 914400.0


def validate_png(path: Path, label: str) -> tuple[int, int]:
    if not path.exists():
        raise FileNotFoundError(f"缺少{label}：{path}")
    try:
        with Image.open(path) as img:
            img.verify()
        with Image.open(path) as img:
            if img.format != "PNG":
                raise ValueError(f"{label}不是 PNG（实际：{img.format}）：{path}")
            width, height = img.size
    except Exception as exc:
        raise ValueError(f"{label}不是合法 PNG：{path}（{exc}）") from exc
    if width <= 0 or height <= 0:
        raise ValueError(f"{label}尺寸非法：{path}")
    return width, height


def crop_png_stream(path: Path, box: tuple[int, int, int, int]) -> tuple[BytesIO, tuple[int, int]]:
    with Image.open(path) as img:
        img.load()
        cropped = img.crop(box)
        if cropped.width <= 0 or cropped.height <= 0:
            raise ValueError(f"裁切区域为空：{path} {box}")
        stream = BytesIO()
        cropped.save(stream, format="PNG", optimize=True)
        stream.seek(0)
        return stream, cropped.size


def set_run_font(
    run,
    text: str,
    *,
    size: float = 12.5,
    color: str = INK,
    font: str = FONT_SANS,
    bold: bool = False,
    italic: bool = False,
) -> None:
    """写入一个 run，并确保 latin/ea/cs 三套字体均显式指定。"""
    run.text = text
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.italic = italic
    run.font.color.rgb = rgb(color)
    run.font.name = font

    r_pr = run._r.get_or_add_rPr()
    for tag in ("a:latin", "a:ea", "a:cs"):
        for existing in list(r_pr.findall(qn(tag))):
            r_pr.remove(existing)
    for tag in ("a:latin", "a:ea", "a:cs"):
        element = OxmlElement(tag)
        element.set("typeface", font)
        r_pr.append(element)


def R(
    text: str,
    size: float = 12.5,
    color: str = INK,
    font: str = FONT_SANS,
    bold: bool = False,
    italic: bool = False,
) -> dict:
    return {
        "text": text,
        "size": size,
        "color": color,
        "font": font,
        "bold": bold,
        "italic": italic,
    }


def P(
    *runs: dict,
    align=PP_ALIGN.LEFT,
    before: float = 0,
    after: float = 0,
    line: float | None = None,
) -> dict:
    return {
        "runs": list(runs),
        "align": align,
        "before": before,
        "after": after,
        "line": line,
    }


def add_text(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    paras: Sequence[dict],
    *,
    anchor=MSO_ANCHOR.TOP,
    name: str | None = None,
    vertical: str | None = None,
    wrap: bool = True,
    insets: tuple[float, float, float, float] = (0, 0, 0, 0),
):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    if name:
        box.name = name
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = wrap
    tf.auto_size = MSO_AUTO_SIZE.NONE
    tf.vertical_anchor = anchor
    tf.margin_left = Inches(insets[0])
    tf.margin_top = Inches(insets[1])
    tf.margin_right = Inches(insets[2])
    tf.margin_bottom = Inches(insets[3])
    if vertical:
        tf._txBody.bodyPr.set("vert", vertical)

    for idx, spec in enumerate(paras):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.alignment = spec["align"]
        p.space_before = Pt(spec["before"])
        p.space_after = Pt(spec["after"])
        if spec["line"] is not None:
            p.line_spacing = spec["line"]
        for run_spec in spec["runs"]:
            r = p.add_run()
            set_run_font(
                r,
                run_spec["text"],
                size=run_spec["size"],
                color=run_spec["color"],
                font=run_spec["font"],
                bold=run_spec["bold"],
                italic=run_spec["italic"],
            )
    return box


def clear_shadow(shape) -> None:
    if hasattr(shape, "shadow"):
        shape.shadow.inherit = False
    # 默认模板会给自选图形加 p:style/effectRef；LibreOffice 仍会渲染成阴影。
    # 显式去掉主题样式，保留我们写入的纯色填充与细线。
    element = getattr(shape, "_element", None)
    if element is not None:
        for style in list(element.findall(qn("p:style"))):
            element.remove(style)


def add_rect(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    fill: str | None = None,
    line: str | None = None,
    line_w: float = 0.75,
    name: str | None = None,
):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h)
    )
    if name:
        shape.name = name
    if fill is None:
        shape.fill.background()
    else:
        shape.fill.solid()
        shape.fill.fore_color.rgb = rgb(fill)
    if line is None:
        shape.line.fill.background()
    else:
        shape.line.color.rgb = rgb(line)
        shape.line.width = Pt(line_w)
    clear_shadow(shape)
    return shape


def add_hr(
    slide,
    x1: float,
    x2: float,
    y: float,
    *,
    color: str = HAIRLINE,
    width_pt: float = 0.75,
    name: str | None = None,
):
    h = max(width_pt / 72.0, 0.004)
    return add_rect(
        slide,
        x1,
        y - h / 2,
        x2 - x1,
        h,
        fill=color,
        line=None,
        name=name,
    )


def add_vr(
    slide,
    x: float,
    y1: float,
    y2: float,
    *,
    color: str = HAIRLINE,
    width_pt: float = 0.75,
    name: str | None = None,
):
    w = max(width_pt / 72.0, 0.004)
    return add_rect(
        slide,
        x - w / 2,
        y1,
        w,
        y2 - y1,
        fill=color,
        line=None,
        name=name,
    )


def add_circle(
    slide,
    cx: float,
    cy: float,
    diameter: float,
    *,
    fill: str | None = None,
    line: str | None = None,
    line_w: float = 1.0,
    name: str | None = None,
):
    shape = slide.shapes.add_shape(
        MSO_SHAPE.OVAL,
        Inches(cx - diameter / 2),
        Inches(cy - diameter / 2),
        Inches(diameter),
        Inches(diameter),
    )
    if name:
        shape.name = name
    if fill is None:
        shape.fill.background()
    else:
        shape.fill.solid()
        shape.fill.fore_color.rgb = rgb(fill)
    if line is None:
        shape.line.fill.background()
    else:
        shape.line.color.rgb = rgb(line)
        shape.line.width = Pt(line_w)
    clear_shadow(shape)
    return shape


def add_polyline(
    slide,
    points: Sequence[tuple[float, float]],
    *,
    color: str,
    width_pt: float,
    name: str | None = None,
):
    if len(points) < 2:
        return None
    # FreeformBuilder 会把本地坐标四舍五入到整数；用 1/1000 英寸作单位保留曲线精度。
    units_per_inch = 1000
    scale = Inches(1) / units_per_inch
    local_points = [
        (int(round(px * units_per_inch)), int(round(py * units_per_inch)))
        for px, py in points
    ]
    builder = slide.shapes.build_freeform(
        local_points[0][0], local_points[0][1], scale=scale
    )
    builder.add_line_segments(local_points[1:], close=False)
    shape = builder.convert_to_shape(origin_x=Inches(0), origin_y=Inches(0))
    if name:
        shape.name = name
    shape.fill.background()
    shape.line.color.rgb = rgb(color)
    shape.line.width = Pt(width_pt)
    clear_shadow(shape)
    return shape


def cubic_points(
    p0: tuple[float, float],
    p1: tuple[float, float],
    p2: tuple[float, float],
    p3: tuple[float, float],
    steps: int = 28,
) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for i in range(steps + 1):
        t = i / steps
        u = 1.0 - t
        x = (
            u**3 * p0[0]
            + 3 * u**2 * t * p1[0]
            + 3 * u * t**2 * p2[0]
            + t**3 * p3[0]
        )
        y = (
            u**3 * p0[1]
            + 3 * u**2 * t * p1[1]
            + 3 * u * t**2 * p2[1]
            + t**3 * p3[1]
        )
        points.append((x, y))
    return points


def add_picture_stream(
    slide,
    stream: BytesIO,
    px_size: tuple[int, int],
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    name: str,
    matte: bool = False,
    frame_color: str = HAIRLINE,
):
    px_w, px_h = px_size
    ratio = px_w / px_h
    if w / h > ratio:
        place_h = h
        place_w = place_h * ratio
    else:
        place_w = w
        place_h = place_w / ratio
    place_x = x + (w - place_w) / 2
    place_y = y + (h - place_h) / 2

    if matte:
        pad = 0.045
        add_rect(
            slide,
            place_x - pad,
            place_y - pad,
            place_w + 2 * pad,
            place_h + 2 * pad,
            fill=SURFACE,
            line=frame_color,
            line_w=0.65,
            name=f"{name}_frame",
        )

    stream.seek(0)
    pic = slide.shapes.add_picture(
        stream,
        Inches(place_x),
        Inches(place_y),
        Inches(place_w),
        Inches(place_h),
    )
    pic.name = name
    c_nv_pr = pic._element.nvPicPr.cNvPr
    c_nv_pr.set("descr", name)
    if not matte:
        add_rect(
            slide,
            place_x,
            place_y,
            place_w,
            place_h,
            fill=None,
            line=frame_color,
            line_w=0.65,
            name=f"{name}_frame",
        )
    _PICTURE_RATIOS.append((name, ratio, e2i(pic.width) / e2i(pic.height)))
    return pic


def add_picture_file(
    slide,
    path: Path,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    name: str,
    matte: bool = False,
    frame_color: str = HAIRLINE,
):
    width, height = validate_png(path, name)
    stream = BytesIO(path.read_bytes())
    return add_picture_stream(
        slide,
        stream,
        (width, height),
        x,
        y,
        w,
        h,
        name=name,
        matte=matte,
        frame_color=frame_color,
    )


def add_cropped_picture(
    slide,
    path: Path,
    crop_box: tuple[int, int, int, int],
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    name: str,
    matte: bool = False,
    frame_color: str = HAIRLINE,
):
    validate_png(path, name)
    stream, size = crop_png_stream(path, crop_box)
    return add_picture_stream(
        slide,
        stream,
        size,
        x,
        y,
        w,
        h,
        name=name,
        matte=matte,
        frame_color=frame_color,
    )


def add_placeholder(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    filename: str,
    ratio_label: str,
    pixel_size: tuple[int, int],
):
    add_rect(
        slide,
        x,
        y,
        w,
        h,
        fill=SOFT_BAND,
        line=HAIRLINE,
        line_w=1.0,
        name=f"placeholder_{filename}",
    )
    step = 0.55
    gx = x + step
    while gx < x + w - 0.08:
        add_vr(slide, gx, y + 0.02, y + h - 0.02, color=HAIRLINE, width_pt=0.35)
        gx += step
    gy = y + step
    while gy < y + h - 0.08:
        add_hr(slide, x + 0.02, x + w - 0.02, gy, color=HAIRLINE, width_pt=0.35)
        gy += step

    label_w = min(w - 0.8, 5.2)
    label_x = x + (w - label_w) / 2
    label_y = y + h / 2 - 0.62
    add_rect(
        slide,
        label_x + label_w / 2 - 0.18,
        label_y,
        0.36,
        0.03,
        fill=GOLD,
        line=None,
        name=f"placeholder_accent_{filename}",
    )
    add_text(
        slide,
        label_x,
        label_y + 0.13,
        label_w,
        1.10,
        [
            P(
                R(
                    "DESIGN PLATE · PLACEHOLDER",
                    8.5,
                    MUTED,
                    FONT_MONO,
                    bold=True,
                ),
                align=PP_ALIGN.CENTER,
                after=4,
            ),
            P(
                R(filename, 13.0, DEEP_SEA, FONT_SANS, bold=True),
                align=PP_ALIGN.CENTER,
                after=3,
            ),
            P(
                R(
                    f"{ratio_label} · {pixel_size[0]} × {pixel_size[1]} · 待乙-1 / 乙-2 并行绘制",
                    10.5,
                    MUTED,
                    FONT_SANS,
                ),
                align=PP_ALIGN.CENTER,
            ),
        ],
        anchor=MSO_ANCHOR.TOP,
        name=f"placeholder_label_{filename}",
    )


def add_design_plate(
    slide,
    filename: str,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    allow_missing: bool,
):
    path = DIAG_DIR / filename
    expected_w, expected_h, ratio_label = DESIGN_SPECS[filename]
    if path.exists():
        try:
            validate_png(path, f"设计图 {filename}")
            add_picture_file(
                slide,
                path,
                x,
                y,
                w,
                h,
                name=f"design_{filename}",
                frame_color=HAIRLINE,
            )
            return "used"
        except Exception:
            if not allow_missing:
                raise
    elif not allow_missing:
        raise FileNotFoundError(f"缺少设计图：{path}")

    add_placeholder(
        slide,
        x,
        y,
        w,
        h,
        filename=filename,
        ratio_label=ratio_label,
        pixel_size=(expected_w, expected_h),
    )
    return "placeholder"


def set_bg(slide, color: str) -> None:
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = rgb(color)


def add_footer(slide, page_no: int, *, dark: bool = False) -> None:
    line_color = DARK_LINE if dark else HAIRLINE
    text_color = ON_DARK_MUTED if dark else MUTED
    add_hr(slide, MARGIN_L, CONTENT_R, 6.84, color=line_color, width_pt=0.5)
    add_text(
        slide,
        MARGIN_L,
        6.91,
        4.8,
        0.16,
        [P(R("AskWay 0.5.0 · 课程结项", 8.5, text_color, FONT_SANS))],
        name=f"footer_left_{page_no:02d}",
    )
    add_text(
        slide,
        CONTENT_R - 1.5,
        6.91,
        1.5,
        0.16,
        [P(R(f"{page_no:02d} / 16", 8.5, text_color, FONT_MONO), align=PP_ALIGN.RIGHT)],
        name=f"footer_right_{page_no:02d}",
    )


def add_page_title(slide, number: int, title: str, eyebrow: str) -> None:
    add_text(
        slide,
        MARGIN_L,
        0.56,
        min(10.55, CONTENT_W),
        0.56,
        [P(R(title, 26, DEEP_SEA, FONT_SERIF))],
        name=f"title_{number:02d}",
    )
    add_text(
        slide,
        CONTENT_R - 1.42,
        0.68,
        1.42,
        0.18,
        [P(R(eyebrow, 9.0, MUTED, FONT_MONO), align=PP_ALIGN.RIGHT)],
        name=f"eyebrow_{number:02d}",
    )


def add_figure_label(slide, x: float, y: float, w: float, text: str) -> None:
    add_text(
        slide,
        x,
        y,
        w,
        0.16,
        [P(R(text, 9.0, MUTED, FONT_MONO))],
        name=f"figure_label_{text[:8]}",
    )


def add_section_eyebrow(slide, x: float, y: float, w: float, text: str, *, color: str = PRIMARY) -> None:
    add_text(
        slide,
        x,
        y,
        w,
        0.18,
        [P(R(text, 9, color, FONT_SANS, bold=True))],
        name=f"section_eyebrow_{text[:8]}",
    )


# ---------------------------------------------------------------------------
# 16 页分镜
# ---------------------------------------------------------------------------


def build_p01(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, DEEP_SEA)

    # 左半：暖金竖锚线与标题组
    add_rect(
        slide,
        0.73,
        1.56,
        0.045,
        3.46,
        fill=GOLD,
        line=None,
        name="p01_gold_anchor",
    )
    add_text(
        slide,
        1.00,
        1.12,
        6.10,
        0.20,
        [P(R("QUESTION · ROUTE · FACT", 9.5, ON_DARK_MUTED, FONT_MONO))],
        name="p01_eyebrow",
    )
    add_text(
        slide,
        1.00,
        1.42,
        6.40,
        0.86,
        [P(R("问途 AskWay", 44, ON_DARK, FONT_SERIF))],
        name="p01_title",
    )
    add_text(
        slide,
        1.00,
        2.36,
        6.15,
        1.16,
        [
            P(R("把一次珠海一日游，", 26, ON_DARK, FONT_SERIF), line=1.18),
            P(R("谈清楚，也走明白", 26, ON_DARK, FONT_SERIF), line=1.18),
        ],
        name="p01_promise",
    )
    add_text(
        slide,
        1.00,
        4.10,
        6.25,
        0.78,
        [
            P(
                R(
                    "商讨式 AI 导游 · 0.5.0 软件工程项目总结 · 2026-12-14",
                    14,
                    ON_DARK_MUTED,
                    FONT_SANS,
                ),
                line=1.35,
            )
        ],
        name="p01_subtitle",
    )

    # 右半：抽象 A 形海湾路线与 5 个行程节点（全部原生矢量）
    add_hr(slide, 7.55, 12.45, 5.72, color=DARK_LINE, width_pt=0.75, name="p01_baseline")
    bay_curve_1 = cubic_points(
        (7.55, 4.58), (8.65, 4.15), (9.85, 4.92), (12.42, 4.55), steps=30
    )
    bay_curve_2 = cubic_points(
        (7.70, 6.08), (8.80, 5.68), (9.88, 6.28), (12.35, 5.98), steps=30
    )
    bay_curve_3 = cubic_points(
        (8.65, 5.10), (9.35, 4.85), (10.05, 5.30), (10.92, 5.02), steps=24
    )
    for idx, curve in enumerate((bay_curve_1, bay_curve_2, bay_curve_3), start=1):
        add_polyline(
            slide,
            curve,
            color=DARK_LINE,
            width_pt=1.0 if idx < 3 else 0.85,
            name=f"p01_bay_curve_{idx}",
        )

    nodes = [
        (7.98, 5.55),
        (9.34, 3.55),
        (10.36, 1.55),
        (11.08, 3.55),
        (12.04, 5.55),
    ]
    add_polyline(
        slide,
        nodes,
        color=PRIMARY,
        width_pt=2.4,
        name="p01_a_route",
    )
    add_hr(
        slide,
        nodes[1][0],
        nodes[3][0],
        nodes[1][1],
        color=DARK_LINE,
        width_pt=1.1,
        name="p01_a_crossbar",
    )
    for idx, (nx, ny) in enumerate(nodes, start=1):
        is_apex = idx == 3
        add_circle(
            slide,
            nx,
            ny,
            0.18 if is_apex else 0.14,
            fill=GOLD_STRONG if is_apex else DEEP_SEA,
            line=GOLD_STRONG if is_apex else GOLD,
            line_w=1.8,
            name=f"p01_node_{idx}",
        )
        if idx == 1:
            lx, ly, align = nx - 0.52, ny + 0.06, PP_ALIGN.RIGHT
        elif idx == 2:
            lx, ly, align = nx - 0.56, ny + 0.03, PP_ALIGN.RIGHT
        elif idx == 3:
            lx, ly, align = nx + 0.16, ny - 0.12, PP_ALIGN.LEFT
        elif idx == 4:
            lx, ly, align = nx + 0.16, ny + 0.03, PP_ALIGN.LEFT
        else:
            lx, ly, align = nx + 0.16, ny + 0.06, PP_ALIGN.LEFT
        add_text(
            slide,
            lx,
            ly,
            0.36,
            0.16,
            [P(R(f"0{idx}", 9.0, ON_DARK_MUTED, FONT_MONO), align=align)],
            name=f"p01_node_label_{idx}",
        )
    return slide


def build_p02(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        2,
        "不是给一个答案，而是把发现—商讨—保存—执行接成一条线。",
        "02 / THESIS",
    )

    # 左侧五站路线轨
    add_section_eyebrow(slide, MARGIN_L, 1.36, 6.0, "END-TO-END JOURNEY · 五站主链")
    station_centers = [1.30, 2.54, 3.78, 5.02, 6.26]
    add_hr(slide, station_centers[0], station_centers[-1], 2.46, color=PRIMARY, width_pt=1.2)
    stations = [
        ("01", "发现", "精选灵感"),
        ("02", "商讨", "条件与冲突"),
        ("03", "确认", "用户选定"),
        ("04", "保存", "不可变版本"),
        ("05", "执行", "进度与讲解"),
    ]
    for idx, (num, label, sub) in enumerate(stations):
        cx = station_centers[idx]
        add_text(
            slide,
            cx - 0.18,
            2.02,
            0.36,
            0.16,
            [P(R(num, 9.0, MUTED, FONT_MONO), align=PP_ALIGN.CENTER)],
            name=f"p02_station_num_{num}",
        )
        add_circle(
            slide,
            cx,
            2.46,
            0.22 if idx != 2 else 0.28,
            fill=GOLD_STRONG if idx == 2 else PAPER,
            line=GOLD if idx == 2 else PRIMARY,
            line_w=1.7,
            name=f"p02_station_dot_{num}",
        )
        add_text(
            slide,
            cx - 0.59,
            2.73,
            1.18,
            0.28,
            [P(R(label, 15, DEEP_SEA, FONT_SANS, bold=True), align=PP_ALIGN.CENTER)],
            name=f"p02_station_label_{num}",
        )
        add_text(
            slide,
            cx - 0.59,
            3.04,
            1.18,
            0.46,
            [P(R(sub, 12, MUTED, FONT_SANS), align=PP_ALIGN.CENTER, line=1.25)],
            name=f"p02_station_sub_{num}",
        )

    add_text(
        slide,
        MARGIN_L,
        3.70,
        6.06,
        0.90,
        [
            P(
                R(
                    "把散落在对话、条件卡、路线点与版本快照里的信息，收束成一条可追溯链路。",
                    15.5,
                    DEEP_SEA,
                    FONT_SANS,
                    bold=False,
                ),
                line=1.45,
            )
        ],
        name="p02_lead",
    )
    add_text(
        slide,
        MARGIN_L,
        4.72,
        6.05,
        1.22,
        [
            P(
                R(
                    "用户在电脑上谈清楚，在手机上按同一版本走明白。每次调整先预览再采用，每次保存留不可变基准，现场进度按修订保留。",
                    13,
                    MUTED,
                    FONT_SANS,
                ),
                line=1.55,
            )
        ],
        name="p02_body",
    )
    add_hr(slide, MARGIN_L, 6.60, 6.12, color=HAIRLINE, width_pt=0.75)
    anchor_labels = ["同一条件", "同一版本", "同一进度"]
    for idx, label in enumerate(anchor_labels):
        ax = MARGIN_L + idx * 2.05
        add_text(
            slide,
            ax,
            6.26,
            1.85,
            0.28,
            [P(R(label, 12, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p02_anchor_{idx}",
        )

    # 右侧大数字账本
    lx = 7.25
    lw = CONTENT_R - lx
    add_text(
        slide,
        lx,
        1.34,
        2.10,
        0.22,
        [P(R("0.5.0 规模账本", 12, DEEP_SEA, FONT_SANS, bold=True))],
        name="p02_ledger_title",
    )
    add_text(
        slide,
        lx + 2.20,
        1.36,
        lw - 2.20,
        0.18,
        [P(R("PROJECT SCALE", 9.0, MUTED, FONT_MONO), align=PP_ALIGN.RIGHT)],
        name="p02_ledger_eyebrow",
    )
    add_hr(slide, lx, CONTENT_R, 1.64, color=DEEP_SEA, width_pt=0.9)
    add_hr(slide, lx, lx + 0.72, 1.68, color=GOLD, width_pt=1.8)

    ledger = [
        (
            "11",
            "后端业务模块",
            [
                "9 个挂载 HTTP 路由；",
                "model 与 validator 为内部叶模块。",
            ],
        ),
        (
            "24",
            "SQLite 表",
            [
                "13 张核心规划 / 行程表。",
                "11 张体验 / 社区 / 治理表。",
            ],
        ),
        (
            "3",
            "Android Room 本地缓存表",
            [
                "仅存执行快照、版本选择与逐修订进度；",
                "按 origin+userId 隔离。",
            ],
        ),
        (
            "16 + 8",
            "PRS V1.2 P0 与 0.5.0 扩展准则",
            [
                "PRS V1.2：16 项 P0 FR/AC。",
                "0.5.0：追加 8 个扩展用例。",
            ],
        ),
    ]
    row_y0 = 1.72
    row_h = 1.20
    for idx, (number, label, note) in enumerate(ledger):
        ry = row_y0 + idx * row_h
        if idx > 0:
            add_hr(slide, lx, CONTENT_R, ry, color=HAIRLINE, width_pt=0.75)
        add_text(
            slide,
            lx,
            ry + 0.08,
            1.68,
            0.62,
            [
                P(
                    R(
                        number,
                        34 if number != "16 + 8" else 32,
                        DEEP_SEA,
                        FONT_NUM,
                        bold=True,
                    )
                )
            ],
            name=f"p02_ledger_num_{idx}",
        )
        add_text(
            slide,
            lx + 1.76,
            ry + 0.10,
            lw - 1.76,
            0.26,
            [P(R(label, 14, INK, FONT_SANS, bold=True))],
            name=f"p02_ledger_label_{idx}",
        )
        add_text(
            slide,
            lx + 1.76,
            ry + 0.45,
            lw - 1.76,
            0.64,
            [P(R(line, 12.5, MUTED, FONT_SANS), line=1.28) for line in note],
            name=f"p02_ledger_note_{idx}",
        )
    add_hr(slide, lx, CONTENT_R, row_y0 + 4 * row_h, color=DEEP_SEA, width_pt=0.7)
    add_footer(slide, 2)
    return slide


def build_p03(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        3,
        "规划在电脑上，判断在现场；两套事实不能打架。",
        "03 / FACTS",
    )

    col_w = (CONTENT_W - 0.90) / 3
    col_xs = [MARGIN_L, MARGIN_L + col_w + 0.45, MARGIN_L + 2 * (col_w + 0.45)]
    for divider_x in (col_xs[1] - 0.225, col_xs[2] - 0.225):
        add_vr(slide, divider_x, 1.44, 5.18, color=HAIRLINE, width_pt=0.75)

    columns = [
        (
            "01 / CONDITION",
            "条件分散在对话里",
            "日期、时长、预算、交通方式、必去与不去散落在自然语言和条件卡中。缺项、冲突与未解析地名必须显式保留，系统不替用户静默补全。",
            "condition · dialog",
        ),
        (
            "02 / ON-SITE",
            "现场事实仍有不确定",
            "开放时间、票价、入口与现场路线可能尚未核验。未知事实统一标为待核实，估算结果与在线来源分列，不把未知写成免费或已确认。",
            "content · map",
        ),
        (
            "03 / VERSIONS",
            "跨端存在多个修订",
            "Web 保存不可变快照，Android 按服务器、账号与修订缓存进度。在线刷新只作参考，不覆盖保存基准；新版本由用户主动切换。",
            "tripplan · Room",
        ),
    ]
    for idx, (eyebrow, heading, body, code_ref) in enumerate(columns):
        x = col_xs[idx]
        add_text(
            slide,
            x,
            1.42,
            col_w,
            0.18,
            [P(R(eyebrow, 9.0, MUTED, FONT_MONO))],
            name=f"p03_col_eyebrow_{idx}",
        )
        add_text(
            slide,
            x,
            1.74,
            col_w,
            0.36,
            [P(R(heading, 16.5, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p03_col_heading_{idx}",
        )
        add_text(
            slide,
            x,
            2.28,
            col_w,
            2.25,
            [P(R(body, 14, INK, FONT_SANS), line=1.55)],
            name=f"p03_col_body_{idx}",
        )
        add_hr(slide, x, x + 0.56, 4.78, color=GOLD, width_pt=1.4)
        add_text(
            slide,
            x,
            4.90,
            col_w,
            0.20,
            [P(R(code_ref, 9.5, PRIMARY, FONT_MONO))],
            name=f"p03_col_code_{idx}",
        )

    # 底部暖金口径带
    add_rect(
        slide,
        MARGIN_L,
        5.45,
        CONTENT_W,
        1.03,
        fill=GOLD_TINT,
        line=None,
        name="p03_callout_bg",
    )
    add_rect(
        slide,
        MARGIN_L,
        5.45,
        0.085,
        1.03,
        fill=GOLD,
        line=None,
        name="p03_callout_bar",
    )
    add_text(
        slide,
        MARGIN_L + 0.28,
        5.58,
        CONTENT_W - 0.48,
        0.20,
        [P(R("口径约束", 12, DEEP_SEA, FONT_SANS, bold=True))],
        name="p03_callout_label",
    )
    add_text(
        slide,
        MARGIN_L + 0.28,
        5.86,
        CONTENT_W - 0.48,
        0.46,
        [
            P(
                R("CONFIRMED", 14.5, DEEP_SEA, FONT_MONO, bold=True),
                R(
                    " 表示用户选定安排，不等于现场事实全部核验；未知事实绝不标为免费。",
                    15,
                    DEEP_SEA,
                    FONT_SANS,
                ),
                line=1.25,
            )
        ],
        name="p03_callout_text",
    )
    add_footer(slide, 3)
    return slide


def build_p04(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        4,
        "PRS V1.2 定义 16 项 FR；0.5.0 用 8 个扩展用例收口。",
        "04 / TRACEABILITY",
    )

    add_text(
        slide,
        MARGIN_L,
        1.18,
        7.50,
        0.18,
        [P(R("PRS V1.2 · P0 主链 16 项 FR / AC · 按第 6 章功能分组", 9.0, MUTED, FONT_MONO))],
        name="p04_table_eyebrow",
    )
    add_text(
        slide,
        CONTENT_R - 2.80,
        1.18,
        2.80,
        0.18,
        [P(R("FR01–FR16 ↔ AC01–AC16", 9.0, PRIMARY, FONT_MONO), align=PP_ALIGN.RIGHT)],
        name="p04_table_eyebrow_r",
    )
    add_hr(slide, MARGIN_L, CONTENT_R, 1.42, color=DEEP_SEA, width_pt=0.8)

    col_group_x, col_group_w = MARGIN_L, 1.04
    col_fr_x, col_fr_w = 1.80, 6.45
    col_ac_x, col_ac_w = 8.35, CONTENT_R - 8.35

    add_text(
        slide,
        col_group_x,
        1.48,
        col_group_w,
        0.22,
        [P(R("分组", 12.0, MUTED, FONT_SANS, bold=True))],
        name="p04_th_group",
    )
    add_text(
        slide,
        col_fr_x,
        1.48,
        col_fr_w,
        0.22,
        [P(R("FR 功能需求", 12.0, MUTED, FONT_SANS, bold=True))],
        name="p04_th_fr",
    )
    add_text(
        slide,
        col_ac_x,
        1.48,
        col_ac_w,
        0.22,
        [P(R("AC 验收准则", 12.0, MUTED, FONT_SANS, bold=True))],
        name="p04_th_ac",
    )

    rows = [
        (
            "商讨规划",
            "4 项",
            [
                [
                    ("FR01", "设置出游偏好"),
                    ("FR02", "生成初始行程"),
                    ("FR03", "商讨调整行程"),
                    ("FR04", "替换景点"),
                ]
            ],
            [
                ("AC01–AC04", "条件确认、完整路段、多轮保留、替换核对"),
            ],
            0.42,
        ),
        (
            "地点路线",
            "4 项",
            [
                [
                    ("FR05", "查看景点详情"),
                    ("FR06", "查看地图路线"),
                ],
                [
                    ("FR09", "检索真实地点"),
                    ("FR10", "查询景点间路线"),
                ]
            ],
            [
                ("AC05/06/09/10", "来源缺项、降级、同名澄清、分段完整"),
            ],
            0.58,
        ),
        (
            "保存账号",
            "2 项",
            [
                [
                    ("FR07", "保存行程"),
                    ("FR08", "账号登录与后端连接"),
                ]
            ],
            [
                ("AC07–AC08", "幂等版本、同后端同账号隔离"),
            ],
            0.42,
        ),
        (
            "移动执行",
            "5 项",
            [
                [
                    ("FR11", "读取行程"),
                    ("FR12", "查看移动端行程"),
                ],
                [
                    ("FR13", "查看文字讲解"),
                    ("FR14", "播放语音讲解"),
                    ("FR15", "前台到点讲解"),
                ],
            ],
            [
                ("AC11–AC15", "跨端一致、断网恢复、来源标注、状态触发"),
            ],
            0.60,
        ),
        (
            "语音资源",
            "1 项",
            [
                [
                    ("FR16", "取得讲解语音（预置音频 / 系统 TTS）"),
                ]
            ],
            [
                ("AC16", "离线可播、TTS 回退、超时重试不阻塞"),
            ],
            0.42,
        ),
    ]

    row_y = 1.72
    add_hr(slide, MARGIN_L, CONTENT_R, row_y - 0.01, color=HAIRLINE, width_pt=0.75)
    for idx, (group, count, fr_items, ac_items, row_h) in enumerate(rows):
        ry = row_y
        group_top = ry + (0.10 if row_h > 0.44 else 0.02)
        add_text(
            slide,
            col_group_x,
            group_top,
            col_group_w,
            0.20,
            [P(R(group, 12.5, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p04_group_{idx}",
        )
        add_text(
            slide,
            col_group_x,
            group_top + 0.19,
            col_group_w,
            0.18,
            [P(R(count, 12.0, MUTED, FONT_SANS))],
            name=f"p04_group_count_{idx}",
        )

        fr_paras: list[dict] = []
        for line_items in fr_items:
            line_runs: list[dict] = []
            for j, (code, label) in enumerate(line_items):
                if j:
                    line_runs.append(R(" · ", 12.0, MUTED, FONT_SANS))
                line_runs.append(R(code, 12.0, PRIMARY, FONT_MONO, bold=True))
                line_runs.append(R(" " + label, 12.0, INK, FONT_SANS))
            fr_paras.append(P(*line_runs, line=1.10))
        add_text(
            slide,
            col_fr_x,
            ry + 0.03,
            col_fr_w,
            row_h - 0.06,
            fr_paras,
            anchor=MSO_ANCHOR.MIDDLE,
            name=f"p04_fr_{idx}",
        )

        ac_runs: list[dict] = []
        for j, (ac_code, ac_label) in enumerate(ac_items):
            if j:
                ac_runs.append(R(" · ", 12.0, MUTED, FONT_SANS))
            ac_runs.append(R(ac_code, 12.0, DEEP_SEA, FONT_MONO, bold=True))
            ac_runs.append(R(" " + ac_label, 12.0, MUTED, FONT_SANS))
        add_text(
            slide,
            col_ac_x,
            ry + 0.03,
            col_ac_w,
            row_h - 0.06,
            [P(*ac_runs, line=1.12)],
            anchor=MSO_ANCHOR.MIDDLE,
            name=f"p04_ac_{idx}",
        )
        row_y += row_h
        add_hr(slide, MARGIN_L, CONTENT_R, row_y, color=HAIRLINE, width_pt=0.75)

    # 下半：0.5.0 扩展用例
    ext_y = 4.34
    ext_h = 2.24
    add_rect(
        slide,
        MARGIN_L,
        ext_y,
        CONTENT_W,
        ext_h,
        fill=GOLD_TINT,
        line=None,
        name="p04_ext_bg",
    )
    add_rect(
        slide,
        MARGIN_L,
        ext_y,
        0.085,
        ext_h,
        fill=GOLD,
        line=None,
        name="p04_ext_bar",
    )
    add_text(
        slide,
        MARGIN_L + 0.28,
        ext_y + 0.09,
        CONTENT_W - 2.2,
        0.26,
        [P(R("0.5.0 扩展用例 · UC17–UC24 / AC17–AC24", 12.5, DEEP_SEA, FONT_SANS, bold=True))],
        name="p04_ext_title",
    )
    add_text(
        slide,
        CONTENT_R - 2.20,
        ext_y + 0.13,
        1.92,
        0.20,
        [P(R("8 EXTENSIONS", 9.0, GOLD, FONT_MONO, bold=True), align=PP_ALIGN.RIGHT)],
        name="p04_ext_eyebrow",
    )
    add_hr(slide, MARGIN_L + 0.28, CONTENT_R - 0.24, ext_y + 0.42, color=GOLD, width_pt=0.65)

    extensions = [
        [
            ("UC17", "路线点与停留", "AC17", "2–7 锚点、停留 0–1440、预览后采用"),
            ("UC18", "沿途建议与提醒", "AC18", "三模式建议、采用撤销、轻提醒"),
            ("UC19", "精选发现与收藏", "AC19", "三篇精选、筛选收藏、未核验提示"),
            ("UC20", "灵感明确应用", "AC20", "展示替换范围、仅改草稿、保留条件"),
        ],
        [
            ("UC21", "社区发布与审核", "AC21", "图文评论、PENDING 先审后公开"),
            ("UC22", "举报、限号与审计", "AC22", "审核 CAS、举报处置、审计留痕"),
            ("UC23", "版本刷新与切换", "AC23", "不可变基准、在线参考、新版本确认"),
            ("UC24", "离线缓存与隔离", "AC24", "Room 三表按 origin+userId 隔离"),
        ],
    ]
    for col_idx, items in enumerate(extensions):
        cx = MARGIN_L + 0.28 + col_idx * (CONTENT_W / 2)
        cw = CONTENT_W / 2 - 0.42
        for row_idx, (uc, uc_name, ac, ac_desc) in enumerate(items):
            ry = ext_y + 0.52 + row_idx * 0.46
            add_text(
                slide,
                cx,
                ry,
                cw,
                0.28,
                [
                    P(
                        R(uc, 12.0, PRIMARY, FONT_MONO, bold=True),
                        R(" " + uc_name, 12.0, DEEP_SEA, FONT_SANS, bold=True),
                        R(" / ", 12.0, GOLD, FONT_MONO, bold=True),
                        R(ac, 12.0, PRIMARY, FONT_MONO, bold=True),
                        R(" " + ac_desc, 12.0, INK, FONT_SANS),
                        line=1.08,
                    )
                ],
                anchor=MSO_ANCHOR.MIDDLE,
                name=f"p04_ext_{uc}",
            )

    add_footer(slide, 4)
    return slide


def build_p05(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        5,
        "三端连接同一台局域网服务，外部能力只在边界外降级。",
        "05 / ARCHITECTURE",
    )
    add_figure_label(slide, MARGIN_L, 1.18, 7.50, "FIG. 3-2 · SYSTEM ARCHITECTURE")
    diagram_status["fig3_2_architecture.png"] = add_design_plate(
        slide,
        "fig3_2_architecture.png",
        MARGIN_L,
        1.42,
        8.20,
        5.125,
        allow_missing=diagram_status["__allow_missing__"],
    )

    nx = 9.18
    nw = CONTENT_R - nx
    add_hr(slide, nx, CONTENT_R, 1.42, color=DEEP_SEA, width_pt=0.8)
    notes = [
        (
            "01",
            "同库同服务",
            [
                "Web、Windows 与 Android 访问同一台局域网 Node 服务与 SQLite。",
                "桌面端不另建业务库。",
            ],
        ),
        (
            "02",
            "无 Key 双降级",
            [
                "模型缺 Key 转规则引擎，地图缺 Key 转本地估算；",
                "降级状态经 /api/health 明示。",
            ],
        ),
        (
            "03",
            "几何不落库",
            [
                "高德几何与供应商字段只在线查询；",
                "快照只留自有估算与用户确认事实。",
            ],
        ),
    ]
    for idx, (num, heading, body_lines) in enumerate(notes):
        ny = 1.58 + idx * 1.66
        add_text(
            slide,
            nx,
            ny,
            0.40,
            0.18,
            [P(R(num, 9, GOLD, FONT_MONO, bold=True))],
            name=f"p05_note_num_{num}",
        )
        add_text(
            slide,
            nx + 0.44,
            ny - 0.02,
            nw - 0.44,
            0.28,
            [P(R(heading, 14, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p05_note_heading_{num}",
        )
        add_text(
            slide,
            nx + 0.44,
            ny + 0.34,
            nw - 0.44,
            0.92,
            [P(R(line, 12.5, MUTED, FONT_SANS), line=1.36) for line in body_lines],
            name=f"p05_note_body_{num}",
        )
        if idx < len(notes) - 1:
            add_hr(slide, nx, CONTENT_R, ny + 1.43, color=HAIRLINE, width_pt=0.75)
    add_footer(slide, 5)
    return slide


def build_p06(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        6,
        "11 个模块各守边界；两处真实循环不粉饰。",
        "06 / MODULES",
    )
    add_figure_label(slide, MARGIN_L, 1.18, 7.50, "FIG. 3-1 · MODULE MAP & DEPENDENCY BOUNDARY")
    diagram_status["fig3_1_modules.png"] = add_design_plate(
        slide,
        "fig3_1_modules.png",
        MARGIN_L,
        1.42,
        8.20,
        5.125,
        allow_missing=diagram_status["__allow_missing__"],
    )

    nx = 9.18
    nw = CONTENT_R - nx
    add_hr(slide, nx, CONTENT_R, 1.42, color=DEEP_SEA, width_pt=0.8)
    items = [
        (
            "01",
            "叶模块无独立路由",
            [
                R("model", 12, PRIMARY, FONT_MONO, bold=True),
                R(" 与 ", 12.5, MUTED, FONT_SANS),
                R("validator", 12, PRIMARY, FONT_MONO, bold=True),
                R(" 只被调用；其余 9 个业务模块由 ", 12.5, MUTED, FONT_SANS),
                R("app.ts", 12, PRIMARY, FONT_MONO, bold=True),
                R(" 装配 HTTP 路由。", 12.5, MUTED, FONT_SANS),
            ],
        ),
        (
            "02",
            "两处真实双向",
            [
                R("auth ↔ experience", 12.0, PRIMARY, FONT_MONO, bold=True),
                R(" 共用访问控制；", 12.5, MUTED, FONT_SANS),
                R("planning ↔ tripplan", 12.0, PRIMARY, FONT_MONO, bold=True),
                R(" 互有读取依赖，图中保留真实循环。", 12.5, MUTED, FONT_SANS),
            ],
        ),
        (
            "03",
            "map 不反向依赖 planner",
            [
                R("planner / tripplan", 12.0, PRIMARY, FONT_MONO, bold=True),
                R(" 通过 ", 12.5, MUTED, FONT_SANS),
                R("MapProvider", 12, PRIMARY, FONT_MONO, bold=True),
                R(" 调用地图；", 12.5, MUTED, FONT_SANS),
                R("map", 12, PRIMARY, FONT_MONO, bold=True),
                R(" 不认识 ", 12.5, MUTED, FONT_SANS),
                R("planner", 12, PRIMARY, FONT_MONO, bold=True),
                R("。", 12.5, MUTED, FONT_SANS),
            ],
        ),
    ]
    for idx, (num, heading, body_runs) in enumerate(items):
        iy = 1.58 + idx * 1.64
        add_text(
            slide,
            nx,
            iy,
            0.62,
            0.40,
            [P(R(num, 22, DEEP_SEA, FONT_NUM, bold=True))],
            name=f"p06_index_num_{num}",
        )
        add_text(
            slide,
            nx + 0.64,
            iy + 0.02,
            nw - 0.64,
            0.30,
            [P(R(heading, 14, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p06_index_heading_{num}",
        )
        add_text(
            slide,
            nx + 0.64,
            iy + 0.40,
            nw - 0.64,
            0.98,
            [P(*body_runs, line=1.42)],
            name=f"p06_index_body_{num}",
        )
        if idx < len(items) - 1:
            add_hr(slide, nx, CONTENT_R, iy + 1.45, color=HAIRLINE, width_pt=0.75)
    add_footer(slide, 6)
    return slide


def build_p07(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        7,
        "服务端 24 表，Android 只留执行所需。",
        "07 / DATA STORE",
    )
    add_figure_label(slide, MARGIN_L, 1.18, 7.60, "FIG. 3-3 · CORE PLANNING & TRIP E-R (13 TABLES)")
    diagram_status["fig3_3_er_core.png"] = add_design_plate(
        slide,
        "fig3_3_er_core.png",
        MARGIN_L,
        1.42,
        8.20,
        5.125,
        allow_missing=diagram_status["__allow_missing__"],
    )

    nx = 9.18
    nw = CONTENT_R - nx
    add_text(
        slide,
        nx,
        1.40,
        nw,
        0.18,
        [P(R("SQLITE · 24 TABLES", 9.0, MUTED, FONT_MONO))],
        name="p07_ledger_eyebrow",
    )
    add_hr(slide, nx, CONTENT_R, 1.61, color=DEEP_SEA, width_pt=0.8)

    add_text(
        slide,
        nx,
        1.70,
        0.68,
        0.48,
        [P(R("13", 25, DEEP_SEA, FONT_NUM, bold=True))],
        name="p07_num_13",
    )
    add_text(
        slide,
        nx + 0.72,
        1.74,
        nw - 0.72,
        0.24,
        [P(R("核心规划 / 行程表", 13, INK, FONT_SANS, bold=True))],
        name="p07_label_13",
    )
    add_text(
        slide,
        nx + 0.72,
        2.02,
        nw - 0.72,
        0.68,
        [P(R("用户、条件、分组、草稿、版本、活动、回执与迁移。", 12.5, MUTED, FONT_SANS), line=1.35)],
        name="p07_body_13",
    )
    add_hr(slide, nx, CONTENT_R, 2.78, color=HAIRLINE, width_pt=0.75)

    add_text(
        slide,
        nx,
        2.94,
        0.68,
        0.48,
        [P(R("11", 25, DEEP_SEA, FONT_NUM, bold=True))],
        name="p07_num_11",
    )
    add_text(
        slide,
        nx + 0.72,
        2.98,
        nw - 0.72,
        0.24,
        [P(R("体验 / 社区 / 治理表", 13, INK, FONT_SANS, bold=True))],
        name="p07_label_11",
    )
    add_text(
        slide,
        nx + 0.72,
        3.26,
        nw - 0.72,
        0.68,
        [P(R("账号访问、精选、社区、媒体、举报、审计与应用幂等。", 12.5, MUTED, FONT_SANS), line=1.35)],
        name="p07_body_11",
    )
    add_hr(slide, nx, CONTENT_R, 4.02, color=HAIRLINE, width_pt=0.75)

    add_text(
        slide,
        nx,
        4.20,
        0.54,
        0.36,
        [P(R("3", 21, DEEP_SEA, FONT_NUM, bold=True))],
        name="p07_num_room",
    )
    add_text(
        slide,
        nx + 0.56,
        4.17,
        nw - 0.56,
        0.24,
        [P(R("Android Room 本地表", 12.5, INK, FONT_SANS, bold=True))],
        name="p07_label_room",
    )
    add_text(
        slide,
        nx + 0.56,
        4.36,
        nw - 0.56,
        0.95,
        [
            P(
                R("exec_progress", 12.0, PRIMARY, FONT_MONO),
                R(" /", 12.0, MUTED, FONT_MONO),
                line=1.25,
            ),
            P(
                R("owned_snapshots", 12.0, PRIMARY, FONT_MONO),
                R(" / ", 12.0, MUTED, FONT_MONO),
                R("trip_state", 12.0, PRIMARY, FONT_MONO),
                line=1.25,
            ),
            P(
                R("按 ", 12.5, MUTED, FONT_SANS),
                R("origin+userId", 12.0, PRIMARY, FONT_MONO),
                R(" 隔离。", 12.5, MUTED, FONT_SANS),
                line=1.25,
            )
        ],
        name="p07_body_room",
    )

    # 暖陶土边界提示
    add_rect(
        slide,
        nx,
        5.38,
        nw,
        1.20,
        fill=RUST_TINT,
        line=None,
        name="p07_rust_bg",
    )
    add_rect(
        slide,
        nx,
        5.38,
        0.075,
        1.20,
        fill=RUST,
        line=None,
        name="p07_rust_bar",
    )
    add_text(
        slide,
        nx + 0.22,
        5.48,
        nw - 0.34,
        0.22,
        [P(R("体验域边界", 12.0, RUST_INK, FONT_SANS, bold=True))],
        name="p07_rust_heading",
    )
    add_text(
        slide,
        nx + 0.22,
        5.73,
        nw - 0.34,
        0.72,
        [
            P(
                R("体验域 11 表完整 E-R 见 ", 12.0, RUST_INK, FONT_SANS),
                R("fig3_4_er_experience.png", 12.0, RUST_INK, FONT_MONO, bold=True),
                R("，载于项目报告第 3 章；Android 不复制业务库。", 12.0, RUST_INK, FONT_SANS),
                line=1.33,
            )
        ],
        name="p07_rust_body",
    )
    add_footer(slide, 7)
    return slide


def build_p08(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, DEEP_SEA)

    img_w = 11.45
    img_h = 6.44
    img_x = (SLIDE_W - img_w) / 2
    img_y = 0.53
    diagram_status["fig2_2_activity.png"] = add_design_plate(
        slide,
        "fig2_2_activity.png",
        img_x,
        img_y,
        img_w,
        img_h,
        allow_missing=diagram_status["__allow_missing__"],
    )

    # 深色边角：左侧竖排眉签与右侧竖排页码
    add_text(
        slide,
        0.68,
        0.60,
        0.20,
        2.42,
        [P(R("08 / 端到端主链路", 9.0, ON_DARK_MUTED, FONT_SANS))],
        vertical="vert270",
        wrap=False,
        name="p08_vertical_eyebrow",
    )
    add_text(
        slide,
        CONTENT_R - 0.20,
        5.54,
        0.20,
        1.16,
        [P(R("08 / 16", 9.0, ON_DARK_MUTED, FONT_MONO))],
        vertical="vert270",
        wrap=False,
        name="p08_vertical_page",
    )
    return slide


def build_p09(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        9,
        "调整先预览，采用才落库；旧凭证不能覆盖新状态。",
        "09 / DECISION FLOW",
    )

    left_w = 3.66
    rules = [
        (
            "01",
            "recompute",
            " 只预览",
            "生成前后差异预览，不改已确认条件、不写业务库。",
        ),
        (
            "02",
            "adopt",
            " 事务写回",
            "校验短期票据与修订号，同事务提交条件并签发 undo token。",
        ),
        (
            "03",
            "undo",
            " 恢复",
            "按前后条件快照回退；旧凭证或条件变化返回 4001，防止覆盖新状态。",
        ),
    ]
    for idx, (num, code, tail, body) in enumerate(rules):
        ry = 1.40 + idx * 1.62
        add_text(
            slide,
            MARGIN_L,
            ry,
            0.48,
            0.36,
            [P(R(num, 19, PRIMARY, FONT_NUM, bold=True))],
            name=f"p09_rule_num_{num}",
        )
        add_text(
            slide,
            MARGIN_L + 0.50,
            ry + 0.04,
            left_w - 0.50,
            0.28,
            [
                P(
                    R(code, 12.5, DEEP_SEA, FONT_MONO, bold=True),
                    R(tail, 14, DEEP_SEA, FONT_SANS, bold=True),
                )
            ],
            name=f"p09_rule_title_{num}",
        )
        add_text(
            slide,
            MARGIN_L + 0.50,
            ry + 0.42,
            left_w - 0.50,
            0.92,
            [P(R(body, 12.5, MUTED, FONT_SANS), line=1.4)],
            name=f"p09_rule_body_{num}",
        )
        if idx < 2:
            add_hr(slide, MARGIN_L, MARGIN_L + left_w, ry + 1.45, color=HAIRLINE, width_pt=0.75)

    add_rect(
        slide,
        MARGIN_L,
        6.10,
        left_w,
        0.56,
        fill=GOLD_TINT,
        line=None,
        name="p09_note_bg",
    )
    add_rect(
        slide,
        MARGIN_L,
        6.10,
        0.07,
        0.56,
        fill=GOLD,
        line=None,
        name="p09_note_bar",
    )
    add_text(
        slide,
        MARGIN_L + 0.18,
        6.15,
        left_w - 0.24,
        0.46,
        [
            P(R("无解 / 约束冲突 / 超时业务码 3001–3003", 12, INK, FONT_SANS), line=1.18),
            P(R("均按 HTTP 200 返回；正常成功为 code: 0", 12, MUTED, FONT_SANS), line=1.18),
        ],
        anchor=MSO_ANCHOR.MIDDLE,
        name="p09_note_text",
    )

    dx = 4.58
    add_figure_label(slide, dx, 1.18, 7.80, "FIG. 4-4 · PLANNING RECOMPUTE / ADOPT / UNDO")
    diagram_status["fig4_4_seq_planning.png"] = add_design_plate(
        slide,
        "fig4_4_seq_planning.png",
        dx,
        1.42,
        8.00,
        5.00,
        allow_missing=diagram_status["__allow_missing__"],
    )
    add_footer(slide, 9)
    return slide


def build_p10(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        10,
        "同一套条件与路线，在桌面和窄屏都能读、能改、能确认。",
        "10 / RESPONSIVE",
    )

    # 桌面首屏核心规划区（内存裁切）
    add_cropped_picture(
        slide,
        SCREENSHOT_FILES["desktop_plan"],
        (0, 0, 1366, 820),
        MARGIN_L,
        1.48,
        7.45,
        4.47,
        name="p10_desktop_plan_crop",
    )
    # 窄屏深色大字首屏（内存裁切）
    add_cropped_picture(
        slide,
        SCREENSHOT_FILES["mobile_dark_large"],
        (0, 0, 360, 820),
        10.52,
        1.48,
        1.96,
        4.47,
        name="p10_mobile_dark_large_crop",
    )

    # 中间的同状态标注
    mid_x = 8.11
    mid_w = 2.41
    add_hr(
        slide,
        mid_x + 0.70,
        mid_x + 1.71,
        2.48,
        color=GOLD,
        width_pt=1.2,
        name="p10_mid_rule_top",
    )
    add_hr(
        slide,
        mid_x + 0.70,
        mid_x + 1.71,
        4.20,
        color=GOLD,
        width_pt=1.2,
        name="p10_mid_rule_bottom",
    )
    add_text(
        slide,
        mid_x,
        2.10,
        mid_w,
        0.18,
        [P(R("SAME STATE", 9.0, MUTED, FONT_MONO), align=PP_ALIGN.CENTER)],
        name="p10_mid_eyebrow",
    )
    add_text(
        slide,
        mid_x + 0.05,
        2.62,
        mid_w - 0.10,
        1.50,
        [
            P(R("同一条件", 12.5, DEEP_SEA, FONT_SANS, bold=True), align=PP_ALIGN.CENTER, after=7),
            P(R("同一路线", 12.5, DEEP_SEA, FONT_SANS, bold=True), align=PP_ALIGN.CENTER, after=7),
            P(R("同一确认", 12.5, DEEP_SEA, FONT_SANS, bold=True), align=PP_ALIGN.CENTER),
        ],
        name="p10_mid_words",
    )
    add_text(
        slide,
        mid_x,
        4.48,
        mid_w,
        0.18,
        [P(R("TWO VIEWPORTS", 9.0, MUTED, FONT_MONO), align=PP_ALIGN.CENTER)],
        name="p10_mid_eyebrow_2",
    )

    # 图注：明确局部与证据日期
    add_text(
        slide,
        MARGIN_L,
        6.01,
        7.45,
        0.18,
        [P(R("桌面规划工作台 · 首屏核心规划区 · 局部 · 2026-12-12", 9.5, MUTED, FONT_SANS))],
        name="p10_caption_desktop",
    )
    add_text(
        slide,
        9.10,
        6.01,
        3.57,
        0.18,
        [P(R("深色大字 · 局部 · 2026-12-12", 9.5, MUTED, FONT_SANS), align=PP_ALIGN.RIGHT)],
        name="p10_caption_mobile",
    )

    # 底部体验要点条
    add_rect(
        slide,
        MARGIN_L,
        6.30,
        CONTENT_W,
        0.40,
        fill=SOFT_BAND,
        line=None,
        name="p10_points_bg",
    )
    add_rect(
        slide,
        MARGIN_L,
        6.30,
        0.07,
        0.40,
        fill=GOLD,
        line=None,
        name="p10_points_bar",
    )
    add_text(
        slide,
        MARGIN_L + 0.20,
        6.35,
        CONTENT_W - 0.32,
        0.28,
        [
            P(
                R(
                    "体验要点：桌面宽屏同屏看条件、路线与时间轴；窄屏深色大字保留条件卡与确认入口；两端读取同一套状态。",
                    12.5,
                    INK,
                    FONT_SANS,
                ),
                line=1.05,
            )
        ],
        anchor=MSO_ANCHOR.MIDDLE,
        name="p10_points_text",
    )
    add_footer(slide, 10)
    return slide


def build_p11(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        11,
        "保存的是不可变基准，在线刷新只作参考，现场进度按版本留。",
        "11 / EXECUTION",
    )
    add_figure_label(slide, MARGIN_L, 1.18, 7.50, "FIG. 4-6 · SAVE / CROSS-END READ / ON-SITE EXECUTION")
    diagram_status["fig4_6_seq_execution.png"] = add_design_plate(
        slide,
        "fig4_6_seq_execution.png",
        MARGIN_L,
        1.42,
        7.85,
        4.906,
        allow_missing=diagram_status["__allow_missing__"],
    )

    # 右侧纵向三步流程轨
    rx = 8.78
    rw = CONTENT_R - rx
    add_text(
        slide,
        rx,
        1.40,
        rw,
        0.18,
        [P(R("EXECUTION CHAIN · 3 STEPS", 9.0, MUTED, FONT_MONO))],
        name="p11_chain_eyebrow",
    )
    rail_x = rx + 0.22
    add_vr(slide, rail_x, 2.05, 5.38, color=HAIRLINE, width_pt=1.2, name="p11_chain_rail")
    steps = [
        (
            2.05,
            "01",
            "保存与 5min 复核",
            "独立校验后写入不可变版本；同一选择幂等，写入失败保留旧版。",
        ),
        (
            3.73,
            "02",
            "同账号跨端读取",
            "Web、Windows 与 Android 读取同一版本；在线刷新只作参考，不覆盖保存基准。",
        ),
        (
            5.38,
            "03",
            "现场 300m / 3 次 / 10min",
            "前台定位连续 3 次有效命中才触发，10min 冷却；进度按版本存 Room。",
        ),
    ]
    for cy, num, heading, body in steps:
        add_circle(
            slide,
            rail_x,
            cy,
            0.36,
            fill=GOLD_STRONG,
            line=GOLD,
            line_w=0.9,
            name=f"p11_step_circle_{num}",
        )
        add_text(
            slide,
            rail_x - 0.17,
            cy - 0.09,
            0.34,
            0.18,
            [P(R(num, 9.0, INK, FONT_NUM, bold=True), align=PP_ALIGN.CENTER)],
            name=f"p11_step_num_{num}",
        )
        add_text(
            slide,
            rx + 0.56,
            cy - 0.28,
            rw - 0.56,
            0.30,
            [P(R(heading, 14, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p11_step_heading_{num}",
        )
        add_text(
            slide,
            rx + 0.56,
            cy + 0.06,
            rw - 0.56,
            0.94,
            [P(R(body, 12.5, MUTED, FONT_SANS), line=1.38)],
            name=f"p11_step_body_{num}",
        )
    add_footer(slide, 11)
    return slide


def build_p12(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        12,
        "修订、进度、音频都在端侧闭环，并按服务器+账号+版本隔离。",
        "12 / ON-DEVICE",
    )

    col_gap = 0.40
    col_w = (CONTENT_W - 2 * col_gap) / 3
    col_xs = [MARGIN_L + i * (col_w + col_gap) for i in range(3)]
    headers = [
        ("01", "路线点修订预览"),
        ("02", "逐修订进度"),
        ("03", "现场讲解播放"),
    ]
    captions = [
        [
            R("路线点重排：停留 0–1440 分钟，确认替换。", 12, MUTED, FONT_SANS),
        ],
        [
            R("逐修订进度：V1/V2/V3 各自保留计数与进度。", 12, MUTED, FONT_SANS),
        ],
        [
            R("现场讲解：", 12, MUTED, FONT_SANS),
            R("ZS-002.mp3", 12, PRIMARY, FONT_MONO),
            R(" 播放中，可暂停重播。", 12, MUTED, FONT_SANS),
        ],
    ]
    image_keys = ["preview_reordered", "per_version_counts", "asset_audio_playing"]
    for idx, key in enumerate(image_keys):
        cx = col_xs[idx]
        num, title = headers[idx]
        add_text(
            slide,
            cx,
            1.22,
            0.26,
            0.26,
            [P(R(num, 9.0, PRIMARY, FONT_MONO, bold=True))],
            name=f"p12_col_num_{num}",
        )
        add_text(
            slide,
            cx + 0.28,
            1.22,
            col_w - 0.28,
            0.26,
            [P(R(title, 13.5, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p12_col_title_{num}",
        )
        img_w = 2.38
        img_x = cx + (col_w - img_w) / 2
        add_picture_file(
            slide,
            SCREENSHOT_FILES[key],
            img_x,
            1.58,
            img_w,
            4.23,
            name=f"p12_{key}",
            matte=True,
            frame_color=HAIRLINE,
        )
        add_text(
            slide,
            cx + 0.03,
            5.92,
            col_w - 0.06,
            0.25,
            [P(*captions[idx], align=PP_ALIGN.CENTER, line=1.10)],
            name=f"p12_caption_{num}",
        )

    # 底部证据条
    add_rect(
        slide,
        MARGIN_L,
        6.46,
        CONTENT_W,
        0.32,
        fill=GOLD_TINT,
        line=None,
        name="p12_evidence_bg",
    )
    add_rect(
        slide,
        MARGIN_L,
        6.46,
        0.07,
        0.32,
        fill=GOLD,
        line=None,
        name="p12_evidence_bar",
    )
    add_text(
        slide,
        MARGIN_L + 0.20,
        6.50,
        CONTENT_W - 0.32,
        0.24,
        [
            P(
                R(
                    "证据：2026-11-29 MuMu Android 12 实测；2026-12-12 复核 0.4.2 → 0.5.0 覆盖升级，Room v3 三表与账号偏好逐项保留。",
                    12,
                    INK,
                    FONT_SANS,
                ),
                line=1.05,
            )
        ],
        anchor=MSO_ANCHOR.MIDDLE,
        name="p12_evidence_text",
    )
    add_footer(slide, 12)
    return slide


def build_p13(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        13,
        "灵感可以进入草稿，但必须明确应用；内容先审后公开。",
        "13 / GOVERNANCE",
    )

    # 左侧大图：发现精选首屏局部
    add_cropped_picture(
        slide,
        SCREENSHOT_FILES["desktop_discover"],
        (0, 0, 1366, 930),
        MARGIN_L,
        1.42,
        7.22,
        4.91,
        name="p13_desktop_discover_crop",
    )
    add_text(
        slide,
        MARGIN_L,
        6.39,
        7.22,
        0.18,
        [P(R("发现精选首屏 · 局部 · 2026-12-12", 9.5, MUTED, FONT_SANS))],
        name="p13_caption_discover",
    )

    # 右侧：管理端 + 手机明确应用 + 治理口径
    rx = 8.16
    rw = CONTENT_R - rx
    add_cropped_picture(
        slide,
        SCREENSHOT_FILES["admin_editorial"],
        (0, 0, 1440, 900),
        rx,
        1.42,
        rw,
        2.76,
        name="p13_admin_editorial_crop",
    )
    add_text(
        slide,
        rx,
        4.22,
        rw,
        0.17,
        [P(R("管理端编辑精选 · 2026-12-12", 9, MUTED, FONT_SANS))],
        name="p13_caption_admin",
    )

    add_picture_file(
        slide,
        SCREENSHOT_FILES["explicit_apply"],
        rx,
        4.48,
        1.17,
        2.08,
        name="p13_explicit_apply_phone",
        matte=True,
        frame_color=HAIRLINE,
    )
    tx = rx + 1.46
    tw = CONTENT_R - tx
    add_text(
        slide,
        tx,
        4.46,
        tw,
        0.18,
        [P(R("手机端 · 明确应用 · 2026-11-29", 9.0, MUTED, FONT_SANS))],
        name="p13_phone_caption",
    )
    add_text(
        slide,
        tx,
        4.70,
        tw,
        0.28,
        [P(R("只改草稿，不自动生成", 13, DEEP_SEA, FONT_SANS, bold=True))],
        name="p13_governance_heading",
    )
    add_text(
        slide,
        tx,
        5.00,
        tw,
        1.52,
        [
            P(
                R("PENDING 先审后公开：", 12, DEEP_SEA, FONT_SANS, bold=True),
                R("帖子、评论修改重审，软删留记录。", 12, MUTED, FONT_SANS),
                line=1.16,
                after=4,
            ),
            P(
                R("CAS 审核留审计：", 12, DEEP_SEA, FONT_SANS, bold=True),
                R("版本冲突检查，", 12, MUTED, FONT_SANS),
                R("CONTENT_AUDIT", 12.0, PRIMARY, FONT_MONO),
                R(" 留痕。", 12, MUTED, FONT_SANS),
                line=1.16,
                after=4,
            ),
            P(
                R("明确应用：", 12, DEEP_SEA, FONT_SANS, bold=True),
                R("仅替换路线点草稿，不自动生成或保存。", 12, MUTED, FONT_SANS),
                line=1.16,
            ),
        ],
        name="p13_governance_text",
    )
    add_footer(slide, 13)
    return slide


def build_p14(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        14,
        "三套口径分开写：CI、加固复验、真机/安装，绝不相加。",
        "14 / EVIDENCE",
    )

    tx = MARGIN_L
    tw = 7.50
    add_text(
        slide,
        tx,
        1.18,
        tw,
        0.18,
        [P(R("TEST EVIDENCE LEDGER · 三套口径", 9.0, MUTED, FONT_MONO))],
        name="p14_ledger_eyebrow",
    )
    add_hr(slide, tx, tx + tw, 1.42, color=DEEP_SEA, width_pt=0.8)

    c1x, c1w = tx, 1.30
    c2x, c2w = 2.08, 3.56
    c3x, c3w = 5.76, 2.40
    add_text(
        slide,
        c1x,
        1.47,
        c1w,
        0.22,
        [P(R("口径", 12.0, MUTED, FONT_SANS, bold=True))],
        name="p14_th_scope",
    )
    add_text(
        slide,
        c2x,
        1.47,
        c2w,
        0.22,
        [P(R("结果", 12.0, MUTED, FONT_SANS, bold=True))],
        name="p14_th_result",
    )
    add_text(
        slide,
        c3x,
        1.47,
        c3w,
        0.22,
        [P(R("边界", 12.0, MUTED, FONT_SANS, bold=True))],
        name="p14_th_boundary",
    )
    add_hr(slide, tx, tx + tw, 1.74, color=HAIRLINE, width_pt=0.75)

    # 第一层：PR #12 CI
    add_text(
        slide,
        c1x,
        1.90,
        c1w,
        0.24,
        [P(R("PR #12 CI", 12.5, DEEP_SEA, FONT_SANS, bold=True))],
        name="p14_r1_scope",
    )
    add_text(
        slide,
        c1x,
        2.16,
        c1w,
        0.34,
        [P(R("3 job 全部成功", 12.0, MUTED, FONT_SANS), line=1.15)],
        name="p14_r1_sub",
    )
    add_text(
        slide,
        c2x,
        1.88,
        c2w,
        0.96,
        [
            P(
                R("477", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Server · ", 12.0, MUTED, FONT_SANS),
                R("380 + 6", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Web/Desktop", 12.0, MUTED, FONT_SANS),
                line=1.22,
            ),
            P(
                R("45 XML", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Android · ", 12.0, MUTED, FONT_SANS),
                R("Gradle 成功", 12.0, MUTED, FONT_SANS),
                line=1.22,
            ),
        ],
        name="p14_r1_result",
    )
    add_text(
        slide,
        c3x,
        1.88,
        c3w,
        0.96,
        [
            P(
                R("CI 不打包 APK、不跑真机；Android 504 为项目证据。", 12.0, MUTED, FONT_SANS),
                line=1.24,
            )
        ],
        name="p14_r1_boundary",
    )
    add_hr(slide, tx, tx + tw, 2.90, color=HAIRLINE, width_pt=0.75)

    # 第二层：12-12 发布加固
    add_text(
        slide,
        c1x,
        3.00,
        c1w,
        0.24,
        [P(R("12-12 发布加固", 12.5, DEEP_SEA, FONT_SANS, bold=True))],
        name="p14_r2_scope",
    )
    add_text(
        slide,
        c1x,
        3.26,
        c1w,
        0.34,
        [P(R("本机 / 模拟器", 12.0, MUTED, FONT_SANS), line=1.15)],
        name="p14_r2_sub",
    )
    add_text(
        slide,
        c2x,
        2.98,
        c2w,
        1.28,
        [
            P(
                R("469", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Server · ", 12.0, MUTED, FONT_SANS),
                R("8", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Caddy", 12.0, MUTED, FONT_SANS),
                line=1.22,
            ),
            P(
                R("128 + 119", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Web/Chromium", 12.0, MUTED, FONT_SANS),
                line=1.22,
            ),
            P(
                R("14×3", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Electron · ", 12.0, MUTED, FONT_SANS),
                R("11", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" 当前安装器流程", 12.0, MUTED, FONT_SANS),
                line=1.22,
            ),
            P(
                R("524", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Android JVM · ", 12.0, MUTED, FONT_SANS),
                R("7", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" 迁移合同 + MuMu 升级", 12.0, MUTED, FONT_SANS),
                line=1.22,
            ),
        ],
        name="p14_r2_result",
    )
    add_text(
        slide,
        c3x,
        2.98,
        c3w,
        1.28,
        [
            P(
                R("与 CI、旧基线分列；524 与 504 重叠，不可相加。", 12.0, RUST_INK, FONT_SANS),
                line=1.24,
            )
        ],
        name="p14_r2_boundary",
    )
    add_hr(slide, tx, tx + tw, 4.35, color=HAIRLINE, width_pt=0.75)

    # 第三层：11-29/30 基线
    add_text(
        slide,
        c1x,
        4.45,
        c1w,
        0.24,
        [P(R("11-29/30 基线", 12.5, DEEP_SEA, FONT_SANS, bold=True))],
        name="p14_r3_scope",
    )
    add_text(
        slide,
        c1x,
        4.71,
        c1w,
        0.34,
        [P(R("旧包 · 单列", 12.0, MUTED, FONT_SANS), line=1.15)],
        name="p14_r3_sub",
    )
    add_text(
        slide,
        c2x,
        4.43,
        c2w,
        0.62,
        [
            P(
                R("504", 12.5, DEEP_SEA, FONT_MONO, bold=True),
                R(" Android 标准单测 / 60 suites", 12.0, INK, FONT_SANS),
                line=1.18,
            )
        ],
        name="p14_r3_result",
    )
    add_text(
        slide,
        c3x,
        4.43,
        c3w,
        0.88,
        [
            P(
                R("旧包 SHA 与当前候选不同，旧安装结果不沿用。", 12.0, MUTED, FONT_SANS),
                line=1.24,
            )
        ],
        name="p14_r3_boundary",
    )
    add_hr(slide, tx, tx + tw, 5.40, color=HAIRLINE, width_pt=0.75)

    # 关键口径注记
    add_rect(
        slide,
        tx,
        5.66,
        tw,
        0.92,
        fill=GOLD_TINT,
        line=None,
        name="p14_note_bg",
    )
    add_rect(
        slide,
        tx,
        5.66,
        0.07,
        0.92,
        fill=GOLD,
        line=None,
        name="p14_note_bar",
    )
    add_text(
        slide,
        tx + 0.20,
        5.75,
        tw - 0.30,
        0.74,
        [
            P(
                R(
                    "关键口径：524 与 504 重叠不可相加；469 与 CI 477 执行范围不同。",
                    12.5,
                    INK,
                    FONT_SANS,
                ),
                line=1.18,
            ),
            P(
                R("三套口径分列，不合并成一个总数。", 12.5, INK, FONT_SANS),
                line=1.18,
            ),
        ],
        anchor=MSO_ANCHOR.MIDDLE,
        name="p14_note_text",
    )

    # 右侧 Windows 实测图
    rx = 8.36
    rw = CONTENT_R - rx
    add_picture_file(
        slide,
        SCREENSHOT_FILES["upgraded_preferences"],
        rx,
        1.38,
        rw,
        3.62,
        name="p14_windows_upgraded_preferences",
        matte=False,
        frame_color=HAIRLINE,
    )
    add_text(
        slide,
        rx,
        5.04,
        rw,
        0.18,
        [P(R("Windows 当前 0.5.0 安装版 · 2026-12-12", 9.0, MUTED, FONT_SANS))],
        name="p14_windows_caption",
    )
    add_rect(
        slide,
        rx,
        5.34,
        rw,
        1.24,
        fill=SOFT_BAND,
        line=None,
        name="p14_windows_callout_bg",
    )
    add_rect(
        slide,
        rx,
        5.34,
        0.07,
        1.24,
        fill=GOLD,
        line=None,
        name="p14_windows_callout_bar",
    )
    add_text(
        slide,
        rx + 0.20,
        5.44,
        rw - 0.30,
        1.04,
        [
            P(
                R(
                    "当前安装器在现有 Windows 用户配置内完成 11 项功能流程（0 页面错误）、同版覆盖升级与正常卸载；用户数据保留，干净 Windows 仍未测。",
                    12.0,
                    INK,
                    FONT_SANS,
                ),
                line=1.32,
            )
        ],
        name="p14_windows_callout_text",
    )
    add_footer(slide, 14)
    return slide


def build_p15(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, PAPER)
    add_page_title(
        slide,
        15,
        "主链路已跑通；未验收项按事实保留。",
        "15 / BOUNDARY",
    )

    # 左栏：已验证闭环
    lx = MARGIN_L
    lw = 5.78
    add_section_eyebrow(slide, lx, 1.34, lw, "已验证闭环 · 2026-12-14")
    add_text(
        slide,
        lx,
        1.66,
        lw,
        0.42,
        [P(R("从发现到现场，主链有实证", 18, DEEP_SEA, FONT_SERIF))],
        name="p15_validated_heading",
    )
    verified = [
        "发现、商讨、确认、保存、Android 执行与到点讲解全链路实走。",
        "账号与服务器作用域隔离；Web V2 到 App、App V3 到 Web 及断网恢复均有记录。",
        "MuMu 0.4.2 覆盖升级到 0.5.0：Room v3 三表与账号偏好逐项保留。",
        "Windows 当前 0.5.0 安装器 11 项流程、同版覆盖与卸载；Caddy 本机反代 8/8。",
    ]
    for idx, text in enumerate(verified):
        vy = 2.23 + idx * 0.77
        add_rect(
            slide,
            lx,
            vy + 0.07,
            0.075,
            0.075,
            fill=GOLD,
            line=None,
            name=f"p15_verified_mark_{idx}",
        )
        add_text(
            slide,
            lx + 0.20,
            vy,
            lw - 0.20,
            0.64,
            [P(R(text, 12.5, INK, FONT_SANS), line=1.38)],
            name=f"p15_verified_{idx}",
        )
    add_text(
        slide,
        lx,
        5.38,
        lw,
        0.30,
        [P(R("以上结果仅覆盖已执行环境，不就未验收项作外推。", 12, MUTED, FONT_SANS, italic=True))],
        name="p15_verified_note",
    )

    # 右栏：仍未验收边界
    rx = 6.76
    rw = CONTENT_R - rx
    add_rect(
        slide,
        rx,
        1.38,
        rw,
        4.44,
        fill=RUST_TINT,
        line=None,
        name="p15_boundary_bg",
    )
    add_rect(
        slide,
        rx,
        1.38,
        0.08,
        4.44,
        fill=RUST,
        line=None,
        name="p15_boundary_bar",
    )
    add_text(
        slide,
        rx + 0.28,
        1.50,
        rw - 0.44,
        0.18,
        [P(R("仍未验收 · 2026-12-14", 9.5, RUST_INK, FONT_SANS, bold=True))],
        name="p15_boundary_eyebrow",
    )
    add_text(
        slide,
        rx + 0.28,
        1.76,
        rw - 0.44,
        0.34,
        [P(R("事实保留，不写成通过", 15, RUST_INK, FONT_SANS, bold=True))],
        name="p15_boundary_heading",
    )
    boundary_items = [
        "MuMu / Sogou 软键盘 IME 高度为 0，未显示",
        "ARM release APK 未在物理手机安装",
        "物理 GPS 与室外到点讲解未实测",
        "干净 Windows 首次安装未执行",
        "Windows 系统级 OS DPI 会话未验证",
        "安装器未代码签名",
        "公网 Caddy DNS / TLS 未部署验收",
    ]
    for idx, text in enumerate(boundary_items):
        iy = 2.20 + idx * 0.46
        add_rect(
            slide,
            rx + 0.29,
            iy + 0.11,
            0.11,
            0.022,
            fill=RUST,
            line=None,
            name=f"p15_boundary_tick_{idx}",
        )
        add_text(
            slide,
            rx + 0.50,
            iy,
            rw - 0.68,
            0.40,
            [P(R(text, 12.5, RUST_INK, FONT_SANS), line=1.2)],
            name=f"p15_boundary_{idx}",
        )

    # 底部五人分工条
    team_y = 5.98
    add_rect(
        slide,
        MARGIN_L,
        team_y,
        CONTENT_W,
        0.78,
        fill=SOFT_BAND,
        line=None,
        name="p15_team_bg",
    )
    add_hr(slide, MARGIN_L, CONTENT_R, team_y, color=HAIRLINE, width_pt=0.75)
    team = [
        ("王子畅", "PM · 需求与文档"),
        ("张育华", "技术协调 · 后端与数据"),
        ("张晓斌", "Android · 定位与播放"),
        ("马乐泉", "Web · 规划地图与保存"),
        ("滕鸿", "Agent · 偏好与景点资料"),
    ]
    cell_w = CONTENT_W / 5
    for idx, (name, role) in enumerate(team):
        cx = MARGIN_L + idx * cell_w
        if idx > 0:
            add_vr(slide, cx, team_y + 0.12, team_y + 0.66, color=HAIRLINE, width_pt=0.65)
        add_text(
            slide,
            cx + 0.16,
            team_y + 0.10,
            cell_w - 0.26,
            0.24,
            [P(R(name, 13, DEEP_SEA, FONT_SANS, bold=True))],
            name=f"p15_team_name_{idx}",
        )
        add_text(
            slide,
            cx + 0.16,
            team_y + 0.37,
            cell_w - 0.26,
            0.30,
            [P(R(role, 12, MUTED, FONT_SANS), line=1.15)],
            name=f"p15_team_role_{idx}",
        )
    add_footer(slide, 15)
    return slide


def build_p16(prs, diagram_status: dict[str, str]):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, DEEP_SEA)

    add_text(
        slide,
        MARGIN_L,
        1.12,
        5.0,
        0.18,
        [P(R("ASKWAY 0.5.0 · 2026-12-14", 9, ON_DARK_MUTED, FONT_MONO))],
        name="p16_eyebrow",
    )
    add_hr(slide, MARGIN_L, MARGIN_L + 4.10, 1.50, color=GOLD, width_pt=1.6, name="p16_gold_line")
    add_text(
        slide,
        MARGIN_L,
        1.78,
        CONTENT_W,
        1.04,
        [P(R("先让事实可信，再让路线好走。", 44, ON_DARK, FONT_SERIF))],
        name="p16_closing",
    )
    add_hr(slide, MARGIN_L, CONTENT_R, 3.16, color=DARK_LINE, width_pt=0.75, name="p16_rule")

    add_text(
        slide,
        MARGIN_L,
        3.34,
        CONTENT_W,
        0.18,
        [P(R("交付物", 12, ON_DARK_MUTED, FONT_SANS))],
        name="p16_deliverables_label",
    )
    deliverables = [
        "项目报告",
        "总结 PPT",
        "14 张设计图",
        "三端源码与候选安装包",
    ]
    col_w = CONTENT_W / 4
    for idx, item in enumerate(deliverables):
        dx = MARGIN_L + idx * col_w
        if idx > 0:
            add_vr(slide, dx, 3.70, 4.40, color=DARK_LINE, width_pt=0.65)
        add_text(
            slide,
            dx + 0.22,
            3.70,
            col_w - 0.34,
            0.54,
            [P(R(item, 14.5, ON_DARK, FONT_SANS), line=1.2)],
            anchor=MSO_ANCHOR.MIDDLE,
            name=f"p16_deliverable_{idx}",
        )
    add_hr(slide, MARGIN_L, CONTENT_R, 4.62, color=DARK_LINE, width_pt=0.75, name="p16_rule_2")

    add_text(
        slide,
        MARGIN_L,
        4.96,
        CONTENT_W,
        0.30,
        [P(R("问途开发小组", 14, ON_DARK, FONT_SANS, bold=True))],
        name="p16_team_heading",
    )
    add_text(
        slide,
        MARGIN_L,
        5.34,
        CONTENT_W,
        0.30,
        [P(R("王子畅 · 张育华 · 张晓斌 · 马乐泉 · 滕鸿", 13, ON_DARK_MUTED, FONT_SANS))],
        name="p16_team_names",
    )
    add_text(
        slide,
        MARGIN_L,
        5.78,
        CONTENT_W,
        0.26,
        [P(R("2026-12-14 · AskWay 0.5.0 软件工程项目总结", 12.5, ON_DARK_MUTED, FONT_SANS))],
        name="p16_date",
    )
    add_footer(slide, 16, dark=True)
    return slide


def validate_layout(prs) -> None:
    issues: list[str] = []
    min_left = 0.62 - 0.015
    max_right = SLIDE_W - 0.62 + 0.015
    min_top = 0.52 - 0.015
    max_bottom = SLIDE_H - 0.42 + 0.015
    for slide_idx, slide in enumerate(prs.slides, start=1):
        for shape in slide.shapes:
            left = e2i(shape.left)
            top = e2i(shape.top)
            right = left + e2i(shape.width)
            bottom = top + e2i(shape.height)
            if left < min_left or right > max_right or top < min_top or bottom > max_bottom:
                issues.append(
                    f"P{slide_idx:02d} {shape.name!r} 越界："
                    f"({left:.2f},{top:.2f})-({right:.2f},{bottom:.2f})"
                )
    if issues:
        raise AssertionError("布局越界：\n" + "\n".join(issues))


def classify_text_shape(name: str) -> str:
    if name.startswith(("footer_left_", "footer_right_")):
        return "footer"
    if "eyebrow" in name or "caption" in name:
        return "small"
    if name.startswith(
        (
            "figure_label_",
            "p01_node_label_",
            "p02_station_num_",
            "p03_col_code_",
            "p05_note_num_",
            "p08_vertical_page",
            "p11_step_num_",
            "p12_col_num_",
        )
    ):
        return "small"
    return "body"


def validate_typography(prs) -> dict[str, int | float]:
    issues: list[str] = []
    counts = {"body": 0, "small": 0, "footer": 0}
    mins = {"body": 999.0, "small": 999.0, "footer": 999.0}

    for slide_idx, slide in enumerate(prs.slides, start=1):
        for shape in slide.shapes:
            if not shape.has_text_frame:
                continue
            category = classify_text_shape(shape.name)
            for paragraph in shape.text_frame.paragraphs:
                for run in paragraph.runs:
                    if not run.text:
                        continue
                    size = run.font.size.pt if run.font.size is not None else None
                    if size is None:
                        issues.append(f"P{slide_idx:02d} {shape.name}: 未显式设置字号 {run.text!r}")
                        continue
                    counts[category] += 1
                    mins[category] = min(mins[category], size)
                    if category == "footer" and abs(size - 8.5) > 0.01:
                        issues.append(
                            f"P{slide_idx:02d} {shape.name}: 页脚应为 8.5pt，实际 {size:.1f}pt"
                        )
                    elif category == "small" and size < 9.0:
                        issues.append(
                            f"P{slide_idx:02d} {shape.name}: 图注/眉签/序号应 >=9pt，"
                            f"实际 {size:.1f}pt {run.text!r}"
                        )
                    elif category == "body" and size < 12.0:
                        issues.append(
                            f"P{slide_idx:02d} {shape.name}: 正文/表格应 >=12pt，"
                            f"实际 {size:.1f}pt {run.text!r}"
                        )

    if issues:
        raise AssertionError("字号底线审计失败：\n" + "\n".join(issues[:30]))
    return {
        "body_runs": counts["body"],
        "body_min": mins["body"],
        "small_runs": counts["small"],
        "small_min": mins["small"],
        "footer_runs": counts["footer"],
        "footer_min": mins["footer"],
    }


def validate_xml(pptx_path: Path) -> None:
    slide_pattern = re.compile(r"^ppt/slides/slide(\d+)\.xml$")
    slide_files: list[str] = []
    with zipfile.ZipFile(pptx_path) as zf:
        slide_files = [name for name in zf.namelist() if slide_pattern.match(name)]
        slide_files.sort(key=lambda n: int(slide_pattern.match(n).group(1)))
        if len(slide_files) != 16:
            raise AssertionError(f"页数不是 16：实际 {len(slide_files)}")

        ns = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main"}
        missing_font: list[str] = []
        missing_size: list[str] = []
        under_min: list[str] = []
        for slide_name in slide_files:
            root = etree.fromstring(zf.read(slide_name))
            for run in root.xpath(".//a:r", namespaces=ns):
                text = "".join(run.xpath("./a:t/text()", namespaces=ns))
                r_pr = run.find("a:rPr", ns)
                if r_pr is None:
                    missing_font.append(f"{slide_name}: {text!r}")
                    continue
                for tag in ("latin", "ea", "cs"):
                    el = r_pr.find(f"a:{tag}", ns)
                    if el is None or not el.get("typeface"):
                        missing_font.append(f"{slide_name}: {tag} 缺失 {text!r}")
                sz = r_pr.get("sz")
                if sz is None:
                    missing_size.append(f"{slide_name}: {text!r}")
                elif int(sz) < 850:
                    under_min.append(f"{slide_name}: {int(sz) / 100:.1f}pt {text!r}")
    if missing_font:
        raise AssertionError("存在未写全 latin/ea/cs 的文本 run：\n" + "\n".join(missing_font[:20]))
    if missing_size:
        raise AssertionError("存在未显式设置字号的文本 run：\n" + "\n".join(missing_size[:20]))
    if under_min:
        raise AssertionError("存在低于 8.5pt 的文本 run：\n" + "\n".join(under_min[:20]))


def validate_picture_ratios() -> None:
    bad: list[str] = []
    for name, expected, actual in _PICTURE_RATIOS:
        if abs(expected - actual) > 0.015:
            bad.append(f"{name}: 期望 {expected:.4f}，实际 {actual:.4f}")
    if bad:
        raise AssertionError("图片未严格等比缩放：\n" + "\n".join(bad))


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="生成 AskWay 0.5.0 项目总结 PPT")
    parser.add_argument(
        "--allow-missing-diagrams",
        action="store_true",
        help="允许 6 张设计图缺失并用淡灰网格占位；真实截图仍严格校验",
    )
    args = parser.parse_args(argv)

    # 真实截图始终严格校验
    for key, path in SCREENSHOT_FILES.items():
        validate_png(path, f"真实截图 {key}")

    # 正式模式严格校验 6 张设计图；占位模式允许缺失
    if not args.allow_missing_diagrams:
        missing = []
        for filename in DESIGN_SPECS:
            path = DIAG_DIR / filename
            if not path.exists():
                missing.append(str(path))
                continue
            try:
                validate_png(path, f"设计图 {filename}")
            except ValueError as exc:
                missing.append(str(exc))
        if missing:
            print("设计图未齐备：", file=sys.stderr)
            for item in missing:
                print(f"  - {item}", file=sys.stderr)
            print("可临时加 --allow-missing-diagrams 自测；正式生成需 6 张设计图全部存在且为合法 PNG。", file=sys.stderr)
            return 2

    _PICTURE_RATIOS.clear()
    prs = Presentation()
    prs.slide_width = Inches(SLIDE_W)
    prs.slide_height = Inches(SLIDE_H)
    prs.core_properties.title = "问途 AskWay 0.5.0 项目总结"
    prs.core_properties.author = "问途开发小组"
    prs.core_properties.subject = "软件工程项目结项总结"
    prs.core_properties.comments = "16 页项目总结，2026-12-14"

    diagram_status: dict[str, str] = {"__allow_missing__": args.allow_missing_diagrams}
    builders = [
        build_p01,
        build_p02,
        build_p03,
        build_p04,
        build_p05,
        build_p06,
        build_p07,
        build_p08,
        build_p09,
        build_p10,
        build_p11,
        build_p12,
        build_p13,
        build_p14,
        build_p15,
        build_p16,
    ]
    for builder in builders:
        builder(prs, diagram_status)

    if len(prs.slides) != 16:
        raise AssertionError(f"页数不是 16：{len(prs.slides)}")
    validate_layout(prs)
    validate_picture_ratios()
    validate_typography(prs)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    prs.save(OUT_PATH)
    saved_prs = Presentation(OUT_PATH)
    typography = validate_typography(saved_prs)
    validate_xml(OUT_PATH)

    placeholders = [name for name, status in diagram_status.items() if status == "placeholder"]
    print(f"已生成：{OUT_PATH}")
    print(f"页数：{len(prs.slides)}；图片等比校验：{len(_PICTURE_RATIOS)} 张通过")
    print(
        "字号审计："
        f"正文/表格 {typography['body_runs']} run（最小 {typography['body_min']:.1f}pt）；"
        f"图注/眉签/序号 {typography['small_runs']} run（最小 {typography['small_min']:.1f}pt）；"
        f"页脚 {typography['footer_runs']} run（{typography['footer_min']:.1f}pt）"
    )
    if placeholders:
        print("设计图占位符：" + ", ".join(sorted(placeholders)))
    else:
        print("设计图：6/6 使用实际 PNG")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
