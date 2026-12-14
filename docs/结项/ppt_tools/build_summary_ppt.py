#!/usr/bin/env python3
"""构建《问途 AskWay · 软件工程项目总结》16 页宽屏演示文稿。

设计口径：
- 16:9，13.333 × 7.5 英寸；主蓝、辅青、深炭、浅底与细边框。
- 中文使用 Noto Sans CJK SC；正文不小于 12pt，页面边距不小于 0.45in。
- 所有图片按原始宽高比等比缩放；长网页截图只在内存中裁切关键首屏。
- 图表未齐时可用 --allow-missing-diagrams 生成明确占位框自测。
"""

from __future__ import annotations

import argparse
import io
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageOps
from lxml import etree
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parents[3]
OUTPUT = ROOT / "docs" / "结项" / "问途AskWay_项目总结.pptx"
DIAGRAM_DIR = ROOT / "docs" / "结项" / "diagrams"
SCREENSHOT_ROOTS = (
    ROOT / "docs" / "结项" / "screenshots",
    ROOT / "dev" / "docs" / "product-experience-2026-11-29",
)

SLIDE_W = 13.333
SLIDE_H = 7.5
MARGIN = 0.45
TOTAL_PAGES = 16
FONT = "Noto Sans CJK SC"

BLUE = "185FA5"
TEAL = "0F6E56"
DARK = "1E293B"
CHARCOAL = "252D36"
GRAY = "56626E"
LIGHT = "F4F7FA"
WHITE = "FFFFFF"
BORDER = "D8E1EB"
BLUE_TINT = "EAF2F8"
TEAL_TINT = "E8F2EE"
MUTED_TINT = "EDF1F5"
WARM_TINT = "F8F0E5"
WARM = "9A6425"


def rgb(value: str) -> RGBColor:
    return RGBColor.from_string(value)


def set_run_font(run, size: float, color: str = DARK, bold: bool = False) -> None:
    run.font.name = FONT
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.color.rgb = rgb(color)
    rpr = run._r.get_or_add_rPr()
    for tag in ("a:ea", "a:cs"):
        node = rpr.find(qn(tag))
        if node is None:
            node = etree.SubElement(rpr, qn(tag))
        node.set("typeface", FONT)


def add_text(
    slide,
    text: str,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    size: float = 12,
    color: str = DARK,
    bold: bool = False,
    align=PP_ALIGN.LEFT,
    valign=MSO_ANCHOR.TOP,
    line_spacing: float = 1.12,
    margin: float = 0.0,
):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.auto_size = None
    tf.vertical_anchor = valign
    tf.margin_left = Inches(margin)
    tf.margin_right = Inches(margin)
    tf.margin_top = Inches(margin)
    tf.margin_bottom = Inches(margin)
    p = tf.paragraphs[0]
    p.alignment = align
    p.line_spacing = line_spacing
    p.space_before = Pt(0)
    p.space_after = Pt(0)
    run = p.add_run()
    run.text = text
    set_run_font(run, size, color, bold)
    return box


def add_paragraphs(
    slide,
    paragraphs: list[str],
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    size: float = 12,
    color: str = DARK,
    bullet: str | None = None,
    bullet_color: str | None = None,
    line_spacing: float = 1.13,
    space_after: float = 4,
    valign=MSO_ANCHOR.TOP,
):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.auto_size = None
    tf.vertical_anchor = valign
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    for index, text in enumerate(paragraphs):
        p = tf.paragraphs[0] if index == 0 else tf.add_paragraph()
        p.alignment = PP_ALIGN.LEFT
        p.line_spacing = line_spacing
        p.space_before = Pt(0)
        p.space_after = Pt(space_after if index < len(paragraphs) - 1 else 0)
        if bullet:
            marker = p.add_run()
            marker.text = f"{bullet} "
            set_run_font(marker, size, bullet_color or color, True)
        run = p.add_run()
        run.text = text
        set_run_font(run, size, color, False)
    return box


def add_rect(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    fill: str | None,
    line: str | None = None,
    line_width: float = 0.8,
    radius: bool = False,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(
        shape_type, Inches(x), Inches(y), Inches(w), Inches(h)
    )
    if radius:
        shape.adjustments[0] = 0.08
    if fill:
        shape.fill.solid()
        shape.fill.fore_color.rgb = rgb(fill)
    else:
        shape.fill.background()
    if line:
        shape.line.color.rgb = rgb(line)
        shape.line.width = Pt(line_width)
    else:
        shape.line.fill.background()
    shape.shadow.inherit = False
    style = shape._element.find(qn("p:style"))
    if style is not None:
        shape._element.remove(style)
    return shape


def add_rule(
    slide,
    x: float,
    y: float,
    w: float,
    *,
    color: str = BORDER,
    height: float = 0.012,
):
    return add_rect(slide, x, y, w, height, fill=color, line=None)


def add_chip(
    slide,
    text: str,
    x: float,
    y: float,
    w: float,
    h: float = 0.32,
    *,
    fill: str = BLUE_TINT,
    color: str = BLUE,
    size: float = 11.5,
    bold: bool = True,
):
    add_rect(slide, x, y, w, h, fill=fill, line=None, radius=True)
    add_text(
        slide,
        text,
        x,
        y,
        w,
        h,
        size=size,
        color=color,
        bold=bold,
        align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )


def add_card(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    fill: str = WHITE,
    border: str = BORDER,
):
    return add_rect(
        slide,
        x,
        y,
        w,
        h,
        fill=fill,
        line=border,
        line_width=0.75,
        radius=True,
    )


def add_page(slide, page_no: int) -> None:
    add_rule(slide, MARGIN, 7.02, SLIDE_W - 2 * MARGIN, color=BORDER)
    add_text(
        slide,
        "问途 AskWay · 软件工程项目总结",
        MARGIN,
        7.075,
        8.5,
        0.22,
        size=10.5,
        color=GRAY,
    )
    add_text(
        slide,
        f"{page_no} / {TOTAL_PAGES}",
        11.8,
        7.075,
        1.08,
        0.22,
        size=10.5,
        color=GRAY,
        bold=True,
        align=PP_ALIGN.RIGHT,
    )


def new_slide(prs: Presentation, title: str, *, title_size: float = 24):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background.fill
    bg.solid()
    bg.fore_color.rgb = rgb(WHITE)
    add_text(
        slide,
        title,
        MARGIN,
        0.38,
        SLIDE_W - 2 * MARGIN,
        0.58,
        size=title_size,
        color=DARK,
        bold=True,
        valign=MSO_ANCHOR.MIDDLE,
    )
    add_rule(slide, MARGIN, 1.035, 1.15, color=BLUE, height=0.045)
    add_rule(slide, 1.68, 1.035, 0.26, color=TEAL, height=0.045)
    return slide


def resolve_asset(relative_path: str) -> Path | None:
    for base in SCREENSHOT_ROOTS:
        candidate = base / relative_path
        if candidate.exists():
            return candidate
    candidate = ROOT / relative_path
    return candidate if candidate.exists() else None


def image_bytes(path: Path, crop: tuple[int, int, int, int] | None = None):
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source)
        image = image.convert("RGBA")
        if crop:
            image = image.crop(crop)
        canvas = Image.new("RGB", image.size, (255, 255, 255))
        if image.mode == "RGBA":
            canvas.paste(image, mask=image.getchannel("A"))
        else:
            canvas.paste(image)
        buffer = io.BytesIO()
        canvas.save(buffer, format="PNG", optimize=True)
        buffer.seek(0)
        return buffer, canvas.size


def add_picture_fit(
    slide,
    path: Path,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    crop: tuple[int, int, int, int] | None = None,
    border: bool = True,
):
    stream, (px_w, px_h) = image_bytes(path, crop)
    ratio = px_w / px_h
    if w / h > ratio:
        draw_h = h
        draw_w = h * ratio
    else:
        draw_w = w
        draw_h = w / ratio
    draw_x = x + (w - draw_w) / 2
    draw_y = y + (h - draw_h) / 2
    slide.shapes.add_picture(
        stream, Inches(draw_x), Inches(draw_y), Inches(draw_w), Inches(draw_h)
    )
    if border:
        add_rect(
            slide,
            draw_x,
            draw_y,
            draw_w,
            draw_h,
            fill=None,
            line=BORDER,
            line_width=0.6,
        )
    return draw_x, draw_y, draw_w, draw_h


def add_missing_placeholder(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    title: str,
    detail: str,
):
    add_rect(slide, x, y, w, h, fill=LIGHT, line=BORDER, line_width=0.9, radius=True)
    icon_x = x + w / 2 - 0.72
    icon_y = y + h / 2 - 0.56
    add_rect(slide, icon_x, icon_y, 0.52, 0.36, fill=WHITE, line=BORDER)
    add_rect(slide, icon_x + 0.92, icon_y + 0.18, 0.52, 0.36, fill=WHITE, line=BORDER)
    add_rect(slide, icon_x + 0.52, icon_y + 0.17, 0.4, 0.04, fill=BLUE, line=None)
    add_text(
        slide,
        title,
        x + 0.15,
        y + h / 2 + 0.02,
        w - 0.3,
        0.34,
        size=14,
        color=DARK,
        bold=True,
        align=PP_ALIGN.CENTER,
    )
    add_text(
        slide,
        detail,
        x + 0.24,
        y + h / 2 + 0.38,
        w - 0.48,
        0.58,
        size=10.5,
        color=GRAY,
        align=PP_ALIGN.CENTER,
    )


def add_image_card(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    label: str,
    relative_path: str,
    caption: str | None = None,
    crop: tuple[int, int, int, int] | None = None,
    allow_missing: bool = False,
    placeholder_detail: str = "",
):
    add_card(slide, x, y, w, h)
    add_text(
        slide,
        label,
        x + 0.14,
        y + 0.12,
        w - 0.28,
        0.27,
        size=10.5,
        color=GRAY,
        bold=True,
    )
    caption_h = 0.42 if caption else 0.0
    image_x, image_y = x + 0.12, y + 0.46
    image_w = w - 0.24
    image_h = h - 0.58 - caption_h
    path = resolve_asset(relative_path)
    if path:
        add_picture_fit(
            slide,
            path,
            image_x,
            image_y,
            image_w,
            image_h,
            crop=crop,
            border=True,
        )
    elif allow_missing:
        add_missing_placeholder(
            slide,
            image_x,
            image_y,
            image_w,
            image_h,
            title="截图待补",
            detail=placeholder_detail or relative_path,
        )
    else:
        raise FileNotFoundError(f"缺少截图：{relative_path}")
    if caption:
        add_text(
            slide,
            caption,
            x + 0.14,
            y + h - 0.38,
            w - 0.28,
            0.24,
            size=10.5,
            color=GRAY,
        )


def add_figure_card(
    slide,
    x: float,
    y: float,
    w: float,
    h: float,
    *,
    label: str,
    filename: str,
    allow_missing: bool,
):
    add_card(slide, x, y, w, h)
    add_text(
        slide,
        label,
        x + 0.15,
        y + 0.13,
        w - 0.3,
        0.28,
        size=10.5,
        color=GRAY,
        bold=True,
    )
    path = DIAGRAM_DIR / filename
    if path.exists():
        add_picture_fit(
            slide,
            path,
            x + 0.13,
            y + 0.48,
            w - 0.26,
            h - 0.62,
            border=False,
        )
    elif allow_missing:
        add_missing_placeholder(
            slide,
            x + 0.13,
            y + 0.48,
            w - 0.26,
            h - 0.62,
            title="结构图待渲染",
            detail=f"docs/结项/diagrams/{filename}",
        )
    else:
        raise FileNotFoundError(
            f"缺少图表：{path}；可加 --allow-missing-diagrams 先做版式自测"
        )


def add_numbered_step(slide, number: str, title: str, body: str, x, y, w):
    add_rect(slide, x, y, 0.34, 0.34, fill=BLUE, line=None, radius=True)
    add_text(
        slide,
        number,
        x,
        y,
        w=0.34,
        h=0.34,
        size=11,
        color=WHITE,
        bold=True,
        align=PP_ALIGN.CENTER,
        valign=MSO_ANCHOR.MIDDLE,
    )
    add_text(
        slide,
        title,
        x + 0.46,
        y - 0.02,
        w - 0.46,
        0.27,
        size=13,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        body,
        x + 0.46,
        y + 0.28,
        w - 0.46,
        0.43,
        size=12,
        color=GRAY,
        line_spacing=1.08,
    )


def build_cover(prs: Presentation, allow_missing: bool) -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background.fill
    bg.solid()
    bg.fore_color.rgb = rgb(WHITE)
    add_rule(slide, 0, 0, SLIDE_W, color=BLUE, height=0.12)
    add_rule(slide, MARGIN, 0.58, 2.55, color=TEAL, height=0.045)
    add_text(
        slide,
        "SOFTWARE ENGINEERING · FINAL REVIEW",
        MARGIN,
        0.78,
        6.8,
        0.3,
        size=11.5,
        color=GRAY,
        bold=True,
    )
    add_text(
        slide,
        "问途 AskWay",
        0.82,
        1.78,
        7.7,
        0.82,
        size=48,
        color=BLUE,
        bold=True,
    )
    add_text(
        slide,
        "商讨式 AI 导游系统",
        0.82,
        2.67,
        7.5,
        0.55,
        size=28,
        color=CHARCOAL,
        bold=True,
    )
    add_text(
        slide,
        "软件工程期末项目总结",
        0.82,
        3.26,
        7.5,
        0.42,
        size=18,
        color=GRAY,
    )
    add_text(
        slide,
        "从一句“想去哪里”，到一条可解释、可核验、可跨端执行的珠海一日路线。",
        0.82,
        3.88,
        7.3,
        0.65,
        size=14,
        color=GRAY,
        line_spacing=1.2,
    )

    members = [
        ("王子畅", "202411079889"),
        ("张育华", "202411109075"),
        ("张晓斌", "202411079424"),
        ("马乐泉", "202311079217"),
        ("滕鸿", "202411079601"),
    ]
    start_x = 0.82
    member_w = 1.55
    gap = 0.08
    for index, (name, student_id) in enumerate(members):
        x = start_x + index * (member_w + gap)
        add_rule(slide, x, 4.88, member_w - 0.08, color=BORDER)
        add_text(
            slide,
            name,
            x,
            4.98,
            member_w - 0.08,
            0.28,
            size=13.5,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            student_id,
            x,
            5.27,
            member_w - 0.08,
            0.24,
            size=10.5,
            color=GRAY,
        )

    add_card(slide, 9.12, 1.6, 3.42, 4.55, fill=LIGHT, border=BORDER)
    add_text(
        slide,
        "一条路线，四个关键动作",
        9.46,
        1.92,
        2.74,
        0.34,
        size=15,
        color=DARK,
        bold=True,
    )
    flow = [
        ("01", "商讨", "把日期、时间、预算与偏好说清"),
        ("02", "生成", "规则优先，模型负责理解与表达"),
        ("03", "校验", "硬约束独立复核，未知事实保留"),
        ("04", "执行", "版本同步，离线继续，到点讲解"),
    ]
    for index, (num, title, body) in enumerate(flow):
        y = 2.57 + index * 0.78
        add_text(
            slide,
            num,
            9.46,
            y,
            0.42,
            0.28,
            size=11,
            color=TEAL,
            bold=True,
        )
        add_text(
            slide,
            title,
            9.90,
            y - 0.02,
            0.75,
            0.28,
            size=14,
            color=BLUE,
            bold=True,
        )
        add_text(
            slide,
            body,
            10.67,
            y - 0.01,
            1.48,
            0.62,
            size=12,
            color=GRAY,
            line_spacing=1.05,
        )
        if index < 3:
            add_rule(slide, 9.46, y + 0.58, 2.68, color=BORDER)

    add_text(
        slide,
        "北京师范大学珠海校区",
        0.82,
        6.18,
        5.2,
        0.3,
        size=13,
        color=CHARCOAL,
        bold=True,
    )
    add_text(
        slide,
        "2026年12月",
        0.82,
        6.50,
        4.0,
        0.28,
        size=12,
        color=GRAY,
    )
    add_page(slide, 1)


def build_overview(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "目录与版本演进总览")
    add_text(
        slide,
        "四段连续演进：从课程起步，到可验收的产品体验",
        MARGIN,
        1.25,
        7.1,
        0.32,
        size=13,
        color=GRAY,
    )
    axis_x = 2.30
    add_rule(slide, axis_x, 1.88, 0.024, color=BORDER, height=3.95)
    milestones = [
        ("0.2.0", "课程起步", "确定选题、范围与基础端到端闭环"),
        ("0.3.x", "体验成型", "账号、条件、规划、保存与移动执行"),
        ("0.4.x", "G1–G5", "路线点、沿途 POI、提醒与字号主题"),
        ("0.5.0", "产品体验", "五入口、社区治理、Windows 与 CI"),
    ]
    for index, (version, stage, body) in enumerate(milestones):
        y = 1.97 + index * 1.02
        add_rect(
            slide,
            axis_x - 0.075,
            y + 0.08,
            0.17,
            0.17,
            fill=BLUE if index < 3 else TEAL,
            line=WHITE,
            line_width=1.3,
        )
        add_text(
            slide,
            version,
            0.62,
            y,
            1.45,
            0.32,
            size=17,
            color=BLUE if index < 3 else TEAL,
            bold=True,
            align=PP_ALIGN.RIGHT,
        )
        add_text(
            slide,
            stage,
            2.62,
            y - 0.03,
            1.05,
            0.3,
            size=12.5,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            body,
            3.74,
            y - 0.02,
            3.97,
            0.46,
            size=12.5,
            color=GRAY,
        )
    add_card(slide, 0.61, 6.05, 7.08, 0.57, fill=LIGHT, border=BORDER)
    add_text(
        slide,
        "版本主线：把“能演示”持续打磨为“可解释、可回归、可交付”。",
        0.83,
        6.17,
        6.64,
        0.28,
        size=12,
        color=CHARCOAL,
        bold=True,
    )

    add_text(
        slide,
        "本次汇报的四个板块",
        8.20,
        1.25,
        4.55,
        0.3,
        size=13,
        color=GRAY,
    )
    sections = [
        ("01", "需求与架构", "03–06", "痛点、PRS、架构、模块与数据"),
        ("02", "五大功能模块", "07–11", "入口、规划、设点、版本、治理"),
        ("03", "工程对策与体验", "12–13", "降级、合规、一致性、可用性"),
        ("04", "验收与项目复盘", "14–16", "真实数字、分工、局限与展望"),
    ]
    for index, (num, title, pages, body) in enumerate(sections):
        y = 1.70 + index * 1.20
        add_card(slide, 8.20, y, 4.55, 1.02)
        add_text(
            slide,
            num,
            8.42,
            y + 0.18,
            0.46,
            0.3,
            size=13,
            color=TEAL,
            bold=True,
        )
        add_text(
            slide,
            title,
            8.92,
            y + 0.14,
            2.25,
            0.32,
            size=14,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            body,
            8.92,
            y + 0.51,
            3.12,
            0.34,
            size=12,
            color=GRAY,
        )
        add_text(
            slide,
            pages,
            12.03,
            y + 0.22,
            0.58,
            0.32,
            size=10.2,
            color=BLUE,
            bold=True,
            align=PP_ALIGN.RIGHT,
        )
    add_page(slide, 2)


def build_background(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "项目背景、核心痛点与定位")
    add_text(
        slide,
        "珠海一日游：信息很多，难在把偏好变成一条能执行的路线",
        MARGIN,
        1.24,
        12.2,
        0.34,
        size=13,
        color=GRAY,
    )
    add_text(
        slide,
        "真实场景里的三个断点",
        MARGIN,
        1.72,
        6.0,
        0.3,
        size=12.5,
        color=BLUE,
        bold=True,
    )
    pains = [
        ("信息分散", "攻略散落在多个平台，取舍依靠反复手动整理"),
        ("约束冲突", "时间、预算、步行与必去常常彼此冲突"),
        ("事实失真", "未知费用或开放状态容易在转述中被当成确认"),
    ]
    for index, (title, body) in enumerate(pains):
        y = 2.08 + index * 1.12
        add_card(slide, MARGIN, y, 5.92, 0.93)
        add_text(
            slide,
            title,
            MARGIN + 0.18,
            y + 0.17,
            1.24,
            0.28,
            size=13,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 1.48,
            y + 0.15,
            4.23,
            0.52,
            size=12,
            color=GRAY,
        )

    add_text(
        slide,
        "问途的定位",
        6.72,
        1.72,
        6.0,
        0.3,
        size=12.5,
        color=TEAL,
        bold=True,
    )
    add_card(slide, 6.72, 2.08, 6.12, 1.25, fill=BLUE_TINT, border=BORDER)
    add_text(
        slide,
        "不是替用户“拍板”，而是把取舍、代价与未知说清楚",
        6.94,
        2.27,
        5.68,
        0.34,
        size=15,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        "商讨条件 → 生成方案 → 独立校验 → 跨端执行",
        6.94,
        2.78,
        5.68,
        0.28,
        size=12.5,
        color=BLUE,
        bold=True,
    )

    add_text(
        slide,
        "四条不可跨越的核验边界",
        6.72,
        3.55,
        6.0,
        0.28,
        size=12.5,
        color=GRAY,
        bold=True,
    )
    boundaries = [
        "CONFIRMED 是用户选定，不等于现场事实全核验",
        "未知事实不能写成免费或已确认",
        "高德几何不落库，在线参考与保存基准分离",
        "无 Key 时规则与本地估算明确降级",
    ]
    for index, text in enumerate(boundaries):
        x = 6.72 + (index % 2) * 3.10
        y = 3.92 + (index // 2) * 0.86
        add_card(slide, x, y, 2.94, 0.72, fill=LIGHT, border=BORDER)
        add_text(
            slide,
            text,
            x + 0.14,
            y + 0.09,
            2.66,
            0.56,
            size=12,
            color=CHARCOAL,
            line_spacing=1.07,
        )

    add_text(
        slide,
        "四端协同形态",
        MARGIN,
        5.75,
        2.2,
        0.3,
        size=12.5,
        color=DARK,
        bold=True,
    )
    ends = [
        ("Web", "商讨与规划"),
        ("Windows", "局域网连接"),
        ("Android", "执行与讲解"),
        ("Node 后端", "统一服务与数据"),
    ]
    for index, (name, role) in enumerate(ends):
        x = 1.86 + index * 2.80
        add_card(slide, x, 5.72, 2.53, 0.70, fill=WHITE, border=BORDER)
        add_text(
            slide,
            name,
            x + 0.16,
            5.84,
            1.00,
            0.26,
            size=12,
            color=BLUE,
            bold=True,
        )
        add_text(
            slide,
            role,
            x + 1.15,
            5.85,
            1.18,
            0.26,
            size=11,
            color=GRAY,
        )
    add_page(slide, 3)


def build_requirements(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "需求规格与迭代增量")
    add_text(
        slide,
        "PRS V1.2 · 5 组 16 项 P0\nAC01–AC16",
        MARGIN,
        1.25,
        4.18,
        0.64,
        size=15,
        color=BLUE,
        bold=True,
        line_spacing=1.02,
    )
    add_text(
        slide,
        "需求先收敛“必须做对什么”，再用 0.5.0 增量补齐产品体验。",
        MARGIN,
        1.93,
        4.0,
        0.46,
        size=12,
        color=GRAY,
        line_spacing=1.1,
    )
    groups = [
        ("商讨规划", "FR01–FR04", "4"),
        ("地点与路线", "FR05/06/09/10", "4"),
        ("保存与账号连接", "FR07–FR08", "2"),
        ("移动端游览", "FR11–FR15", "5"),
        ("语音资源", "FR16", "1"),
    ]
    for index, (title, codes, count) in enumerate(groups):
        y = 2.48 + index * 0.52
        add_rect(
            slide,
            MARGIN,
            y + 0.08,
            0.07,
            0.28,
            fill=TEAL if index == 4 else BLUE,
            line=None,
        )
        add_text(
            slide,
            title,
            MARGIN + 0.18,
            y,
            1.42,
            0.32,
            size=12.5,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            codes,
            MARGIN + 1.63,
            y + 0.01,
            1.48,
            0.30,
            size=10.8,
            color=GRAY,
        )
        add_text(
            slide,
            count,
            3.77,
            y,
            0.42,
            0.30,
            size=12.5,
            color=BLUE,
            bold=True,
            align=PP_ALIGN.RIGHT,
        )

    add_card(slide, MARGIN, 5.17, 3.98, 1.26, fill=LIGHT, border=BORDER)
    add_text(
        slide,
        "0.5.0 增量能力",
        MARGIN + 0.17,
        5.30,
        3.54,
        0.27,
        size=12,
        color=TEAL,
        bold=True,
    )
    add_text(
        slide,
        "发现精选 · 社区互动 · 管理员审核\nWindows 客户端 · 跨端版本一致",
        MARGIN + 0.17,
        5.61,
        3.58,
        0.64,
        size=12,
        color=CHARCOAL,
        line_spacing=1.12,
    )
    add_figure_card(
        slide,
        4.77,
        1.25,
        8.06,
        5.55,
        label="图 2-1 · 总体用例与角色边界",
        filename="fig2_1_use_case.png",
        allow_missing=allow_missing,
    )
    add_page(slide, 4)


def build_architecture(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "系统总体技术架构与部署")
    add_text(
        slide,
        "四端形态，一套局域网 Node 服务；所有降级都在界面说清楚。",
        MARGIN,
        1.24,
        4.28,
        0.52,
        size=12.5,
        color=GRAY,
        line_spacing=1.1,
    )
    cards = [
        ("统一后端", "Node 22 + Express + SQLite\nWeb、Desktop、Android 共用 /api"),
        ("双降级", "模型不可用 → 规则引擎\n地图不可用 → 本地估算"),
        ("数据边界", "高德几何与供应商字段不落库\n只保存自有估算与确认事实"),
        ("部署入口", "API :3000 · Web :5173\nDesktop 本地随机端口代理"),
    ]
    for index, (title, body) in enumerate(cards):
        y = 1.88 + index * 1.03
        add_card(slide, MARGIN, y, 4.22, 0.90)
        add_text(
            slide,
            title,
            MARGIN + 0.17,
            y + 0.12,
            1.08,
            0.28,
            size=12.5,
            color=BLUE if index < 3 else TEAL,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 1.26,
            y + 0.10,
            2.76,
            0.72,
            size=12,
            color=CHARCOAL,
            line_spacing=1.03,
        )
    add_card(slide, MARGIN, 5.98, 4.22, 0.66, fill=WARM_TINT, border=BORDER)
    add_text(
        slide,
        "未知不能当已确认或免费；降级来源须标明。",
        MARGIN + 0.15,
        6.08,
        3.92,
        0.44,
        size=12,
        color=WARM,
        bold=True,
        line_spacing=1.04,
    )
    add_figure_card(
        slide,
        4.96,
        1.25,
        7.87,
        5.55,
        label="图 3-2 · 技术架构与部署边界",
        filename="fig3_2_architecture.png",
        allow_missing=allow_missing,
    )
    add_page(slide, 5)


def build_modules(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "功能模块划分与 24 表双域数据库设计")
    add_figure_card(
        slide,
        MARGIN,
        1.25,
        7.48,
        5.55,
        label="图 3-1 · 11 个后端模块与三端入口",
        filename="fig3_1_modules.png",
        allow_missing=allow_missing,
    )
    add_card(slide, 8.17, 1.25, 4.66, 1.40, fill=BLUE_TINT, border=BORDER)
    add_text(
        slide,
        "24",
        8.39,
        1.42,
        0.72,
        0.58,
        size=32,
        color=BLUE,
        bold=True,
    )
    add_text(
        slide,
        "张服务端 SQLite 表",
        9.12,
        1.49,
        2.45,
        0.28,
        size=12,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        "核心域 13 表 + 体验治理域 11 表",
        9.12,
        1.83,
        3.43,
        0.28,
        size=12,
        color=GRAY,
    )
    add_text(
        slide,
        "Android Room 3 表：缓存、版本选择、逐修订进度",
        8.39,
        2.14,
        4.18,
        0.30,
        size=12,
        color=TEAL,
        bold=True,
    )

    add_text(
        slide,
        "后端 11 模块",
        8.17,
        2.83,
        3.0,
        0.28,
        size=12.5,
        color=DARK,
        bold=True,
    )
    modules = [
        ("auth", "认证与账号"),
        ("condition", "条件状态"),
        ("content", "景点内容"),
        ("dialog", "对话抽取"),
        ("experience", "体验治理"),
        ("map", "地图适配"),
        ("model", "模型能力"),
        ("planner", "方案规划"),
        ("planning", "旅程草稿"),
        ("tripplan", "行程版本"),
        ("validator", "独立校验"),
    ]
    for index, (module, desc) in enumerate(modules):
        y = 3.17 + index * 0.27
        add_text(
            slide,
            module,
            8.20,
            y,
            1.23,
            0.24,
            size=12,
            color=BLUE if module not in {"model", "validator"} else TEAL,
            bold=True,
        )
        add_text(
            slide,
            desc,
            9.48,
            y,
            1.55,
            0.24,
            size=12,
            color=CHARCOAL,
        )
        if index < len(modules) - 1:
            add_rule(slide, 8.20, y + 0.245, 3.94, color=BORDER, height=0.008)
    add_text(
        slide,
        "model 与 validator 是内部能力，不单独挂载 HTTP 路由。",
        8.20,
        6.25,
        4.45,
        0.35,
        size=12,
        color=GRAY,
    )
    add_page(slide, 6)


def build_entry(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "模块一：多端统一入口、账号限权与 Windows 客户端")
    add_text(
        slide,
        "同一账号与服务作用域，贯穿 Web、Windows 与 Android。",
        MARGIN,
        1.24,
        3.95,
        0.54,
        size=12,
        color=GRAY,
        line_spacing=1.1,
    )
    entries = ["发现", "社区", "问途", "行程", "我的"]
    for index, entry in enumerate(entries):
        add_chip(
            slide,
            entry,
            MARGIN + index * 0.76,
            1.87,
            0.68,
            0.32,
            fill=BLUE_TINT,
            color=BLUE,
            size=10.8,
        )
    add_text(
        slide,
        "桌面顶部导航 · 窄屏底部导航 · /admin 受保护",
        MARGIN,
        2.27,
        3.96,
        0.30,
        size=11.5,
        color=GRAY,
    )
    mechanism = [
        ("账号限权", "每次请求校验；资源按账号隔离"),
        ("Electron 沙箱", "contextIsolation；本地随机端口代理"),
        ("按服务 partition", "不同服务隔离登录缓存；无业务库"),
    ]
    for index, (title, body) in enumerate(mechanism):
        y = 2.80 + index * 1.04
        add_card(slide, MARGIN, y, 3.96, 0.94)
        add_text(
            slide,
            title,
            MARGIN + 0.16,
            y + 0.14,
            1.30,
            0.27,
            size=11.8,
            color=BLUE,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 1.45,
            y + 0.38,
            2.33,
            0.50,
            size=12,
            color=CHARCOAL,
            line_spacing=1.03,
        )
    add_text(
        slide,
        "Windows 客户端只做连接与展示，业务状态仍由服务端保存。",
        MARGIN,
        6.08,
        3.93,
        0.52,
        size=12,
        color=GRAY,
    )
    add_image_card(
        slide,
        4.66,
        1.25,
        3.95,
        5.35,
        label="Windows · 连接服务电脑",
        relative_path="desktop/connection-window.png",
        caption="地址检查后记忆服务；未配置时先进入连接页",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        8.78,
        1.25,
        4.05,
        5.35,
        label="已安装 Windows · 我的旅行空间",
        relative_path="desktop/installed/installed-preferences.png",
        caption="服务已连接、深色大字；账号与偏好均有明确反馈",
        allow_missing=allow_missing,
    )
    add_page(slide, 7)


def build_planning(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "模块二：商讨式 AI 规划、硬约束校验与双降级")
    add_text(
        slide,
        "规则优先，模型负责理解与表达；最终方案必须通过独立校验。",
        MARGIN,
        1.23,
        3.24,
        0.72,
        size=12,
        color=GRAY,
        line_spacing=1.1,
    )
    steps = [
        ("自然语言", "抽取日期、预算、偏好与地点语义"),
        ("条件合并", "区分缺失、暂定、冲突与已确认"),
        ("候选规划", "有界候选排序与回溯，不无限试错"),
        ("独立校验", "Validator 重建完整行程并复核硬约束"),
        ("采用与撤销", "签名凭证保护调整，可重放且可恢复"),
    ]
    for index, (title, body) in enumerate(steps):
        y = 2.04 + index * 0.78
        add_rect(
            slide,
            MARGIN,
            y + 0.03,
            0.30,
            0.30,
            fill=BLUE if index < 4 else TEAL,
            line=None,
            radius=True,
        )
        add_text(
            slide,
            str(index + 1),
            MARGIN,
            y + 0.03,
            0.30,
            0.30,
            size=10.2,
            color=WHITE,
            bold=True,
            align=PP_ALIGN.CENTER,
            valign=MSO_ANCHOR.MIDDLE,
        )
        add_text(
            slide,
            title,
            MARGIN + 0.42,
            y - 0.02,
            2.70,
            0.28,
            size=12.5,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 0.42,
            y + 0.27,
            2.70,
            0.48,
            size=12,
            color=GRAY,
            line_spacing=1.03,
        )
    add_card(slide, MARGIN, 5.98, 3.24, 0.64, fill=LIGHT, border=BORDER)
    add_text(
        slide,
        "失败保留旧版；无解时说明代价。",
        MARGIN + 0.14,
        6.09,
        2.94,
        0.42,
        size=12,
        color=CHARCOAL,
        bold=True,
        line_spacing=1.04,
    )
    add_figure_card(
        slide,
        3.91,
        1.25,
        3.64,
        5.35,
        label="图 2-2 · 商讨规划与独立校验流程",
        filename="fig2_2_activity.png",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        7.76,
        1.25,
        5.07,
        5.35,
        label="Web · 规划工作台（顶部主视野裁切）",
        relative_path="browser/product/desktop-plan.png",
        crop=(0, 0, 1366, 1300),
        caption="保留“本地/待核实”提示；方案不是在线高德成功态",
        allow_missing=allow_missing,
    )
    add_page(slide, 8)


def build_route_stops(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "模块三：自由设点、路线编辑与三模式途经建议")
    numbers = [
        ("2–7", "有序路线锚点", "起点、途经点、终点可排序"),
        ("0–1440", "整数停留分钟", "0 分钟仅经过；超范围阻止"),
        ("3", "途经建议模式", "MANUAL / AUTO / MIXED 边界清晰"),
    ]
    for index, (num, title, body) in enumerate(numbers):
        y = 1.27 + index * 1.27
        add_card(slide, MARGIN, y, 3.10, 1.15, fill=LIGHT, border=BORDER)
        add_text(
            slide,
            num,
            MARGIN + 0.15,
            y + 0.17,
            1.05,
            0.42,
            size=18.5,
            color=BLUE if index < 2 else TEAL,
            bold=True,
        )
        add_text(
            slide,
            title,
            MARGIN + 1.24,
            y + 0.15,
            1.70,
            0.28,
            size=12,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 1.24,
            y + 0.48,
            1.70,
            0.60,
            size=12,
            color=GRAY,
            line_spacing=1.03,
        )
    add_card(slide, MARGIN, 5.13, 3.10, 1.32, fill=WHITE, border=BORDER)
    add_text(
        slide,
        "编辑先进入局部草稿，应用时才提交。",
        MARGIN + 0.15,
        5.30,
        2.78,
        0.28,
        size=12,
        color=CHARCOAL,
        bold=True,
    )
    add_text(
        slide,
        "库外点保存为用户事实，不伪造景点。",
        MARGIN + 0.15,
        5.65,
        2.75,
        0.58,
        size=12,
        color=GRAY,
        line_spacing=1.04,
    )

    add_image_card(
        slide,
        3.78,
        1.25,
        2.91,
        5.35,
        label="Android · 路线点预览",
        relative_path="device/screenshots/002-preview-reordered.png",
        caption="顺序、停留、前移/后移与移除",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        6.84,
        1.25,
        2.00,
        5.35,
        label="Web · 深色大字窄屏",
        relative_path="browser/product/mobile-dark-large.png",
        crop=(0, 0, 375, 1080),
        caption="五入口与条件确认",
        allow_missing=allow_missing,
    )
    add_card(slide, 9.01, 1.25, 3.82, 5.35)
    add_text(
        slide,
        "三模式做什么",
        9.20,
        1.43,
        3.40,
        0.28,
        size=12.5,
        color=DARK,
        bold=True,
    )
    modes = [
        ("MANUAL", "手动维护全部锚点与顺序"),
        ("AUTO", "在相邻锚点间建议 0–3 个途经点"),
        ("MIXED", "保留人工锚点，局部追加建议"),
    ]
    for index, (name, body) in enumerate(modes):
        y = 1.88 + index * 0.92
        add_text(
            slide,
            name,
            9.20,
            y,
            1.14,
            0.27,
            size=12,
            color=BLUE if index < 2 else TEAL,
            bold=True,
        )
        add_text(
            slide,
            body,
            9.20,
            y + 0.30,
            3.35,
            0.48,
            size=12,
            color=GRAY,
        )
        if index < 2:
            add_rule(slide, 9.20, y + 0.78, 3.38, color=BORDER)
    add_rule(slide, 9.20, 4.74, 3.38, color=BORDER)
    add_text(
        slide,
        "沿途 POI",
        9.20,
        4.94,
        1.38,
        0.28,
        size=12,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        "按走廊与类别建议；可加入或移除。",
        9.20,
        5.26,
        3.37,
        0.48,
        size=12,
        color=GRAY,
    )
    add_text(
        slide,
        "建议不替代确认，不静默改版本。",
        9.20,
        5.92,
        3.37,
        0.45,
        size=12,
        color=CHARCOAL,
        bold=True,
    )
    add_page(slide, 9)


def build_versions(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "模块四：行程版本管理、跨端同步与 Android 到点讲解")
    facts = [
        ("不可变版本", "V1 / V2 / V3 按旅行归组；保存幂等，逐修订保留"),
        ("作用域隔离", "服务器 + 账号隔离；切换账号不展示上一作用域"),
        ("离线执行", "Room 缓存快照与进度；在线参考不静默改执行基准"),
        ("到点防误触", "默认 300 m · 连续 3 次\n冷却 10 min"),
        ("讲解兜底", "预置音频优先；缺失则系统 TTS"),
    ]
    for index, (title, body) in enumerate(facts):
        y = 1.25 + index * 0.94
        add_rect(
            slide,
            MARGIN,
            y + 0.07,
            0.06,
            0.78,
            fill=TEAL if index >= 3 else BLUE,
            line=None,
        )
        add_text(
            slide,
            title,
            MARGIN + 0.16,
            y,
            1.05,
            0.29,
            size=12,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 0.16,
            y + 0.29,
            2.42,
            0.64,
            size=12,
            color=GRAY,
            line_spacing=1.02,
        )
    add_card(slide, MARGIN, 6.05, 2.64, 0.58, fill=LIGHT, border=BORDER)
    add_text(
        slide,
        "旧版进度可恢复；切换需确认。",
        MARGIN + 0.12,
        6.12,
        2.40,
        0.40,
        size=12,
        color=CHARCOAL,
        bold=True,
        line_spacing=1.02,
    )

    add_image_card(
        slide,
        3.45,
        1.25,
        3.79,
        5.35,
        label="Web 读取 App 保存的 V3",
        relative_path="cross-end/web-app-v3-count-fixed.png",
        crop=(0, 0, 1440, 1500),
        caption="20/40/30 停留一致；地图为本地自绘降级态",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        7.42,
        1.25,
        2.50,
        5.35,
        label="Android · 修订 2 正在游览",
        relative_path="device/screenshots/003-v2-active.png",
        caption="本机已保存 2 份安排",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        10.10,
        1.25,
        2.72,
        5.35,
        label="Android · 预置讲解播放",
        relative_path="device/screenshots/002-asset-audio-playing.png",
        caption="ZS-002.mp3 · 暂停/停止可用",
        allow_missing=allow_missing,
    )
    add_page(slide, 10)


def build_governance(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "模块五：发现精选、社区互动与管理员 CAS 审核")
    governance = [
        ("精选应用", "只替换路线点，需明确确认"),
        ("内容净化", "6 张 / 4 MiB；去元数据"),
        ("审核 CAS 防误发", "expectedUpdatedAt 精确匹配"),
        ("权限边界", "待审隔离；管理员逐请求鉴权"),
    ]
    for index, (title, body) in enumerate(governance):
        y = 1.25 + index * 1.16
        add_card(slide, MARGIN, y, 2.77, 1.02, fill=LIGHT if index % 2 == 0 else WHITE)
        add_text(
            slide,
            title,
            MARGIN + 0.14,
            y + 0.14,
            2.46,
            0.27,
            size=12,
            color=BLUE if index != 2 else TEAL,
            bold=True,
        )
        add_text(
            slide,
            body,
            MARGIN + 0.14,
            y + 0.45,
            2.42,
            0.52,
            size=12,
            color=GRAY,
            line_spacing=1.02,
        )
    add_text(
        slide,
        "内容默认不公开；发布前预览。",
        MARGIN,
        5.98,
        2.77,
        0.66,
        size=12,
        color=CHARCOAL,
        bold=True,
    )

    add_image_card(
        slide,
        3.42,
        1.25,
        3.55,
        5.35,
        label="Web · 发现精选",
        relative_path="browser/product/desktop-discover.png",
        caption="三篇珠海原创精选；主题筛选与收藏",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        7.12,
        1.25,
        3.55,
        5.35,
        label="Web · 内容管理",
        relative_path="browser/product/admin-editorial.png",
        caption="待审、评论、举报、精选与限号同屏",
        allow_missing=allow_missing,
    )
    add_image_card(
        slide,
        10.82,
        1.25,
        1.99,
        5.35,
        label="Android · 明确应用",
        relative_path="device/stage-b/screenshots/003-explicit-apply.png",
        caption="仅应用，不生成/保存",
        allow_missing=allow_missing,
    )
    add_page(slide, 11)


def build_challenges(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "关键技术难题与工程对策")
    add_text(
        slide,
        "四个贯穿全链路的工程对策：让系统“出错时可解释，修改后不越界”。",
        MARGIN,
        1.23,
        12.1,
        0.31,
        size=12.5,
        color=GRAY,
    )
    challenges = [
        (
            "01",
            "双降级与凭证",
            "模型失败切规则，地图失败切本地估算；所有来源显式标注。",
            "独立 Validator 复核硬约束；采用/撤销以签名凭证防重放。",
            "无 Key 仍可完成规划闭环",
        ),
        (
            "02",
            "高德数据合规",
            "高德几何与供应商字段不落库；在线参考与保存基准分离。",
            "只保留自有估算与用户已确认事实，不把估算写成在线结果。",
            "截图中的“本地/待核实”保留",
        ),
        (
            "03",
            "跨端一致与离线容错",
            "不可变 V1/V2/V3、幂等保存和保存回执，避免旧页覆盖。",
            "Room 按服务器+账号缓存；切换版本保留各自进度。",
            "MuMu 实走 V2→App、V3→Web",
        ),
        (
            "04",
            "审核 CAS 与隐私",
            "expectedUpdatedAt 精确匹配，防止误发布未读修改。",
            "6 图 / 4 MiB 上限、去元数据、待审属主隔离、默认零分享。",
            "管理员逐请求鉴权并留审计",
        ),
    ]
    for index, (num, title, problem, answer, evidence) in enumerate(challenges):
        x = MARGIN + (index % 2) * 6.28
        y = 1.70 + (index // 2) * 2.59
        add_card(slide, x, y, 6.15, 2.40)
        add_text(
            slide,
            num,
            x + 0.18,
            y + 0.16,
            0.40,
            0.27,
            size=11.2,
            color=TEAL,
            bold=True,
        )
        add_text(
            slide,
            title,
            x + 0.64,
            y + 0.13,
            4.90,
            0.31,
            size=15.2,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            "问题",
            x + 0.20,
            y + 0.66,
            0.45,
            0.24,
            size=9.8,
            color=WARM,
            bold=True,
        )
        add_text(
            slide,
            problem,
            x + 0.69,
            y + 0.63,
            5.19,
            0.58,
            size=12,
            color=CHARCOAL,
            line_spacing=1.02,
        )
        add_text(
            slide,
            "对策",
            x + 0.20,
            y + 1.26,
            0.45,
            0.24,
            size=9.8,
            color=TEAL,
            bold=True,
        )
        add_text(
            slide,
            answer,
            x + 0.69,
            y + 1.23,
            5.19,
            0.58,
            size=12,
            color=CHARCOAL,
            line_spacing=1.02,
        )
        add_chip(
            slide,
            evidence,
            x + 0.20,
            y + 1.90,
            4.88,
            0.30,
            fill=LIGHT,
            color=GRAY,
            size=9.6,
            bold=False,
        )
    add_page(slide, 12)


def build_ux(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "多端体验与可用性打磨")
    add_image_card(
        slide,
        MARGIN,
        1.25,
        5.20,
        3.56,
        label="图标 A · Android 自适应与单色审阅",
        relative_path="android/icon-a/icon-a-android-review.png",
        caption="A 形路径延续品牌；同一图形适配 Android 与 Windows",
        allow_missing=allow_missing,
    )
    add_card(slide, MARGIN, 5.00, 5.20, 1.58, fill=LIGHT, border=BORDER)
    add_text(
        slide,
        "视觉规范",
        MARGIN + 0.18,
        5.17,
        4.82,
        0.27,
        size=12,
        color=BLUE,
        bold=True,
    )
    add_text(
        slide,
        "主蓝 #185FA5 · 辅青 #0F6E56 · 深炭 #1E293B\n"
        "五密度 legacy · 自适应/单色图标 · Windows 七尺寸 ICO",
        MARGIN + 0.18,
        5.48,
        4.70,
        0.82,
        size=12,
        color=GRAY,
        line_spacing=1.06,
    )

    cards = [
        (
            "可读性",
            "三档字号 + 浅/深/系统主题；触控 ≥48 px。",
            BLUE,
        ),
        (
            "诚实反馈",
            "断网、拒绝定位、音频失败都说明下一步。",
            TEAL,
        ),
        (
            "不只靠颜色",
            "状态同时用文字与结构；动作不截断。",
            WARM,
        ),
    ]
    for index, (title, body, color) in enumerate(cards):
        y = 1.25 + index * 1.22
        add_card(slide, 5.92, y, 4.28, 1.06)
        add_rect(slide, 5.92, y, 0.08, 1.06, fill=color, line=None)
        add_text(
            slide,
            title,
            6.15,
            y + 0.14,
            0.92,
            0.27,
            size=12,
            color=color,
            bold=True,
        )
        add_text(
            slide,
            body,
            7.10,
            y + 0.12,
            2.86,
            0.78,
            size=12,
            color=CHARCOAL,
            line_spacing=1.02,
        )
    add_card(slide, 5.92, 5.00, 4.28, 1.58, fill=BLUE_TINT, border=BORDER)
    add_text(
        slide,
        "深色大字不是换了颜色，而是重新排布",
        6.13,
        5.18,
        3.85,
        0.30,
        size=12,
        color=BLUE,
        bold=True,
    )
    add_text(
        slide,
        "375 / 768 / 1440 宽度均可达；\n"
        "系统放大后关键控件仍可读。",
        6.13,
        5.55,
        3.83,
        0.85,
        size=12,
        color=GRAY,
        line_spacing=1.04,
    )
    add_image_card(
        slide,
        10.46,
        1.25,
        2.36,
        5.35,
        label="Android · 路线点详情",
        relative_path="device/stage-b/screenshots/004-route-points-detail.png",
        caption="停留、沿途提醒与播放器同屏",
        allow_missing=allow_missing,
    )
    add_page(slide, 13)


def build_testing(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "测试验收与跨端实测成果")
    add_card(slide, MARGIN, 1.25, 6.05, 4.58)
    add_text(
        slide,
        "PR #12 · 3 个 CI job 全部 SUCCESS",
        0.66,
        1.43,
        5.62,
        0.31,
        size=14,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        "Windows · Node 22.22.2 · 2026-12-13 合并",
        0.66,
        1.77,
        5.55,
        0.26,
        size=12,
        color=GRAY,
    )
    ci_rows = [
        ("Server", "477 / 477", "0 fail · 0 skipped（隔离 SQLite/HTTP）", BLUE),
        ("Web and desktop", "380 / 380 + 6 / 6", "14 个 Web 文件 · 构建成功", TEAL),
        ("Android", "45 XML + 504 / 504", "Gradle 成功 · 60 suites", BLUE),
    ]
    for index, (job, number, detail, color) in enumerate(ci_rows):
        y = 2.25 + index * 1.08
        add_rect(slide, 0.66, y, 0.07, 0.83, fill=color, line=None)
        add_text(
            slide,
            job,
            0.86,
            y + 0.01,
            1.45,
            0.27,
            size=12,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            number,
            2.35,
            y - 0.04,
            2.80,
            0.38,
            size=15.5,
            color=color,
            bold=True,
            align=PP_ALIGN.RIGHT,
        )
        add_text(
            slide,
            detail,
            0.86,
            y + 0.43,
            4.45,
            0.27,
            size=12,
            color=GRAY,
        )
        if index < 2:
            add_rule(slide, 0.86, y + 0.92, 4.92, color=BORDER)
    add_text(
        slide,
        "Android CI 只记录 Gradle 成功；504/60 suites 来自 004/005 证据。",
        0.66,
        5.55,
        5.44,
        0.28,
        size=12,
        color=GRAY,
    )

    add_card(slide, 6.73, 1.25, 6.11, 4.58)
    add_text(
        slide,
        "0.5.0 跨端实测",
        6.95,
        1.43,
        5.64,
        0.31,
        size=14,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        "真实 UI 证据与自动回归分列，不把不同口径相加。",
        6.95,
        1.77,
        5.60,
        0.26,
        size=12,
        color=GRAY,
    )
    tests = [
        ("Chromium", "32 项真实 UI", "注册、精选、生成保存、审核；0 pageError"),
        ("Electron", "13 项窗口/代理", "登录、三宽度、切服隔离；另有 6 代理单测"),
        ("MuMu 12", "V2/V3 实走", "App↔Web 回读、离线缓存、预置音频播放"),
        ("Windows 安装", "五项 UI 检查", "同版覆盖升级与正常卸载通过"),
    ]
    for index, (name, number, detail) in enumerate(tests):
        y = 2.22 + index * 0.86
        add_text(
            slide,
            name,
            6.95,
            y,
            1.38,
            0.27,
            size=12,
            color=TEAL if index < 2 else BLUE,
            bold=True,
        )
        add_text(
            slide,
            number,
            8.36,
            y,
            1.55,
            0.27,
            size=12,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            detail,
            6.95,
            y + 0.29,
            5.51,
            0.28,
            size=12,
            color=GRAY,
        )
        if index < 3:
            add_rule(slide, 6.95, y + 0.72, 5.48, color=BORDER)
    add_card(slide, MARGIN, 6.03, 12.39, 0.72, fill=WARM_TINT, border=BORDER)
    add_text(
        slide,
        "未执行边界：干净 Windows、物理 GPS/室外导航、release 真机安装；"
        "MuMu 与 local 估算不可替代。",
        0.66,
        6.19,
        11.94,
        0.34,
        size=12,
        color=WARM,
        bold=True,
    )
    add_page(slide, 14)


def build_team(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "项目过程管理与团队成员分工")
    add_text(
        slide,
        "5 人 · 约 16 周 · 以可运行版本和真实证据推进",
        MARGIN,
        1.24,
        7.6,
        0.30,
        size=12,
        color=GRAY,
    )
    x, y, w = MARGIN, 1.72, 7.93
    add_rect(slide, x, y, w, 0.46, fill=BLUE, line=None, radius=True)
    columns = [
        ("成员 / 学号", 0.18, 2.30),
        ("角色", 2.54, 1.25),
        ("主要职责", 3.91, 3.86),
    ]
    for label, offset, width in columns:
        add_text(
            slide,
            label,
            x + offset,
            y,
            width,
            0.46,
            size=12,
            color=WHITE,
            bold=True,
            valign=MSO_ANCHOR.MIDDLE,
        )
    members = [
        ("王子畅", "202411079889", "PM", "需求、原型、进度及文档汇总"),
        ("张育华", "202411109075", "技术经理", "后端接口、数据与技术协调"),
        ("张晓斌", "202411079424", "Android", "APP、定位与讲解播放"),
        ("马乐泉", "202311079217", "Web", "规划、地图与保存交互"),
        ("滕鸿", "202411079601", "Agent / 内容", "偏好状态、Agent 与景点资料"),
    ]
    for index, (name, student_id, role, duty) in enumerate(members):
        row_y = y + 0.46 + index * 0.82
        add_rect(
            slide,
            x,
            row_y,
            w,
            0.82,
            fill=WHITE if index % 2 == 0 else LIGHT,
            line=BORDER,
            line_width=0.5,
        )
        add_text(
            slide,
            name,
            x + 0.18,
            row_y + 0.10,
            1.15,
            0.27,
            size=12.2,
            color=DARK,
            bold=True,
        )
        add_text(
            slide,
            student_id,
            x + 0.18,
            row_y + 0.42,
            1.65,
            0.24,
            size=10.5,
            color=GRAY,
        )
        add_text(
            slide,
            role,
            x + 2.54,
            row_y + 0.21,
            1.25,
            0.37,
            size=12,
            color=BLUE,
            bold=True,
        )
        add_text(
            slide,
            duty,
            x + 3.91,
            row_y + 0.13,
            3.79,
            0.55,
            size=12,
            color=CHARCOAL,
            line_spacing=1.05,
        )

    add_text(
        slide,
        "协作规范",
        8.68,
        1.72,
        4.1,
        0.30,
        size=12.5,
        color=DARK,
        bold=True,
    )
    practices = [
        ("01", "PR 驱动", "范围变更与小步提交可追溯"),
        ("02", "CI 门禁", "Server / Web / Android 三 job"),
        ("03", "回归优先", "受影响范围先自动验证，再补 UI"),
        ("04", "交付核验", "SHA、LFS、安装与回退记录"),
    ]
    for index, (num, title, body) in enumerate(practices):
        y2 = 2.12 + index * 0.98
        add_text(
            slide,
            num,
            8.68,
            y2,
            0.38,
            0.27,
            size=10.5,
            color=TEAL,
            bold=True,
        )
        add_text(
            slide,
            title,
            9.13,
            y2 - 0.02,
            1.08,
            0.27,
            size=11.5,
            color=BLUE,
            bold=True,
        )
        add_text(
            slide,
            body,
            10.26,
            y2 - 0.02,
            2.52,
            0.55,
            size=12,
            color=GRAY,
            line_spacing=1.02,
        )
        if index < 3:
            add_rule(slide, 8.68, y2 + 0.76, 4.10, color=BORDER)
    add_card(slide, 8.68, 6.02, 4.11, 0.60, fill=BLUE_TINT, border=BORDER)
    add_text(
        slide,
        "成员共同承担实现与验证，关键改动交叉评审。",
        8.86,
        6.10,
        3.78,
        0.44,
        size=12,
        color=BLUE,
        bold=True,
        line_spacing=1.02,
    )
    add_page(slide, 15)


def build_summary(prs: Presentation, allow_missing: bool) -> None:
    slide = new_slide(prs, "总结、局限与未来展望")
    statements = [
        ("可商讨", "把模糊偏好收敛成可确认条件", BLUE),
        ("可核验", "来源、约束与未知边界", TEAL),
        ("可跨端", "Web 规划 · Android 执行\n离线可继续", BLUE),
    ]
    for index, (title, body, color) in enumerate(statements):
        x = MARGIN + index * 4.20
        add_card(slide, x, 1.25, 4.02, 1.15, fill=LIGHT, border=BORDER)
        add_rect(slide, x, 1.25, 0.08, 1.15, fill=color, line=None)
        add_text(
            slide,
            title,
            x + 0.24,
            1.43,
            1.10,
            0.30,
            size=14,
            color=color,
            bold=True,
        )
        add_text(
            slide,
            body,
            x + 1.42,
            1.43,
            2.36,
            0.65,
            size=12,
            color=CHARCOAL,
            line_spacing=1.02,
        )

    summary_columns = [
        (
            "核心成果",
            [
                "11 后端模块与 24 表双域数据设计",
                "16 项 P0 全链路闭环与五入口产品体验",
                "规则/模型、在线/本地双降级可解释",
                "不可变版本、跨端回读与离线执行",
            ],
            BLUE,
        ),
        (
            "已知限制",
            [
                "干净 Windows 安装与跨版本迁移未验",
                "物理 GPS、室外导航与其他机型未测",
                "release 真机安装、代码签名仍待补",
                "真实高德路况与现场开放/票价未核验",
            ],
            WARM,
        ),
        (
            "下一步",
            [
                "补齐干净环境与物理设备验收矩阵",
                "强化 HTTPS、备份与部署可运维性",
                "建立景点事实复核与内容更新机制",
                "在真实任务中验证规划价值与可用性",
            ],
            TEAL,
        ),
    ]
    for index, (title, items, color) in enumerate(summary_columns):
        x = MARGIN + index * 4.20
        add_card(slide, x, 2.68, 4.02, 3.10)
        add_text(
            slide,
            title,
            x + 0.20,
            2.86,
            3.56,
            0.30,
            size=13.5,
            color=color,
            bold=True,
        )
        add_paragraphs(
            slide,
            items,
            x + 0.20,
            3.28,
            3.56,
            2.20,
            size=12,
            color=CHARCOAL,
            bullet="•",
            bullet_color=color,
            line_spacing=1.12,
            space_after=8,
        )

    add_rule(slide, MARGIN, 6.02, 12.43, color=BORDER)
    add_text(
        slide,
        "感谢老师与评审同学的指导 · 欢迎提问",
        MARGIN,
        6.14,
        7.4,
        0.36,
        size=16,
        color=DARK,
        bold=True,
    )
    add_text(
        slide,
        "问途 AskWay · 2026年12月",
        9.40,
        6.19,
        3.48,
        0.30,
        size=12,
        color=GRAY,
        align=PP_ALIGN.RIGHT,
    )
    add_page(slide, 16)


def validate_deck(prs: Presentation) -> None:
    if len(prs.slides) != TOTAL_PAGES:
        raise ValueError(f"页数错误：{len(prs.slides)}，应为 {TOTAL_PAGES}")
    width_in = prs.slide_width / 914400
    height_in = prs.slide_height / 914400
    if abs(width_in - SLIDE_W) > 0.01 or abs(height_in - SLIDE_H) > 0.01:
        raise ValueError(f"页面尺寸错误：{width_in:.3f} × {height_in:.3f} in")
    for page_no, slide in enumerate(prs.slides, start=1):
        texts = []
        for shape in slide.shapes:
            if shape.left < 0 or shape.top < 0:
                raise ValueError(f"第 {page_no} 页存在越界图形")
            if shape.left + shape.width > prs.slide_width + 1000:
                raise ValueError(f"第 {page_no} 页存在横向越界图形")
            if shape.top + shape.height > prs.slide_height + 1000:
                raise ValueError(f"第 {page_no} 页存在纵向越界图形")
            if getattr(shape, "has_text_frame", False):
                texts.append(shape.text)
        if f"{page_no} / {TOTAL_PAGES}" not in texts:
            raise ValueError(f"第 {page_no} 页缺少页码页脚")


def build(allow_missing: bool) -> None:
    prs = Presentation()
    prs.slide_width = Inches(SLIDE_W)
    prs.slide_height = Inches(SLIDE_H)
    build_cover(prs, allow_missing)
    build_overview(prs, allow_missing)
    build_background(prs, allow_missing)
    build_requirements(prs, allow_missing)
    build_architecture(prs, allow_missing)
    build_modules(prs, allow_missing)
    build_entry(prs, allow_missing)
    build_planning(prs, allow_missing)
    build_route_stops(prs, allow_missing)
    build_versions(prs, allow_missing)
    build_governance(prs, allow_missing)
    build_challenges(prs, allow_missing)
    build_ux(prs, allow_missing)
    build_testing(prs, allow_missing)
    build_team(prs, allow_missing)
    build_summary(prs, allow_missing)
    validate_deck(prs)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(OUTPUT)
    diagram_paths = [
        DIAGRAM_DIR / "fig2_1_use_case.png",
        DIAGRAM_DIR / "fig3_2_architecture.png",
        DIAGRAM_DIR / "fig3_1_modules.png",
        DIAGRAM_DIR / "fig2_2_activity.png",
    ]
    available = sum(path.exists() for path in diagram_paths)
    print(f"已生成：{OUTPUT}")
    print(f"页数：{len(prs.slides)}；尺寸：{SLIDE_W:.3f} × {SLIDE_H:.3f} in")
    print(f"图表：{available}/4 使用真实文件；允许占位：{allow_missing}")


def main() -> int:
    parser = argparse.ArgumentParser(description="构建 16 页项目总结 PPT")
    parser.add_argument(
        "--allow-missing-diagrams",
        action="store_true",
        help="图表未齐时用明确占位框完成版式自测",
    )
    args = parser.parse_args()
    try:
        build(args.allow_missing_diagrams)
    except FileNotFoundError as error:
        print(f"构建失败：{error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
