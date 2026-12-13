#!/usr/bin/env python3
"""生成 AskWay 结项报告中的 6 张系统与架构设计图。

图中事实来自项目设计资料与当前源码：后端 11 个模块、SQLite 24 张表、
四端运行形态，以及外部地图/模型的无 Key 双降级边界。
"""

from __future__ import annotations

from html import escape
from pathlib import Path
import math
import subprocess


OUT_DIR = Path(__file__).resolve().parent

FONT = "Noto Sans CJK SC, sans-serif"
FORMAL_SIGNATURE = "问途 AskWay 0.5.0 系统设计"
COLORS = {
    "blue": "#185FA5",
    "blue_bg": "#EFF6FF",
    "green": "#0F6E56",
    "green_bg": "#ECFDF5",
    "amber": "#B45309",
    "amber_bg": "#FFFBEB",
    "ink": "#1E293B",
    "muted": "#475569",
    "border": "#CBD5E1",
    "group": "#F8FAFC",
    "white": "#FFFFFF",
    "line": "#94A3B8",
    "soft_blue": "#DBEAFE",
    "soft_green": "#D1FAE5",
    "soft_amber": "#FDE68A",
}

ARROW_COLORS = {
    "blue": COLORS["blue"],
    "green": COLORS["green"],
    "amber": COLORS["amber"],
    "slate": "#64748B",
    "muted": COLORS["muted"],
}


def tw(text: str, size: float) -> float:
    """按视觉宽度估算文本占用：中文字符约 1.05em，ASCII 约 0.6em。"""
    total = 0.0
    for ch in text:
        total += size * (1.05 if ord(ch) > 127 else 0.60)
    return total


def fit_size(text: str, size: float, max_width: float, min_size: float = 13) -> float:
    width = tw(text, size)
    if width <= max_width:
        return size
    return max(min_size, size * max_width / max(width, 1))


def wrap_text(text: str, size: float, max_width: float) -> list[str]:
    lines: list[str] = []
    for raw in text.split("\n"):
        if not raw:
            lines.append("")
            continue
        current = ""
        for ch in raw:
            candidate = current + ch
            if current and tw(candidate, size) > max_width:
                lines.append(current.rstrip())
                current = ch.lstrip()
            else:
                current = candidate
        if current:
            lines.append(current.rstrip())
    return lines


def text(
    x: float,
    y: float,
    value: str,
    size: float = 14,
    fill: str | None = None,
    weight: int | None = None,
    anchor: str | None = None,
    opacity: float | None = None,
    letter_spacing: float | None = None,
) -> str:
    attrs = [
        f'x="{x:.1f}"',
        f'y="{y:.1f}"',
        f'font-family="{FONT}"',
        f'font-size="{size:.1f}"',
        f'fill="{fill or COLORS["ink"]}"',
    ]
    if weight is not None:
        attrs.append(f'font-weight="{weight}"')
    if anchor:
        attrs.append(f'text-anchor="{anchor}"')
    if opacity is not None:
        attrs.append(f'opacity="{opacity:.2f}"')
    if letter_spacing is not None:
        attrs.append(f'letter-spacing="{letter_spacing:.1f}"')
    return f'<text {" ".join(attrs)}>{escape(value)}</text>'


def text_lines(
    x: float,
    y: float,
    lines: list[str],
    size: float = 14,
    fill: str | None = None,
    weight: int | None = None,
    line_height: float = 21,
    anchor: str | None = None,
) -> list[str]:
    return [
        text(x, y + index * line_height, line, size, fill, weight, anchor)
        for index, line in enumerate(lines)
    ]


def rect(
    x: float,
    y: float,
    w: float,
    h: float,
    fill: str = COLORS["white"],
    stroke: str = COLORS["border"],
    radius: float = 10,
    stroke_width: float = 1.3,
    dash: str | None = None,
    opacity: float | None = None,
) -> str:
    dash_attr = f' stroke-dasharray="{dash}"' if dash else ""
    opacity_attr = f' opacity="{opacity:.2f}"' if opacity is not None else ""
    return (
        f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" '
        f'rx="{radius:.1f}" fill="{fill}" stroke="{stroke}" '
        f'stroke-width="{stroke_width:.1f}"{dash_attr}{opacity_attr}/>'
    )


def line(
    x1: float,
    y1: float,
    x2: float,
    y2: float,
    stroke: str = COLORS["border"],
    width: float = 1.2,
    dash: str | None = None,
) -> str:
    dash_attr = f' stroke-dasharray="{dash}"' if dash else ""
    return (
        f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" '
        f'stroke="{stroke}" stroke-width="{width:.1f}"'
        f'{dash_attr} stroke-linecap="round"/>'
    )


def path(
    points: list[tuple[float, float]],
    stroke: str = COLORS["blue"],
    width: float = 1.8,
    dash: str | None = None,
    arrow: str | None = None,
    casing: bool = True,
) -> str:
    if len(points) < 2:
        return ""
    d = " ".join(
        (f"M {points[0][0]:.1f} {points[0][1]:.1f}" if i == 0 else f"L {x:.1f} {y:.1f}")
        for i, (x, y) in enumerate(points)
    )
    dash_attr = f' stroke-dasharray="{dash}"' if dash else ""
    marker = f' marker-end="url(#arrow-{arrow})"' if arrow else ""
    pieces: list[str] = []
    if casing:
        pieces.append(
            f'<path d="{d}" fill="none" stroke="#FFFFFF" stroke-width="{width + 4:.1f}" '
            f'stroke-linejoin="round" stroke-linecap="round"{dash_attr}/>'
        )
    pieces.append(
        f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{width:.1f}" '
        f'stroke-linejoin="round" stroke-linecap="round"{dash_attr}{marker}/>'
    )
    return "".join(pieces)


def circle(
    cx: float,
    cy: float,
    r: float,
    fill: str,
    stroke: str,
    width: float = 1.5,
) -> str:
    return (
        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r:.1f}" fill="{fill}" '
        f'stroke="{stroke}" stroke-width="{width:.1f}"/>'
    )


def diamond(
    cx: float,
    cy: float,
    w: float,
    h: float,
    fill: str = COLORS["amber_bg"],
    stroke: str = COLORS["amber"],
) -> str:
    points = (
        f"{cx:.1f},{cy - h / 2:.1f} {cx + w / 2:.1f},{cy:.1f} "
        f"{cx:.1f},{cy + h / 2:.1f} {cx - w / 2:.1f},{cy:.1f}"
    )
    return (
        f'<polygon points="{points}" fill="{fill}" stroke="{stroke}" '
        'stroke-width="1.5"/>'
    )


def pill(
    x: float,
    y: float,
    label: str,
    fill: str,
    stroke: str,
    fg: str | None = None,
    size: float = 13,
    pad: float = 10,
    height: float = 27,
    bold: bool = False,
) -> tuple[str, float]:
    w = tw(label, size) + pad * 2
    content = [
        rect(x, y, w, height, fill, stroke, height / 2, 1.1),
        text(
            x + w / 2,
            y + height / 2 + size * 0.36,
            label,
            size,
            fg or COLORS["ink"],
            600 if bold else None,
            "middle",
        ),
    ]
    return "".join(content), w


def edge_label(
    x: float,
    y: float,
    label: str,
    color: str | None = None,
    size: float = 13,
    anchor: str = "middle",
) -> str:
    w = tw(label, size) + 10
    left = x - w / 2 if anchor == "middle" else (x if anchor == "start" else x - w)
    return (
        rect(left, y - 10, w, 20, COLORS["white"], "none", 4, 0, opacity=0.94)
        + text(x, y + 4.5, label, size, color or COLORS["muted"], 600, anchor)
    )


def actor(
    cx: float,
    cy: float,
    name: str,
    role: str,
    color: str = COLORS["blue"],
) -> list[str]:
    elements = [
        circle(cx, cy, 12, COLORS["blue_bg"], color, 1.8),
        line(cx, cy + 12, cx, cy + 47, color, 1.8),
        line(cx - 20, cy + 26, cx + 20, cy + 26, color, 1.8),
        line(cx, cy + 47, cx - 18, cy + 72, color, 1.8),
        line(cx, cy + 47, cx + 18, cy + 72, color, 1.8),
    ]
    label_w = max(tw(name, 18), tw(role, 13)) + 24
    elements.extend(
        [
            text(cx, cy + 98, name, 18, COLORS["ink"], 700, "middle"),
            text(cx, cy + 119, role, 13, COLORS["muted"], None, "middle"),
            line(
                cx - label_w / 2,
                cy + 128,
                cx + label_w / 2,
                cy + 128,
                COLORS["border"],
                1,
            ),
        ]
    )
    return elements


def title_block(
    number: str,
    title: str,
    subtitle: str,
    width: float,
    *,
    right_note: str = FORMAL_SIGNATURE,
) -> list[str]:
    elements = [
        rect(58, 38, 8, 63, COLORS["blue"], "none", 4, 0),
        rect(82, 43, 116, 34, COLORS["blue_bg"], COLORS["soft_blue"], 17, 1),
        text(140, 66, number, 15, COLORS["blue"], 700, "middle"),
        text(218, 72, title, 31, COLORS["ink"], 700),
        text(218, 103, subtitle, 15, COLORS["muted"]),
        text(width - 60, 65, right_note, 14, COLORS["muted"], None, "end"),
        line(58, 127, width - 58, 127, COLORS["border"], 1),
    ]
    return elements


def legend_dot(
    x: float,
    y: float,
    label: str,
    fill: str,
    stroke: str,
    width: float | None = None,
) -> tuple[list[str], float]:
    w = width if width is not None else 18
    elements = [
        rect(x, y - 11, w, 16, fill, stroke, 4, 1),
        text(x + w + 9, y + 2, label, 13, COLORS["muted"]),
    ]
    return elements, w + 9 + tw(label, 13)


def group_box(
    x: float,
    y: float,
    w: float,
    h: float,
    label: str,
    *,
    accent: str = COLORS["blue"],
    fill: str = COLORS["group"],
) -> list[str]:
    return [
        rect(x, y, w, h, fill, COLORS["border"], 12, 1.2),
        rect(x, y, 5, 38, accent, "none", 3, 0),
        text(x + 18, y + 25, label, 15, accent, 700),
    ]


def section_note(
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    lines: list[str],
    *,
    accent: str = COLORS["amber"],
    fill: str = COLORS["amber_bg"],
) -> list[str]:
    elements = [
        rect(x, y, w, h, fill, accent, 10, 1.2),
        text(x + 16, y + 27, title, 15, accent, 700),
    ]
    yy = y + 51
    for item in lines:
        elements.append(circle(x + 20, yy - 4, 2.6, accent, accent, 0.5))
        elements.append(text(x + 31, yy, item, 13.5, COLORS["ink"]))
        yy += 24
    return elements


def svg_start(width: int, height: int, title: str, desc: str) -> list[str]:
    markers = []
    for name, color in ARROW_COLORS.items():
        markers.append(
            f'<marker id="arrow-{name}" viewBox="0 0 10 10" refX="9" refY="5" '
            'markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
            f'<path d="M 0 0 L 10 5 L 0 10 z" fill="{color}"/></marker>'
        )
    return [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" role="img" aria-labelledby="fig-title fig-desc">',
        f'<title id="fig-title">{escape(title)}</title>',
        f'<desc id="fig-desc">{escape(desc)}</desc>',
        "<defs>" + "".join(markers) + "</defs>",
        f'<rect width="{width}" height="{height}" fill="{COLORS["white"]}"/>',
    ]


def save_svg(name: str, width: int, height: int, elements: list[str], title: str) -> Path:
    out = OUT_DIR / name
    content = (
        "\n".join(svg_start(width, height, title, title) + elements + ["</svg>"])
        + "\n"
    )
    out.write_text(content, encoding="utf-8")
    return out


def render_png(svg_path: Path, width: int) -> Path:
    png_path = svg_path.with_suffix(".png")
    subprocess.run(
        [
            "/usr/bin/rsvg-convert",
            "--background-color",
            "#FFFFFF",
            "--width",
            str(width),
            "--output",
            str(png_path),
            str(svg_path),
        ],
        check=True,
    )
    return png_path


def use_case_svg() -> tuple[int, int, list[str]]:
    w, h = 1900, 1240
    elements = title_block(
        "图 2-1",
        "系统总体用例图",
        "四类角色 · V1.2 核心闭环与 0.5.0 产品体验扩展",
        w,
    )
    items: list[str] = []
    legend_elements, lw1 = legend_dot(62, 154, "V1.2 核心用例", COLORS["blue_bg"], COLORS["blue"])
    items.extend(legend_elements)
    legend_elements, lw2 = legend_dot(
        62 + lw1 + 26, 154, "0.5.0 扩展用例", COLORS["green_bg"], COLORS["green"]
    )
    items.extend(legend_elements)
    legend_elements, lw3 = legend_dot(
        62 + lw1 + lw2 + 52,
        154,
        "外部依赖降级边界",
        COLORS["amber_bg"],
        COLORS["amber"],
    )
    items.extend(legend_elements)
    elements.extend(items)

    elements.extend(
        [
            rect(300, 195, 1300, 935, COLORS["group"], COLORS["border"], 16, 1.4),
            rect(300, 195, 250, 42, COLORS["blue"], "none", 16, 0),
            rect(526, 195, 24, 42, COLORS["blue"], "none", 0, 0),
            text(324, 222, "AskWay 系统边界", 16, COLORS["white"], 700),
            rect(1372, 204, 200, 28, COLORS["white"], COLORS["soft_blue"], 14, 1),
            text(1472, 223, "统一局域网后端", 13, COLORS["blue"], 600, "middle"),
        ]
    )

    elements.extend(group_box(345, 230, 590, 455, "V1.2 核心闭环", accent=COLORS["blue"]))
    elements.extend(
        group_box(
            345,
            710,
            590,
            190,
            "0.5.0 · 移动规划与自由设点",
            accent=COLORS["green"],
            fill="#F7FCF9",
        )
    )
    elements.extend(
        group_box(
            980,
            230,
            580,
            330,
            "0.5.0 · 发现、社区与内容治理",
            accent=COLORS["green"],
            fill="#F7FCF9",
        )
    )
    elements.extend(
        group_box(
            980,
            590,
            580,
            200,
            "0.5.0 · 管理后台",
            accent=COLORS["green"],
            fill="#F7FCF9",
        )
    )

    core_cases = [
        "商讨并修订出行条件",
        "确认条件与硬约束",
        "生成并比较完整路线",
        "保存 / 读取行程版本",
        "到点讲解 / 执行打卡",
        "查看地图 / 定位降级提示",
    ]
    ext_cases = [
        "Android 商讨与离线执行",
        "自由设点 / 沿途 POI 提醒",
    ]
    right_cases = [
        "浏览发现精选 / 收藏",
        "应用精选项到规划",
        "发布社区图文 / 问答",
        "评论 / 点赞 / 举报",
    ]
    admin_cases = ["审核内容 / 处理举报", "编辑精选 / 限制账号"]

    case_boxes: dict[str, tuple[float, float, float, float]] = {}
    for index, label in enumerate(core_cases, start=1):
        x, y, cw, ch = 380, 280 + (index - 1) * 65, 520, 54
        case_boxes[f"C{index}"] = (x, y, cw, ch)
    for index, label in enumerate(ext_cases, start=7):
        x, y, cw, ch = 380, 765 + (index - 7) * 64, 520, 54
        case_boxes[f"C{index}"] = (x, y, cw, ch)
    for index, label in enumerate(right_cases, start=9):
        x, y, cw, ch = 1015, 280 + (index - 9) * 64, 510, 54
        case_boxes[f"C{index}"] = (x, y, cw, ch)
    for index, label in enumerate(admin_cases, start=13):
        x, y, cw, ch = 1015, 640 + (index - 13) * 64, 510, 54
        case_boxes[f"C{index}"] = (x, y, cw, ch)

    for key, (x, y, cw, ch) in case_boxes.items():
        num = int(key[1:])
        extension = num >= 7
        fill = COLORS["green_bg"] if extension else COLORS["blue_bg"]
        stroke = COLORS["green"] if extension else COLORS["blue"]
        tag = "0.5.0" if extension else "V1.2"
        tag_fill = COLORS["white"]
        elements.extend(
            [
                rect(x, y, cw, ch, fill, stroke, 10, 1.25),
                rect(x, y, 5, ch, stroke, "none", 3, 0),
                text(
                    x + 18,
                    y + ch / 2 + 5.5,
                    {
                        "C1": core_cases[0],
                        "C2": core_cases[1],
                        "C3": core_cases[2],
                        "C4": core_cases[3],
                        "C5": core_cases[4],
                        "C6": core_cases[5],
                        "C7": ext_cases[0],
                        "C8": ext_cases[1],
                        "C9": right_cases[0],
                        "C10": right_cases[1],
                        "C11": right_cases[2],
                        "C12": right_cases[3],
                        "C13": admin_cases[0],
                        "C14": admin_cases[1],
                    }[key],
                    15.5,
                    COLORS["ink"],
                    600,
                ),
            ]
        )
        tag_w = tw(tag, 13) + 16
        elements.extend(
            [
                rect(
                    x + cw - tag_w - 12,
                    y + 15,
                    tag_w,
                    24,
                    tag_fill,
                    stroke,
                    13,
                    1,
                ),
                text(
                    x + cw - tag_w / 2 - 12,
                    y + 31,
                    tag,
                    13,
                    stroke,
                    700,
                    "middle",
                ),
            ]
        )

    # 角色
    elements.extend(actor(145, 365, "规划者", "行前商讨与路线生成"))
    elements.extend(actor(145, 790, "游览者", "版本执行与现场讲解"))
    elements.extend(actor(1755, 365, "社区成员", "发现浏览与社区互动"))
    elements.extend(actor(1755, 735, "管理员", "内容审核与账号治理"))

    def case_y(key: str, offset: float = 0) -> float:
        x, y, _, ch = case_boxes[key]
        return y + ch / 2 + offset

    # 左侧关联总线：规划者与游览者分别走一条竖线，支线只进入对应用例。
    planner_bus = 318
    planner_targets = [
        ("C1", case_y("C1"), 0),
        ("C2", case_y("C2"), 0),
        ("C3", case_y("C3"), 0),
        ("C7", case_y("C7", -9), 0),
        ("C8", case_y("C8"), 0),
    ]
    py0 = min(item[1] for item in planner_targets)
    py1 = max(item[1] for item in planner_targets)
    elements.append(path([(185, 410), (planner_bus, 410)], "#64748B", 1.4, arrow=None))
    elements.append(path([(planner_bus, 410), (planner_bus, py0)], "#64748B", 1.4, arrow=None))
    elements.append(path([(planner_bus, py0), (planner_bus, py1)], "#64748B", 1.4, arrow=None))
    for _, ty, _ in planner_targets:
        elements.append(
            path(
                [(planner_bus, ty), (case_boxes["C1"][0], ty)],
                "#64748B",
                1.4,
                arrow="slate",
            )
        )

    visitor_bus = 334
    visitor_targets = [
        ("C4", case_y("C4"), 0),
        ("C5", case_y("C5"), 0),
        ("C6", case_y("C6"), 0),
        ("C7", case_y("C7", 9), 0),
    ]
    vy0 = min(item[1] for item in visitor_targets)
    vy1 = max(item[1] for item in visitor_targets)
    elements.append(path([(185, 825), (visitor_bus, 825)], "#64748B", 1.4, arrow=None))
    elements.append(path([(visitor_bus, 825), (visitor_bus, vy0)], "#64748B", 1.4, arrow=None))
    elements.append(path([(visitor_bus, vy0), (visitor_bus, vy1)], "#64748B", 1.4, arrow=None))
    for _, ty, _ in visitor_targets:
        elements.append(
            path(
                [(visitor_bus, ty), (case_boxes["C4"][0], ty)],
                "#64748B",
                1.4,
                arrow="slate",
            )
        )

    community_bus = 1632
    community_targets = ["C9", "C10", "C11", "C12"]
    cy0 = min(case_y(key) for key in community_targets)
    cy1 = max(case_y(key) for key in community_targets)
    elements.append(path([(1718, 390), (community_bus, 390)], "#64748B", 1.4, arrow=None))
    elements.append(path([(community_bus, 390), (community_bus, cy0)], "#64748B", 1.4, arrow=None))
    elements.append(path([(community_bus, cy0), (community_bus, cy1)], "#64748B", 1.4, arrow=None))
    for key in community_targets:
        ty = case_y(key)
        elements.append(
            path(
                [(community_bus, ty), (case_boxes[key][0] + case_boxes[key][2], ty)],
                "#64748B",
                1.4,
                arrow="slate",
            )
        )

    admin_bus = 1616
    admin_targets = ["C13", "C14"]
    ay0 = min(case_y(key) for key in admin_targets)
    ay1 = max(case_y(key) for key in admin_targets)
    elements.append(path([(1718, 748), (admin_bus, 748)], "#64748B", 1.4, arrow=None))
    elements.append(path([(admin_bus, 748), (admin_bus, ay0)], "#64748B", 1.4, arrow=None))
    elements.append(path([(admin_bus, ay0), (admin_bus, ay1)], "#64748B", 1.4, arrow=None))
    for key in admin_targets:
        ty = case_y(key)
        elements.append(
            path(
                [(admin_bus, ty), (case_boxes[key][0] + case_boxes[key][2], ty)],
                "#64748B",
                1.4,
                arrow="slate",
            )
        )

    elements.extend(
        section_note(
            345,
            950,
            1210,
            145,
            "外部依赖与无 Key 双降级",
            [
                "高德 Web API 不可用 → LocalMapProvider 使用自有景点数据估算；高德路线几何不落库。",
                "OpenAI 兼容 LLM 不可用 → RulesEngine 使用本地规则抽取；未知事实保持待核实，不当作免费或已确认。",
                "Web、Windows Desktop、Android 共用同一局域网后端账号与业务数据，不是三套独立后端。",
            ],
        )
    )
    elements.append(
        text(
            w - 58,
            1210,
            FORMAL_SIGNATURE,
            13,
            COLORS["muted"],
            None,
            "end",
        )
    )
    return w, h, elements


def activity_svg() -> tuple[int, int, list[str]]:
    w, h = 1900, 1600
    elements = title_block(
        "图 2-2",
        "核心商讨规划与硬约束校验活动图",
        "自然语言商讨 → 条件确认 → 路线生成 → 独立校验 → 采用与版本保存",
        w,
    )
    lane_y, lane_h = 180, 1350
    lanes = [
        (60, 390, "用户 / Web·Android", COLORS["blue_bg"], COLORS["blue"]),
        (450, 430, "服务端 · 商讨与条件", "#F7FAFF", COLORS["blue"]),
        (880, 460, "服务端 · 规划与路线", "#FAFCFB", COLORS["green"]),
        (1340, 500, "服务端 · 校验与版本", COLORS["green_bg"], COLORS["green"]),
    ]
    for index, (x, lane_w, label, fill, accent) in enumerate(lanes, start=1):
        elements.append(
            rect(x, lane_y, lane_w, lane_h, fill, COLORS["border"], 10, 1.2, opacity=0.62)
        )
        elements.append(
            rect(x, lane_y, lane_w, 52, COLORS["white"], "none", 10, 0, opacity=0.72)
        )
        elements.append(line(x, lane_y + 52, x + lane_w, lane_y + 52, COLORS["border"], 1))
        elements.append(
            text(x + 18, lane_y + 24, f"0{index}", 14, accent, 700, letter_spacing=1)
        )
        elements.append(text(x + 52, lane_y + 24, label, 15, accent, 700))

    # 节点
    n1 = (105, 320, 310, 82)
    n2 = (500, 320, 330, 105)
    n3 = (105, 470, 310, 92)
    n4 = (500, 590, 330, 95)
    n5 = (105, 590, 310, 95)
    n6 = (500, 730, 330, 75)
    n7 = (930, 600, 350, 135)
    n8 = (1400, 600, 380, 135)
    n9 = (930, 940, 350, 95)
    n10 = (1400, 1060, 380, 95)
    n11 = (1400, 1220, 380, 95)
    n12 = (105, 1280, 310, 90)

    def activity_box(
        box: tuple[float, float, float, float],
        title_line: str,
        lines: list[str],
        *,
        accent: str = COLORS["blue"],
        fill: str = COLORS["white"],
        note: str | None = None,
        note_color: str = COLORS["amber"],
    ) -> list[str]:
        x, y, bw, bh = box
        out = [
            rect(x, y, bw, bh, fill, accent, 9, 1.4),
            rect(x, y, 5, bh, accent, "none", 3, 0),
            text(x + 17, y + 27, title_line, 15.5, COLORS["ink"], 700),
        ]
        yy = y + 50
        for item in lines:
            out.append(text(x + 17, yy, item, 13.5, COLORS["muted"]))
            yy += 21
        if note:
            tag_w = tw(note, 13) + 18
            out.extend(
                [
                    rect(x + bw - tag_w - 12, y + bh - 31, tag_w, 22, COLORS["amber_bg"], note_color, 9, 1),
                    text(
                        x + bw - 12 - tag_w / 2,
                        y + bh - 16,
                        note,
                        13,
                        note_color,
                        700,
                        "middle",
                    ),
                ]
            )
        return out

    elements.extend(
        [
            circle(250, 275, 17, COLORS["white"], COLORS["blue"], 2),
            circle(250, 275, 7, COLORS["blue"], COLORS["blue"], 0.5),
            text(250, 314, "开始", 13, COLORS["muted"], None, "middle"),
        ]
    )
    elements.extend(
        activity_box(
            n1,
            "输入自然语言 / 字段编辑",
            ["提出日期、时间、预算、起终点", "路线点、必去/不去与交通方式"],
        )
    )
    elements.extend(
        activity_box(
            n2,
            "抽取 / 融合条件字段",
            ["LLM 候选 + 规则校正；字段级合并"],
            accent=COLORS["blue"],
            note="无 Key → RulesEngine",
        )
    )
    d1_cx, d1_cy = 665, 500
    elements.extend(
        [
            diamond(d1_cx, d1_cy, 240, 120),
            text(d1_cx, d1_cy - 5, "存在缺失", 14, COLORS["amber"], 700, "middle"),
            text(d1_cx, d1_cy + 16, "或字段冲突？", 14, COLORS["amber"], 700, "middle"),
        ]
    )
    elements.extend(
        activity_box(
            n3,
            "追问 / 字段级修订",
            ["聚焦缺失字段与冲突项", "保留已确认值，不覆盖未知事实"],
            accent=COLORS["amber"],
            fill=COLORS["amber_bg"],
        )
    )
    elements.extend(
        activity_box(
            n4,
            "形成 DRAFT 条件集",
            ["字段状态：MISSING/PENDING", "CONFIRMED/CONFLICT"],
        )
    )
    elements.extend(
        activity_box(
            n5,
            "用户确认（确认门禁）",
            ["明确采用当前字段与路线点", "确认后才进入可生成状态"],
        )
    )
    elements.extend(
        activity_box(
            n6,
            "CONFIRMED 条件集",
            ["条件快照绑定用户与旅行分组"],
            accent=COLORS["green"],
            fill=COLORS["green_bg"],
        )
    )
    elements.extend(
        activity_box(
            n7,
            "生成候选路线",
            ["已确认条件 + 自有景点目录", "有界候选 / 排序 / 回溯", "MapProvider 在线或本地估算"],
            accent=COLORS["green"],
            note="无 Key → LocalMapProvider",
        )
    )
    elements.extend(
        activity_box(
            n8,
            "独立 validator 硬校验",
            ["时间 · 预算 · 步行 · 开放", "禁宠 · 交通 · 必去 / 不去", "未知事实保留为“待核实”"],
            accent=COLORS["amber"],
            fill=COLORS["amber_bg"],
        )
    )
    d2_cx, d2_cy = 1590, 945
    elements.extend(
        [
            diamond(d2_cx, d2_cy, 280, 140),
            text(d2_cx, d2_cy - 6, "全部硬约束", 14, COLORS["amber"], 700, "middle"),
            text(d2_cx, d2_cy + 15, "通过？", 14, COLORS["amber"], 700, "middle"),
        ]
    )
    elements.extend(
        activity_box(
            n9,
            "解释冲突 / 给出建议",
            ["未通过项不可保存为可执行版本", "返回条件修订或重算预览"],
            accent=COLORS["amber"],
            fill=COLORS["amber_bg"],
        )
    )
    elements.extend(
        activity_box(
            n10,
            "预览 / 比较 / 采用 / 撤销",
            ["调整仅预览，用户明确采用才提交", "采用与撤销均使用签名凭证"],
            accent=COLORS["green"],
            fill=COLORS["green_bg"],
        )
    )
    elements.extend(
        activity_box(
            n11,
            "保存行程版本",
            ["复核凭证 + 幂等回执", "乐观锁 / 条件键防旧页面写入", "生成不可变版本与执行快照"],
            accent=COLORS["green"],
            fill=COLORS["green_bg"],
        )
    )
    elements.extend(
        activity_box(
            n12,
            "返回版本号与执行基准",
            ["Web / Android 读取同一版本", "离线仅恢复已下载核验资料"],
        )
    )
    elements.extend(
        [
            circle(260, 1445, 17, COLORS["white"], COLORS["blue"], 2),
            circle(260, 1445, 12, COLORS["blue"], COLORS["blue"], 1),
            text(260, 1477, "结束", 13, COLORS["muted"], None, "middle"),
        ]
    )

    # 主流程
    elements.append(
        path([(267, 275), (300, 275), (300, n1[1])], COLORS["blue"], 1.8, arrow="blue")
    )
    elements.append(path([(n1[0] + n1[2], 361), (n2[0], 361)], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(path([(665, n2[1] + n2[3]), (665, d1_cy - 60)], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(path([(d1_cx - 120, d1_cy), (n3[0] + n3[2], 500)], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(edge_label(475, 484, "是：缺项 / 冲突", COLORS["blue"]))
    elements.append(path([(260, n3[1]), (260, n1[1] + n1[3])], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(edge_label(292, 448, "完成修订", COLORS["muted"], 13, "start"))
    elements.append(path([(665, d1_cy + 60), (665, n4[1])], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(edge_label(695, 575, "否：字段齐备", COLORS["blue"], 13, "start"))
    elements.append(path([(n4[0], 637), (n5[0] + n5[2], 637)], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(
        path(
            [(n5[0] + n5[2], 637), (445, 637), (445, 667), (n6[0], 667)],
            COLORS["blue"],
            1.8,
            arrow="blue",
        )
    )
    elements.append(path([(n6[0] + n6[2], 667), (n7[0], 667)], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(edge_label(905, 650, "已确认", COLORS["blue"]))
    elements.append(path([(n7[0] + n7[2], 667), (n8[0], 667)], COLORS["green"], 1.8, arrow="green"))
    elements.append(path([(1590, n8[1] + n8[3]), (1590, d2_cy - 70)], COLORS["amber"], 1.8, arrow="amber"))
    elements.append(path([(d2_cx, d2_cy + 70), (1590, n10[1])], COLORS["green"], 1.8, arrow="green"))
    elements.append(edge_label(1624, 1038, "是", COLORS["green"], 13, "start"))
    elements.append(
        path(
            [(d2_cx - 140, d2_cy), (1305, d2_cy), (1305, 987), (n9[0] + n9[2], 987)],
            COLORS["amber"],
            1.8,
            arrow="amber",
        )
    )
    elements.append(edge_label(1364, 925, "否", COLORS["amber"], 13, "start"))
    elements.append(
        path(
            [(n9[0], 987), (440, 987), (440, 540), (n3[0] + n3[2], 540)],
            COLORS["amber"],
            1.8,
            arrow="amber",
        )
    )
    elements.append(edge_label(645, 966, "未通过：返回修订", COLORS["amber"]))
    elements.append(path([(1590, n10[1] + n10[3]), (1590, n11[1])], COLORS["green"], 1.8, arrow="green"))
    elements.append(
        path(
            [(n11[0], 1267), (430, 1267), (430, 1325), (n12[0] + n12[2], 1325)],
            COLORS["green"],
            1.8,
            arrow="green",
        )
    )
    elements.append(edge_label(880, 1248, "保存成功", COLORS["green"]))
    elements.append(path([(260, n12[1] + n12[3]), (260, 1428)], COLORS["blue"], 1.8, arrow="blue"))

    elements.extend(
        [
            rect(1380, 272, 420, 77, COLORS["amber_bg"], COLORS["amber"], 10, 1.2),
            text(1398, 298, "硬约束失败不得静默降级", 14.5, COLORS["amber"], 700),
            text(
                1398,
                324,
                "未知开放/费用/禁宠信息保持待核实，不当作通过或免费。",
                13.2,
                COLORS["ink"],
            ),
        ]
    )
    elements.append(
        text(
            w - 58,
            1570,
            FORMAL_SIGNATURE,
            13,
            COLORS["muted"],
            None,
            "end",
        )
    )
    return w, h, elements


def modules_svg() -> tuple[int, int, list[str]]:
    w, h = 1900, 1410
    elements = title_block(
        "图 3-1",
        "系统功能模块划分图",
        "三端共用同一 API；后端为模块化单体，model / validator 是内部能力层",
        w,
    )

    clients = [
        (
            70,
            "Web",
            COLORS["blue"],
            COLORS["blue_bg"],
            "React 18 + Vite 5 · 默认 5173",
            "/api → http://localhost:3000",
            "localStorage / sessionStorage 仅存会话与草稿",
        ),
        (
            680,
            "Windows Desktop",
            COLORS["blue"],
            COLORS["blue_bg"],
            "Electron 45 · NSIS 安装包",
            "127.0.0.1 随机端口本地 HTTP 代理",
            "按服务 URL 隔离 partition · 无独立业务 DB",
        ),
        (
            1290,
            "Android",
            COLORS["green"],
            COLORS["green_bg"],
            "Kotlin + Retrofit/OkHttp",
            "默认 10.0.2.2:3000 · Room v3 三表",
            "高德 SDK / 自绘降级 · 服务器+账号作用域",
        ),
    ]
    for x, name, accent, fill, line1, line2, line3 in clients:
        elements.extend(
            [
                rect(x, 184, 540, 145, fill, accent, 13, 1.3),
                rect(x, 184, 7, 145, accent, "none", 4, 0),
                text(x + 26, 218, name, 20, accent, 700),
                text(x + 26, 248, line1, 14, COLORS["ink"], 600),
                text(x + 26, 274, line2, 13.5, COLORS["muted"]),
                text(x + 26, 300, line3, 13.5, COLORS["muted"]),
            ]
        )

    # 访问端到统一 API 的汇流线。
    for cx in (340, 950, 1560):
        elements.append(path([(cx, 329), (cx, 371)], "#64748B", 1.5, arrow=None))
    elements.append(path([(340, 371), (1560, 371)], "#64748B", 1.5, arrow=None))
    elements.append(path([(950, 371), (950, 455)], COLORS["blue"], 1.8, arrow="blue"))
    elements.append(
        edge_label(950, 410, "统一 /api · Bearer JWT · { code, data, message }", COLORS["blue"])
    )

    elements.extend(
        [
            rect(55, 393, 1790, 932, COLORS["group"], COLORS["border"], 16, 1.4),
            rect(55, 393, 400, 43, COLORS["blue"], "none", 16, 0),
            rect(431, 393, 24, 43, COLORS["blue"], "none", 0, 0),
            text(78, 421, "模块化单体 Express · Node 22", 17, COLORS["white"], 700),
            text(1817, 421, "不拆微服务 · 单库事务 · 模块边界清晰", 13.5, COLORS["muted"], None, "end"),
            rect(95, 455, 1705, 57, COLORS["blue_bg"], COLORS["blue"], 10, 1.2),
            text(112, 482, "HTTP API 装配层", 15, COLORS["blue"], 700),
            text(
                1475,
                482,
                "app.ts 挂载 9 个业务路由 · 统一错误响应 / Request-Id",
                13.5,
                COLORS["muted"],
                None,
                "end",
            ),
        ]
    )

    modules = [
        ("auth", "认证与账号", "scrypt · JWT HS256 · 账号状态", "/api/auth"),
        ("condition", "条件状态机", "DRAFT/CONFIRMED · 合并/冲突/门禁", "/api/condition"),
        ("dialog", "商讨对话", "LLM/规则融合 · 消息持久化", "/api/dialog"),
        ("planner", "路线规划", "有界候选 · 排序/回溯 · 调整凭证", "/api/plan"),
        ("tripplan", "行程版本", "保存/读取 · 幂等/乐观锁/快照", "/api/trips"),
        ("planning", "草稿与旅行", "当前草稿 · 旅行归组 · 对话", "/api/planning"),
        ("map", "地图能力", "MapProvider · 在线/本地 · 沿途 POI", "/api/map"),
        ("content", "内容目录", "ATTRACTION · GUIDE_CONTENT", "/api/attractions"),
        ("experience", "发现与治理", "精选 · 社区 · 审核 · 账号限制", "/api/discover"),
    ]
    xs = [95, 680, 1265]
    ys = [545, 700, 855]
    for index, (name, cn_name, desc, prefix) in enumerate(modules):
        x = xs[index % 3]
        y = ys[index // 3]
        accent = COLORS["green"] if name in {"content", "experience"} else COLORS["blue"]
        elements.extend(
            [
                rect(x, y, 535, 118, COLORS["white"], COLORS["border"], 11, 1.2),
                rect(x, y, 6, 118, accent, "none", 3, 0),
                text(x + 20, y + 29, name, 18, accent, 700),
                text(x + 20 + tw(name, 18) + 12, y + 29, f"· {cn_name}", 14.5, COLORS["ink"], 600),
                text(x + 20, y + 57, desc, 13.3, COLORS["muted"]),
            ]
        )
        tag_w = tw(prefix, 13) + 18
        elements.extend(
            [
                rect(x + 535 - tag_w - 14, y + 82, tag_w, 23, COLORS["blue_bg"], COLORS["soft_blue"], 10, 1),
                text(
                    x + 535 - 14 - tag_w / 2,
                    y + 98,
                    prefix,
                    13,
                    COLORS["blue"],
                    600,
                    "middle",
                ),
            ]
        )

    # 内部能力层
    elements.extend(
        [
            rect(95, 1014, 1705, 126, COLORS["green_bg"], COLORS["green"], 12, 1.3),
            rect(95, 1014, 6, 126, COLORS["green"], "none", 3, 0),
            text(116, 1041, "内部能力层", 15.5, COLORS["green"], 700),
            text(
                116,
                1064,
                "被业务模块调用，不单独挂载 HTTP 路由",
                13.2,
                COLORS["muted"],
            ),
        ]
    )
    internal_cards = [
        (
            95,
            920,
            "model",
            "OpenAI 兼容 adapter · 降级链 · 进程内熔断",
            "供 dialog 调用；无独立 HTTP 端点",
        ),
        (
            1032,
            768,
            "validator",
            "完整行程独立硬约束 / 不确定性校验",
            "供 planner、tripplan 调用；无独立 HTTP 端点",
        ),
    ]
    for x, width, name, line1, line2 in internal_cards:
        elements.extend(
            [
                rect(x, 1080, width, 46, COLORS["white"], COLORS["green"], 8, 1.1, dash="6 4"),
                text(x + 14, 1108, name, 15.5, COLORS["green"], 700),
                text(x + 14 + tw(name, 15.5) + 12, 1108, "· " + line1, 13.2, COLORS["ink"]),
                text(x + width - 14, 1108, line2, 13, COLORS["muted"], None, "end"),
            ]
        )

    elements.extend(
        [
            rect(95, 1165, 1705, 128, COLORS["white"], COLORS["border"], 12, 1.2),
            text(116, 1195, "持久化边界", 15, COLORS["blue"], 700),
            text(116, 1222, "SQLite 24 表（13 核心 + 11 体验）", 16, COLORS["ink"], 700),
            text(
                505,
                1222,
                "WAL · foreign_keys=ON · synchronous=NORMAL · user_version=4",
                13.2,
                COLORS["muted"],
            ),
            text(116, 1250, "媒体目录 data/media；高德路线几何与供应商专有字段不落库。", 13.2, COLORS["muted"]),
            rect(1420, 1200, 350, 62, COLORS["green_bg"], COLORS["green"], 9, 1.1),
            text(1440, 1225, "三端数据边界", 13.5, COLORS["green"], 700),
            text(1440, 1248, "Web / Desktop 无业务 DB · Android Room 3 表", 13, COLORS["muted"]),
        ]
    )

    elements.append(
        text(
            58,
            1373,
            "模块计数：9 个 HTTP 业务模块 + model、validator 2 个内部能力模块 = 11 个后端模块。",
            14,
            COLORS["ink"],
            600,
        )
    )
    elements.append(
        text(
            w - 58,
            1373,
            FORMAL_SIGNATURE,
            13,
            COLORS["muted"],
            None,
            "end",
        )
    )
    return w, h, elements


def architecture_svg() -> tuple[int, int, list[str]]:
    w, h = 2000, 1120
    elements = title_block(
        "图 3-2",
        "系统技术架构与部署图",
        "Web / Windows Desktop / Android → 同一局域网 Node 服务 → SQLite + media",
        w,
        right_note=FORMAL_SIGNATURE,
    )

    zones = [
        (55, 180, 900, 850, "访问端 · 同一局域网", COLORS["blue"], "#F8FBFF"),
        (985, 180, 555, 850, "统一后端 · Node 22 / Express 4", COLORS["blue"], COLORS["group"]),
        (1570, 180, 375, 850, "外部依赖与降级边界", COLORS["amber"], COLORS["amber_bg"]),
    ]
    for x, y, zw, zh, label, accent, fill in zones:
        elements.extend(
            [
                rect(x, y, zw, zh, fill, COLORS["border"], 15, 1.4),
                rect(x, y, zw, 45, COLORS["white"], "none", 15, 0, opacity=0.76),
                rect(x, y, 6, 45, accent, "none", 3, 0),
                text(x + 20, y + 28, label, 15.5, accent, 700),
            ]
        )
    elements.append(
        text(
            925,
            207,
            "不是三套独立后端",
            13,
            COLORS["green"],
            700,
            "end",
        )
    )

    clients = [
        (
            90,
            250,
            830,
            160,
            "Web",
            "React 18 + Vite 5 + MUI 5",
            "默认 :5173 · /api 代理到 http://localhost:3000",
            "token: localStorage['askway.token'] · 草稿: sessionStorage",
            COLORS["blue"],
            COLORS["blue_bg"],
        ),
        (
            90,
            445,
            830,
            160,
            "Windows Desktop",
            "Electron 45 + NSIS + 打包后的 Web",
            "127.0.0.1 随机端口本地代理（listen(0)）",
            "按服务 URL 隔离 partition · 无独立业务 DB",
            COLORS["blue"],
            COLORS["blue_bg"],
        ),
        (
            90,
            640,
            830,
            180,
            "Android",
            "Kotlin + Retrofit/OkHttp + Room v3",
            "默认 10.0.2.2:3000 · 应用内可改局域网根地址",
            "Room 3 表：exec_progress / owned_snapshots / trip_state",
            COLORS["green"],
            COLORS["green_bg"],
        ),
    ]
    for x, y, cw, ch, name, line1, line2, line3, accent, fill in clients:
        elements.extend(
            [
                rect(x, y, cw, ch, COLORS["white"], accent, 12, 1.2),
                rect(x, y, 7, ch, accent, "none", 4, 0),
                text(x + 24, y + 33, name, 20, accent, 700),
                text(x + 24, y + 63, line1, 14.5, COLORS["ink"], 600),
                text(x + 24, y + 91, line2, 13.5, COLORS["muted"]),
                text(x + 24, y + 119, line3, 13.5, COLORS["muted"]),
            ]
        )
    elements.extend(
        [
            rect(111, 834, 787, 44, COLORS["blue_bg"], COLORS["soft_blue"], 9, 1, dash="6 4"),
            text(
                128,
                862,
                "Android 的高德 SDK 与自绘 SimpleMapView 是客户端地图降级；服务器仍以 MapProvider 为准。",
                13,
                COLORS["muted"],
            ),
        ]
    )

    # 访问端到统一后端的网络总线。
    for cy in (330, 525, 730):
        elements.append(path([(920, cy), (946, cy)], "#64748B", 1.5, arrow=None))
    elements.append(path([(946, 330), (946, 730)], "#64748B", 1.5, arrow=None))
    elements.append(path([(946, 520), (985, 520)], COLORS["blue"], 2, arrow="blue"))
    elements.extend(
        [
            rect(930, 468, 44, 42, COLORS["white"], COLORS["soft_blue"], 8, 1),
            text(952, 486, "HTTP", 13, COLORS["blue"], 700, "middle"),
            text(952, 504, "/api", 13, COLORS["blue"], 700, "middle"),
            text(952, 548, "LAN", 13, COLORS["muted"], None, "middle"),
        ]
    )

    # 后端内部组件。
    backend_cards = [
        (
            1015,
            250,
            495,
            78,
            "HTTP API · /api",
            "JWT · 限流 · 单账号并发锁 · 统一 { code,data,message }",
            COLORS["blue"],
            COLORS["blue_bg"],
        ),
        (
            1015,
            356,
            495,
            108,
            "9 个 HTTP 业务模块",
            "auth · condition · dialog · planning · planner",
            "tripplan · content · map · experience",
            COLORS["blue"],
            COLORS["white"],
        ),
        (
            1015,
            492,
            495,
            84,
            "内部能力 model / validator",
            "LLM 降级链 + 熔断 / 独立硬约束校验",
            COLORS["green"],
            COLORS["green_bg"],
        ),
    ]
    for x, y, cw, ch, title, line1, *rest in backend_cards:
        accent = rest[-2]
        fill = rest[-1]
        elements.extend(
            [
                rect(x, y, cw, ch, fill, accent, 10, 1.2),
                rect(x, y, 5, ch, accent, "none", 3, 0),
                text(x + 18, y + 27, title, 16, accent, 700),
                text(x + 18, y + 51, line1, 13.2, COLORS["muted"]),
            ]
        )
        if len(rest) == 3:
            elements.append(text(x + 18, y + 75, rest[0], 13.2, COLORS["muted"]))

    adapter_cards = [
        (
            1015,
            606,
            495,
            78,
            "map · MapProvider",
            "在线高德优先；超时/无 Key → LocalMapProvider",
            "只保存自有估算与用户确认事实",
            COLORS["green"],
            COLORS["white"],
        ),
        (
            1015,
            706,
            495,
            78,
            "model · ModelService",
            "OpenAI 兼容 /chat/completions；无 Key → RulesEngine",
            "进程内熔断，状态经 /api/health 诊断",
            COLORS["green"],
            COLORS["white"],
        ),
    ]
    for x, y, cw, ch, title, line1, line2, accent, fill in adapter_cards:
        elements.extend(
            [
                rect(x, y, cw, ch, fill, accent, 10, 1.2),
                text(x + 18, y + 26, title, 15.5, accent, 700),
                text(x + 18, y + 49, line1, 13.1, COLORS["ink"]),
                text(x + 18, y + 68, line2, 13, COLORS["muted"]),
            ]
        )

    # 存储部件。
    elements.extend(
        [
            rect(1015, 818, 495, 174, COLORS["white"], COLORS["blue"], 11, 1.3),
            rect(1015, 818, 5, 174, COLORS["blue"], "none", 3, 0),
            text(1035, 848, "SQLite + media", 17, COLORS["blue"], 700),
            text(1035, 878, "24 张业务表", 24, COLORS["ink"], 700),
            text(1236, 878, "13 核心 + 11 体验", 14, COLORS["green"], 700),
            text(1035, 907, "WAL · foreign_keys=ON · synchronous=NORMAL", 13, COLORS["muted"]),
            text(1035, 933, "media 目录；高德路线几何 / 供应商字段不落库。", 13, COLORS["muted"]),
            rect(1225, 946, 262, 28, COLORS["green_bg"], COLORS["green"], 14, 1),
            text(1356, 965, "单库事务边界", 13, COLORS["green"], 700, "middle"),
        ]
    )

    # 外部依赖。
    external_cards = [
        (
            1607,
            250,
            310,
            125,
            "高德 Web API",
            "路线 / 地理编码 / POI",
            "需要 AMAP_WEB_KEY",
            COLORS["amber"],
            COLORS["white"],
        ),
        (
            1607,
            410,
            310,
            125,
            "OpenAI 兼容 LLM",
            "条件抽取 / 自然语言对话",
            "需要 LLM_API_KEY",
            COLORS["amber"],
            COLORS["white"],
        ),
    ]
    for x, y, cw, ch, title, line1, line2, accent, fill in external_cards:
        elements.extend(
            [
                rect(x, y, cw, ch, fill, accent, 11, 1.3),
                text(x + 18, y + 29, title, 16, accent, 700),
                text(x + 18, y + 56, line1, 13.5, COLORS["ink"]),
                text(x + 18, y + 82, line2, 13, COLORS["muted"]),
                rect(x + 18, y + 93, 88, 22, COLORS["amber_bg"], COLORS["amber"], 11, 1),
                text(x + 62, y + 109, "可选 / 有 Key", 13, COLORS["amber"], 700, "middle"),
            ]
        )

    elements.append(
        path(
            [(1510, 645), (1555, 645), (1555, 312), (1607, 312)],
            COLORS["amber"],
            1.7,
            arrow="amber",
        )
    )
    elements.append(edge_label(1547, 459, "有 Key", COLORS["amber"], 13))
    elements.append(
        path(
            [(1510, 745), (1542, 745), (1542, 473), (1607, 473)],
            COLORS["amber"],
            1.7,
            arrow="amber",
        )
    )

    elements.extend(
        [
            rect(1607, 575, 310, 215, COLORS["green_bg"], COLORS["green"], 11, 1.3),
            text(1625, 605, "无 Key 双降级", 17, COLORS["green"], 700),
            text(1625, 633, "地图：LocalMapProvider", 14, COLORS["ink"], 600),
            text(1625, 655, "读取自有景点目录做估算", 13, COLORS["muted"]),
            text(1625, 690, "模型：RulesEngine", 14, COLORS["ink"], 600),
            text(1625, 712, "本地规则抽取与条件修订", 13, COLORS["muted"]),
            line(1625, 729, 1895, 729, COLORS["border"], 1),
            text(1625, 754, "超时、熔断与鉴权失败同样回退；", 13, COLORS["muted"]),
            text(1625, 776, "降级原因在状态接口与页面明示。", 13, COLORS["muted"]),
        ]
    )
    elements.extend(
        section_note(
            1607,
            810,
            310,
            170,
            "数据与执行基准",
            [
                "在线路线仅作参考，不静默改写执行版本。",
                "保存自有估算、用户确认事实与校验结果。",
                "Android 离线只恢复已下载并核验的资料。",
            ],
            accent=COLORS["blue"],
            fill=COLORS["blue_bg"],
        )
    )

    elements.append(
        text(
            58,
            1082,
            "四端形态：Web、Windows Desktop、Android 共用同一局域网后端；后端 SQLite WAL + media 目录是唯一业务数据源。",
            14,
            COLORS["ink"],
            600,
        )
    )
    elements.append(
        text(
            w - 58,
            1082,
            FORMAL_SIGNATURE,
            13,
            COLORS["muted"],
            None,
            "end",
        )
    )
    return w, h, elements


ER_ROW_H = 23
ER_HEADER_H = 62
ER_PAD_BOTTOM = 10


def er_card(
    x: float,
    y: float,
    w: float,
    title: str,
    cn_title: str,
    fields: list[tuple[str, str, str]],
    *,
    accent: str = COLORS["blue"],
    fill: str = COLORS["white"],
) -> dict[str, object]:
    h = ER_HEADER_H + len(fields) * ER_ROW_H + ER_PAD_BOTTOM
    elements = [
        rect(x, y, w, h, fill, COLORS["border"], 9, 1.25),
        rect(x, y, w, 5, accent, "none", 4, 0),
        text(x + 14, y + 27, title, 18, accent, 700),
        text(x + 14, y + 47, cn_title, 13, COLORS["muted"]),
        text(x + w - 13, y + 47, f"{len(fields)} 字段", 13, COLORS["muted"], None, "end"),
        line(x, y + ER_HEADER_H, x + w, y + ER_HEADER_H, COLORS["border"], 1),
    ]
    field_centers: dict[str, float] = {}
    for index, (name, field_type, marker) in enumerate(fields):
        row_y = y + ER_HEADER_H + index * ER_ROW_H
        if index:
            elements.append(line(x + 10, row_y, x + w - 10, row_y, "#E2E8F0", 0.65))
        center = row_y + ER_ROW_H / 2 + 1
        field_centers[name] = center
        if marker.startswith("PK"):
            marker_color = COLORS["blue"]
        elif marker.startswith("FK"):
            marker_color = COLORS["green"]
        elif marker == "U":
            marker_color = COLORS["amber"]
        else:
            marker_color = COLORS["muted"]
        elements.extend(
            [
                text(x + 14, center + 4.5, name, 13, COLORS["ink"], 600 if marker else None),
                text(x + w - 130, center + 4.5, field_type, 13, COLORS["muted"], None, "end"),
                text(x + w - 13, center + 4.5, marker, 13, marker_color, 700, "end"),
            ]
        )
    return {
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "elements": elements,
        "fields": field_centers,
        "right": x + w,
        "bottom": y + h,
        "cx": x + w / 2,
        "cy": y + h / 2,
    }


def er_y(card: dict[str, object], field: str) -> float:
    return card["fields"][field]  # type: ignore[index]


def cardinality(
    x: float,
    y: float,
    label: str,
    color: str = COLORS["green"],
    anchor: str = "middle",
) -> str:
    return edge_label(x, y, label, color, 13, anchor)


def er_specs() -> tuple[
    dict[str, dict[str, object]],
    dict[str, dict[str, object]],
]:
    core_fields: dict[str, list[tuple[str, str, str]]] = {
        "USER": [
            ("user_id", "TEXT", "PK"),
            ("account", "TEXT", "NN·U"),
            ("pwd_hash", "TEXT", "NN"),
            ("pwd_salt", "TEXT", "NN"),
            ("nickname", "TEXT", "NN"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "PREFERENCE": [
            ("pref_id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("trip_date", "TEXT", ""),
            ("depart_time", "TEXT", ""),
            ("duration_limit", "INTEGER", ""),
            ("origin", "TEXT", ""),
            ("destination", "TEXT", ""),
            ("route_stops", "TEXT", ""),
            ("waypoint_mode", "TEXT", "NN·DEF"),
            ("budget_scope", "TEXT", ""),
            ("budget_amount", "INTEGER", ""),
            ("party_size", "INTEGER", ""),
            ("walk_limit", "INTEGER", ""),
            ("must_visit", "TEXT", "NN·DEF"),
            ("avoid_visit", "TEXT", "NN·DEF"),
            ("pet_need", "INTEGER", "NN·DEF"),
            ("allowed_modes", "TEXT", "NN·DEF"),
            ("field_notes", "TEXT", "NN·DEF"),
            ("unresolved_places", "TEXT", "NN·DEF"),
            ("field_states", "TEXT", "NN·DEF"),
            ("status", "TEXT", "NN·DEF"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "JOURNEY_GROUP": [
            ("journey_id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("pref_id", "TEXT", "FK·U"),
            ("title", "TEXT", "NN"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "PLANNING_DRAFT": [
            ("user_id", "TEXT", "PK·FK"),
            ("journey_id", "TEXT", "FK·NN·U"),
        ],
        "PLANNING_MESSAGE": [
            ("message_order", "INTEGER", "PK"),
            ("message_id", "TEXT", "NN·U"),
            ("user_id", "TEXT", "FK·NN"),
            ("journey_id", "TEXT", "FK·NN"),
            ("pref_id", "TEXT", "FK·NN"),
            ("role", "TEXT", "NN·CHK"),
            ("text", "TEXT", "NN"),
            ("created_at", "TEXT", "NN"),
        ],
        "ATTRACTION": [
            ("attraction_id", "TEXT", "PK"),
            ("name", "TEXT", "NN"),
            ("type", "TEXT", ""),
            ("lat", "REAL", "NN"),
            ("lng", "REAL", "NN"),
            ("coord_system", "TEXT", "NN·DEF"),
            ("stay_duration_min", "INTEGER", "NN"),
            ("open_info", "TEXT", "NN·DEF"),
            ("fee_info", "TEXT", "NN·DEF"),
            ("coastline_side", "TEXT", ""),
            ("shade_nearby", "INTEGER", "NN·DEF"),
            ("safety_note", "TEXT", "NN·DEF"),
            ("bus_reachable", "INTEGER", "NN·DEF"),
            ("bus_schedule", "TEXT", "NN·DEF"),
            ("verify_status", "TEXT", "NN·DEF"),
            ("pet_policy", "TEXT", "NN·DEF"),
            ("source_refs", "TEXT", "NN·DEF"),
        ],
        "GUIDE_CONTENT": [
            ("content_id", "TEXT", "PK"),
            ("attraction_id", "TEXT", "FK·NN"),
            ("text", "TEXT", "NN"),
            ("audio_url", "TEXT", "NN·DEF"),
            ("trigger_radius", "INTEGER", "NN·DEF"),
            ("source_refs", "TEXT", "NN·DEF"),
        ],
        "TRIP_VERSION": [
            ("version_id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("journey_id", "TEXT", "FK"),
            ("version_no", "INTEGER", "NN"),
            ("status", "TEXT", "NN·DEF"),
            ("summary", "TEXT", "NN·DEF"),
            ("confirmed_pref_snapshot", "TEXT", "NN·DEF"),
            ("journey_snapshot", "TEXT", "NN·DEF"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "TRIP_ACTIVITY": [
            ("activity_id", "TEXT", "PK"),
            ("version_id", "TEXT", "FK·NN"),
            ("seq", "INTEGER", "NN"),
            ("attraction_id", "TEXT", "FK·NN"),
            ("planned_arrive", "TEXT", ""),
            ("planned_leave", "TEXT", ""),
            ("stay_duration_min", "INTEGER", "NN"),
            ("est_fee", "INTEGER", "NN·DEF"),
            ("leg_route_time", "INTEGER", "NN·DEF"),
            ("leg_mode", "TEXT", "NN·DEF"),
            ("reason", "TEXT", "NN·DEF"),
        ],
        "PLAN_ADOPTION": [
            ("token_id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("before_pref", "TEXT", "NN"),
            ("after_pref", "TEXT", "NN"),
            ("issued_at", "INTEGER", "NN"),
            ("expires_at", "INTEGER", "NN"),
        ],
        "PLAN_UNDO": [
            ("token_id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("before_pref", "TEXT", "NN"),
            ("after_pref", "TEXT", "NN"),
            ("issued_at", "INTEGER", "NN"),
            ("expires_at", "INTEGER", "NN"),
        ],
        "TRIP_SAVE_RECEIPT": [
            ("token_id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("version_id", "TEXT", "FK·NN"),
            ("condition_key", "TEXT", "NN"),
            ("issued_at", "INTEGER", "NN"),
            ("expires_at", "INTEGER", "NN"),
        ],
        "DATA_MIGRATION": [
            ("migration_id", "TEXT", "PK"),
            ("applied_at", "TEXT", "NN"),
        ],
    }

    experience_fields: dict[str, list[tuple[str, str, str]]] = {
        "USER": [
            ("user_id", "TEXT", "PK"),
            ("account", "TEXT", "NN·U"),
            ("pwd_hash", "TEXT", "NN"),
            ("pwd_salt", "TEXT", "NN"),
            ("nickname", "TEXT", "NN"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "ACCOUNT_ACCESS": [
            ("user_id", "TEXT", "PK·FK"),
            ("role", "TEXT", "NN·DEF"),
            ("restricted", "INTEGER", "NN·DEF"),
            ("restriction_reason", "TEXT", "NN·DEF"),
            ("updated_at", "TEXT", "NN"),
        ],
        "DISCOVER_ARTICLE": [
            ("id", "TEXT", "PK"),
            ("title", "TEXT", "NN"),
            ("summary", "TEXT", "NN"),
            ("body", "TEXT", "NN"),
            ("city", "TEXT", "NN"),
            ("theme", "TEXT", "NN"),
            ("tags", "TEXT", "NN"),
            ("cover_key", "TEXT", "NN"),
            ("source_refs", "TEXT", "NN"),
            ("stops", "TEXT", "NN"),
            ("status", "TEXT", "NN·CHK"),
            ("version", "INTEGER", "NN·DEF"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "CONTENT_FAVORITE": [
            ("user_id", "TEXT", "PK·FK"),
            ("target_type", "TEXT", "PK·CHK"),
            ("target_id", "TEXT", "PK"),
            ("created_at", "TEXT", "NN"),
        ],
        "COMMUNITY_POST": [
            ("id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("type", "TEXT", "NN·CHK"),
            ("title", "TEXT", "NN"),
            ("body", "TEXT", "NN"),
            ("topic", "TEXT", "NN"),
            ("attraction_ids", "TEXT", "NN"),
            ("status", "TEXT", "NN·CHK"),
            ("moderation_note", "TEXT", "NN·DEF"),
            ("client_request_id", "TEXT", "U"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "COMMUNITY_COMMENT": [
            ("id", "TEXT", "PK"),
            ("post_id", "TEXT", "FK·NN"),
            ("user_id", "TEXT", "FK·NN"),
            ("parent_id", "TEXT", "FK"),
            ("body", "TEXT", "NN"),
            ("status", "TEXT", "NN·CHK"),
            ("moderation_note", "TEXT", "NN·DEF"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "COMMUNITY_LIKE": [
            ("user_id", "TEXT", "PK·FK"),
            ("post_id", "TEXT", "PK·FK"),
            ("created_at", "TEXT", "NN"),
        ],
        "COMMUNITY_MEDIA": [
            ("id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("filename", "TEXT", "NN"),
            ("mime_type", "TEXT", "NN"),
            ("bytes", "INTEGER", "NN"),
            ("created_at", "TEXT", "NN"),
        ],
        "COMMUNITY_POST_MEDIA": [
            ("post_id", "TEXT", "PK·FK"),
            ("media_id", "TEXT", "PK·FK"),
            ("seq", "INTEGER", "NN"),
        ],
        "COMMUNITY_REPORT": [
            ("id", "TEXT", "PK"),
            ("user_id", "TEXT", "FK·NN"),
            ("target_type", "TEXT", "NN·CHK"),
            ("target_id", "TEXT", "NN"),
            ("reason", "TEXT", "NN"),
            ("status", "TEXT", "NN·DEF·CHK"),
            ("resolution", "TEXT", "NN·DEF"),
            ("created_at", "TEXT", "NN"),
            ("updated_at", "TEXT", "NN"),
        ],
        "CONTENT_AUDIT": [
            ("id", "TEXT", "PK"),
            ("actor_id", "TEXT", "FK·NN"),
            ("action", "TEXT", "NN"),
            ("target_id", "TEXT", "NN"),
            ("detail", "TEXT", "NN"),
            ("created_at", "TEXT", "NN"),
        ],
        "DISCOVER_APPLICATION": [
            ("user_id", "TEXT", "PK·FK"),
            ("request_id", "TEXT", "PK"),
            ("request_hash", "TEXT", "NN"),
            ("result", "TEXT", "NN"),
            ("created_at", "TEXT", "NN"),
        ],
    }
    return core_fields, experience_fields


def er_core_svg() -> tuple[int, int, list[str]]:
    w, h = 2000, 1450
    elements = title_block(
        "图 3-3",
        "核心规划与行程域 E-R 图",
        "SQLite 13 张核心表 · 逐表字段、主外键与物理关联",
        w,
        right_note=FORMAL_SIGNATURE,
    )
    core_fields, _ = er_specs()
    layouts = {
        "USER": (90, 250, 390),
        "PREFERENCE": (90, 525, 390),
        "PLANNING_DRAFT": (90, 1168, 390),
        "JOURNEY_GROUP": (570, 250, 410),
        "PLANNING_MESSAGE": (570, 505, 410),
        "TRIP_VERSION": (570, 805, 410),
        "ATTRACTION": (1060, 250, 420),
        "GUIDE_CONTENT": (1060, 755, 420),
        "TRIP_ACTIVITY": (1060, 1008, 420),
        "PLAN_ADOPTION": (1560, 250, 350),
        "PLAN_UNDO": (1560, 505, 350),
        "TRIP_SAVE_RECEIPT": (1560, 760, 350),
        "DATA_MIGRATION": (1560, 1020, 350),
    }
    cn_titles = {
        "USER": "账号主表",
        "PREFERENCE": "商讨条件集",
        "JOURNEY_GROUP": "旅行分组",
        "PLANNING_DRAFT": "当前草稿指针",
        "PLANNING_MESSAGE": "草稿对话消息",
        "ATTRACTION": "自有景点事实目录",
        "GUIDE_CONTENT": "景点讲解内容",
        "TRIP_VERSION": "不可变行程版本",
        "TRIP_ACTIVITY": "版本内有序活动",
        "PLAN_ADOPTION": "调整采用凭证",
        "PLAN_UNDO": "撤销凭证",
        "TRIP_SAVE_RECEIPT": "保存幂等回执",
        "DATA_MIGRATION": "迁移登记（独立技术表）",
    }
    accents = {
        "USER": COLORS["blue"],
        "PREFERENCE": COLORS["blue"],
        "JOURNEY_GROUP": COLORS["blue"],
        "PLANNING_DRAFT": COLORS["blue"],
        "PLANNING_MESSAGE": COLORS["blue"],
        "ATTRACTION": COLORS["green"],
        "GUIDE_CONTENT": COLORS["green"],
        "TRIP_VERSION": COLORS["green"],
        "TRIP_ACTIVITY": COLORS["green"],
        "PLAN_ADOPTION": COLORS["amber"],
        "PLAN_UNDO": COLORS["amber"],
        "TRIP_SAVE_RECEIPT": COLORS["amber"],
        "DATA_MIGRATION": COLORS["muted"],
    }
    cards: dict[str, dict[str, object]] = {}
    card_elements: list[str] = []
    for title, (x, y, cw) in layouts.items():
        card = er_card(
            x,
            y,
            cw,
            title,
            cn_titles[title],
            core_fields[title],
            accent=accents[title],
            fill=COLORS["white"] if title != "DATA_MIGRATION" else COLORS["group"],
        )
        cards[title] = card
        card_elements.extend(card["elements"])  # type: ignore[arg-type]

    legend_parts: list[str] = []
    xpos = 62
    for label, fill, stroke in [
        ("主键 PK", COLORS["blue_bg"], COLORS["blue"]),
        ("外键 FK", COLORS["green_bg"], COLORS["green"]),
        ("U / NN / DEF / CHK", COLORS["amber_bg"], COLORS["amber"]),
    ]:
        part, width = pill(xpos, 147, label, fill, stroke, COLORS["muted"], 13, 10, 26)
        legend_parts.append(part)
        xpos += width + 16
    legend_parts.append(
        text(
            xpos + 18,
            165,
            "实体 13 · 物理外键 17 条 · 关系线进入字段/表边，不穿过实体正文",
            13,
            COLORS["muted"],
        )
    )
    elements.extend(legend_parts)
    group_headers = [
        (90, "账号与商讨域"),
        (570, "旅行、消息与版本域"),
        (1060, "景点、讲解与活动域"),
        (1560, "凭证与技术域"),
    ]
    for x, label in group_headers:
        elements.extend(
            [
                rect(x, 221, 8, 17, COLORS["blue"], "none", 3, 0),
                text(x + 16, 235, label, 13, COLORS["muted"], 700),
            ]
        )

    # 先画卡片，再画关系；所有关系走列间走廊或卡片外边，避免覆盖正文。
    elements.extend(card_elements)

    def fy(title: str, field: str) -> float:
        return er_y(cards[title], field)

    user_right = cards["USER"]["right"]  # type: ignore[assignment]
    user_cx = cards["USER"]["cx"]  # type: ignore[assignment]

    # USER 引用主干：从实体顶边出发，在画布上方分组标签之下横贯全图。
    elements.append(
        path(
            [(user_cx, 250), (user_cx, 190), (1940, 190)],
            COLORS["green"],
            1.6,
            arrow=None,
        )
    )
    elements.append(cardinality(300, 242, "1", color=COLORS["green"], anchor="start"))

    def user_branch(
        drop_x: float,
        target_x: float,
        target_y: float,
        side: str,
        label: str = "N",
        label_dy: float = 0,
    ) -> None:
        points = [(drop_x, 190), (drop_x, target_y), (target_x, target_y)]
        elements.append(path(points, COLORS["green"], 1.6, arrow="green"))
        enters_from_left = target_x > drop_x
        lx = target_x + (-8 if enters_from_left else 8)
        anchor = "end" if enters_from_left else "start"
        elements.append(
            cardinality(lx, target_y + label_dy, label, color=COLORS["green"], anchor=anchor)
        )

    user_branch(505, 480, fy("PREFERENCE", "user_id"), "left", label_dy=20)
    user_branch(550, 570, fy("JOURNEY_GROUP", "user_id"), "right", label_dy=-18)
    user_branch(505, 480, fy("PLANNING_DRAFT", "user_id"), "left", "1")
    user_branch(1005, 980, fy("PLANNING_MESSAGE", "user_id"), "left")
    user_branch(1035, 980, fy("TRIP_VERSION", "user_id"), "left")
    for title, prefix in [
        ("PLAN_ADOPTION", "adopt"),
        ("PLAN_UNDO", "undo"),
        ("TRIP_SAVE_RECEIPT", "receipt"),
    ]:
        target_y = fy(title, "user_id")
        elements.append(
            path(
                [(1940, 190), (1940, target_y), (1910, target_y)],
                COLORS["green"],
                1.6,
                arrow="green",
            )
        )
        elements.append(cardinality(1924, target_y - 12, "N", COLORS["green"], "end"))

    # PREFERENCE 与 JOURNEY_GROUP：pref_id 唯一，0..1 对 0..1。
    pref_y = fy("PREFERENCE", "pref_id")
    jg_pref_y = fy("JOURNEY_GROUP", "pref_id")
    elements.append(
        path(
            [(480, pref_y), (535, pref_y), (535, jg_pref_y), (570, jg_pref_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(510, pref_y - 23, "0..1", COLORS["green"], "start"))
    elements.append(cardinality(560, jg_pref_y, "0..1", COLORS["green"], "end"))

    # JOURNEY_GROUP 到草稿、消息、版本。
    pd_journey_y = fy("PLANNING_DRAFT", "journey_id")
    elements.append(
        path(
            [(570, 430), (525, 430), (525, pd_journey_y), (480, pd_journey_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(555, 419, "1", COLORS["green"], "end"))
    elements.append(cardinality(494, pd_journey_y - 12, "1", COLORS["green"], "end"))

    jg_bottom = cards["JOURNEY_GROUP"]["bottom"]  # type: ignore[assignment]
    pm_top = cards["PLANNING_MESSAGE"]["y"]  # type: ignore[assignment]
    elements.append(path([(775, jg_bottom), (775, pm_top)], COLORS["green"], 1.7, arrow="green"))
    elements.append(cardinality(755, 480, "1", COLORS["green"], "end"))
    elements.append(cardinality(790, 498, "N", COLORS["green"], "start"))

    pm_pref_y = fy("PLANNING_MESSAGE", "pref_id")
    elements.append(
        path(
            [(480, pref_y), (555, pref_y), (555, pm_pref_y), (570, pm_pref_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(510, pref_y + 12, "1", COLORS["green"], "start"))
    elements.append(cardinality(560, pm_pref_y + 21, "N", COLORS["green"], "end"))

    # 景点、讲解、活动。
    elements.append(
        path(
            [(1270, cards["ATTRACTION"]["bottom"]), (1270, cards["GUIDE_CONTENT"]["y"])],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(1252, 735, "1", COLORS["green"], "end"))
    elements.append(cardinality(1284, 747, "N", COLORS["green"], "start"))

    ta_attr_y = fy("TRIP_ACTIVITY", "attraction_id")
    elements.append(
        path(
            [(1480, 690), (1515, 690), (1515, ta_attr_y), (1480, ta_attr_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(1491, 699, "N", COLORS["green"], "start"))

    ta_version_y = fy("TRIP_ACTIVITY", "version_id")
    elements.append(
        path(
            [(980, 1040), (1025, 1040), (1025, ta_version_y), (1060, ta_version_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(1040, ta_version_y - 12, "N", COLORS["green"], "start"))

    tv_journey_y = fy("TRIP_VERSION", "journey_id")
    elements.append(
        path(
            [(980, 430), (992, 430), (992, tv_journey_y), (980, tv_journey_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(988, 419, "1", COLORS["green"], "start"))
    elements.append(cardinality(988, tv_journey_y, "N", COLORS["green"], "start"))

    receipt_version_y = fy("TRIP_SAVE_RECEIPT", "version_id")
    elements.append(
        path(
            [
                (980, 1080),
                (1010, 1080),
                (1010, 1370),
                (1540, 1370),
                (1540, receipt_version_y),
                (1560, receipt_version_y),
            ],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(1523, receipt_version_y - 12, "N", COLORS["green"], "end"))

    # 独立技术表与说明。
    elements.extend(
        [
            rect(1060, 1372, 850, 34, COLORS["group"], COLORS["border"], 8, 1, dash="5 4"),
            text(
                1080,
                1394,
                "DATA_MIGRATION 仅登记迁移 ID / 执行时间，不与业务表建立外键；独立绘制。",
                13,
                COLORS["muted"],
            ),
            text(
                90,
                1394,
                "说明：实线均表示物理外键；字段类型为 SQLite 亲和类型，DEFAULT/CHECK 详情见第 2.3 节。",
                13,
                COLORS["muted"],
            ),
        ]
    )
    elements.append(
        text(
            w - 58,
            1420,
            FORMAL_SIGNATURE,
            13,
            COLORS["muted"],
            None,
            "end",
        )
    )
    return w, h, elements


def er_experience_svg() -> tuple[int, int, list[str]]:
    w, h = 2000, 1270
    elements = title_block(
        "图 3-4",
        "发现、社区与内容治理域 E-R 图",
        "SQLite 11 张体验表 + 核心域 USER 参照 · 实线物理外键 / 虚线逻辑关联",
        w,
        right_note=FORMAL_SIGNATURE,
    )
    _, experience_fields = er_specs()
    layouts = {
        "USER": (70, 250, 380),
        "ACCOUNT_ACCESS": (70, 523, 380),
        "CONTENT_AUDIT": (70, 750, 380),
        "DISCOVER_APPLICATION": (70, 1000, 380),
        "COMMUNITY_POST": (500, 250, 390),
        "COMMUNITY_COMMENT": (500, 640, 390),
        "COMMUNITY_LIKE": (500, 980, 390),
        "COMMUNITY_MEDIA": (940, 250, 400),
        "COMMUNITY_POST_MEDIA": (940, 500, 400),
        "COMMUNITY_REPORT": (940, 680, 400),
        "DISCOVER_ARTICLE": (1390, 250, 400),
        "CONTENT_FAVORITE": (1390, 680, 400),
    }
    cn_titles = {
        "USER": "核心域账号参照（不计入 11 表）",
        "ACCOUNT_ACCESS": "角色与账号限制",
        "DISCOVER_ARTICLE": "编辑精选文章",
        "CONTENT_FAVORITE": "文章 / 帖子收藏",
        "COMMUNITY_POST": "社区帖子",
        "COMMUNITY_COMMENT": "评论与单层回复",
        "COMMUNITY_LIKE": "帖子点赞",
        "COMMUNITY_MEDIA": "净化后图片元数据",
        "COMMUNITY_POST_MEDIA": "帖子图片多对多",
        "COMMUNITY_REPORT": "举报与处置",
        "CONTENT_AUDIT": "管理员审计流",
        "DISCOVER_APPLICATION": "精选应用幂等记录",
    }
    accents = {
        "USER": COLORS["blue"],
        "ACCOUNT_ACCESS": COLORS["green"],
        "DISCOVER_ARTICLE": COLORS["green"],
        "CONTENT_FAVORITE": COLORS["green"],
        "COMMUNITY_POST": COLORS["green"],
        "COMMUNITY_COMMENT": COLORS["green"],
        "COMMUNITY_LIKE": COLORS["green"],
        "COMMUNITY_MEDIA": COLORS["green"],
        "COMMUNITY_POST_MEDIA": COLORS["green"],
        "COMMUNITY_REPORT": COLORS["amber"],
        "CONTENT_AUDIT": COLORS["amber"],
        "DISCOVER_APPLICATION": COLORS["blue"],
    }
    cards: dict[str, dict[str, object]] = {}
    card_elements: list[str] = []
    for title, (x, y, cw) in layouts.items():
        card = er_card(
            x,
            y,
            cw,
            title,
            cn_titles[title],
            experience_fields[title],
            accent=accents[title],
            fill=COLORS["blue_bg"] if title == "USER" else COLORS["white"],
        )
        cards[title] = card
        card_elements.extend(card["elements"])  # type: ignore[arg-type]

    legend_x = 62
    for label, fill, stroke in [
        ("物理外键", COLORS["green_bg"], COLORS["green"]),
        ("逻辑关联（无 FK）", COLORS["amber_bg"], COLORS["amber"]),
        ("USER 参照", COLORS["blue_bg"], COLORS["blue"]),
    ]:
        part, lw = pill(legend_x, 147, label, fill, stroke, COLORS["muted"], 13, 10, 26)
        elements.append(part)
        legend_x += lw + 16
    elements.append(
        text(
            legend_x + 18,
            165,
            "11 张体验域表；USER 仅作跨域参照，不计入体验表数量。",
            13,
            COLORS["muted"],
        )
    )
    group_headers = [
        (70, "账号与治理"),
        (500, "社区互动"),
        (940, "媒体、举报与内容"),
        (1390, "发现与收藏"),
    ]
    for x, label in group_headers:
        elements.extend(
            [
                rect(x, 221, 8, 17, COLORS["green"], "none", 3, 0),
                text(x + 16, 235, label, 13, COLORS["muted"], 700),
            ]
        )
    elements.extend(card_elements)

    def fy(title: str, field: str) -> float:
        return er_y(cards[title], field)

    user_cx = cards["USER"]["cx"]  # type: ignore[assignment]

    # USER 引用主干。
    elements.append(
        path(
            [(user_cx, 250), (user_cx, 190), (1980, 190)],
            COLORS["green"],
            1.6,
            arrow=None,
        )
    )
    elements.append(cardinality(286, 242, "1", color=COLORS["green"], anchor="start"))

    def branch(
        drop_x: float,
        target_x: float,
        target_y: float,
        label: str = "N",
        color: str = COLORS["green"],
        dash: str = "11 5",
        side: str = "left",
    ) -> None:
        enters_from_left = target_x > drop_x
        elements.append(
            path(
                [(drop_x, 190), (drop_x, target_y), (target_x, target_y)],
                color,
                1.6 if color == COLORS["green"] else 1.7,
                dash=None if color == COLORS["green"] else dash,
                arrow="green" if color == COLORS["green"] else "amber",
            )
        )
        ax = target_x + (-8 if enters_from_left else 8)
        anchor = "end" if enters_from_left else "start"
        elements.append(cardinality(ax, target_y, label, color=color, anchor=anchor))

    branch(475, 500, fy("COMMUNITY_POST", "user_id"))
    branch(915, 890, fy("COMMUNITY_COMMENT", "user_id"))
    branch(915, 890, fy("COMMUNITY_LIKE", "user_id"))
    branch(915, 940, fy("COMMUNITY_MEDIA", "user_id"), side="right")
    branch(915, 940, fy("COMMUNITY_REPORT", "user_id"), side="right")
    for title in ("CONTENT_FAVORITE", "DISCOVER_APPLICATION"):
        target_y = fy(title, "user_id")
        elements.append(
            path(
                [(1980, 190), (1980, target_y), (1790, target_y)],
                COLORS["green"],
                1.6,
                arrow="green",
            )
        )
        elements.append(cardinality(1798, target_y, "N", COLORS["green"], "start"))

    # 左侧审计记录。
    audit_y = fy("CONTENT_AUDIT", "actor_id")
    elements.append(
        path(
            [(70, 410), (45, 410), (45, audit_y), (70, audit_y)],
            COLORS["green"],
            1.6,
            arrow="green",
        )
    )
    elements.append(cardinality(58, audit_y, "N", COLORS["green"], "end"))

    # USER 1—0..1 ACCOUNT_ACCESS。
    elements.append(
        path(
            [(260, cards["USER"]["bottom"]), (260, cards["ACCOUNT_ACCESS"]["y"])],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(244, 495, "1", COLORS["green"], "end"))
    elements.append(cardinality(276, 514, "0..1", COLORS["green"], "start"))

    # 帖子—评论—回复。
    elements.append(
        path(
            [(695, cards["COMMUNITY_POST"]["bottom"]), (695, cards["COMMUNITY_COMMENT"]["y"])],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(677, 613, "1", COLORS["green"], "end"))
    elements.append(cardinality(712, 632, "N", COLORS["green"], "start"))
    elements.append(
        path(
            [(720, cards["COMMUNITY_COMMENT"]["bottom"]), (720, 948), (800, 948), (800, cards["COMMUNITY_COMMENT"]["bottom"])],
            COLORS["green"],
            1.6,
            arrow="green",
        )
    )
    elements.append(cardinality(700, 966, "0..1", COLORS["green"], "end"))
    elements.append(cardinality(820, 966, "N", COLORS["green"], "start"))

    # 帖子 N—N 媒体，经 COMMUNITY_POST_MEDIA。
    post_media_y = fy("COMMUNITY_POST_MEDIA", "post_id")
    elements.append(
        path(
            [(890, 430), (925, 430), (925, post_media_y), (940, post_media_y)],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(907, 418, "1", COLORS["green"], "end"))
    elements.append(cardinality(930, post_media_y - 12, "N", COLORS["green"], "start"))
    elements.append(
        path(
            [(1140, cards["COMMUNITY_MEDIA"]["bottom"]), (1140, cards["COMMUNITY_POST_MEDIA"]["y"])],
            COLORS["green"],
            1.7,
            arrow="green",
        )
    )
    elements.append(cardinality(1122, 477, "1", COLORS["green"], "end"))
    elements.append(cardinality(1156, 494, "N", COLORS["green"], "start"))

    # 举报目标：逻辑 POST / COMMENT。
    report_target_y = fy("COMMUNITY_REPORT", "target_id")
    elements.append(
        path(
            [
                (940, report_target_y),
                (930, report_target_y),
                (930, 615),
                (840, 615),
                (840, 598),
            ],
            COLORS["amber"],
            1.6,
            dash="8 5",
            arrow="amber",
        )
    )
    elements.append(
        path(
            [(940, report_target_y), (925, report_target_y), (890, report_target_y)],
            COLORS["amber"],
            1.6,
            dash="8 5",
            arrow="amber",
        )
    )
    elements.append(
        text(
            980,
            985,
            "虚线：REPORT.target_id 由 target_type 决定目标；",
            13,
            COLORS["amber"],
        )
    )
    elements.append(
        text(
            980,
            1005,
            "目标为 COMMUNITY_POST 或 COMMUNITY_COMMENT。",
            13,
            COLORS["amber"],
        )
    )

    # 收藏目标：逻辑 ARTICLE / POST。
    elements.append(
        path(
            [(1590, cards["CONTENT_FAVORITE"]["y"]), (1590, cards["DISCOVER_ARTICLE"]["bottom"])],
            COLORS["amber"],
            1.6,
            dash="8 5",
            arrow="amber",
        )
    )
    elements.append(cardinality(1573, 660, "N", COLORS["amber"], "end"))
    elements.append(cardinality(1605, 647, "0..1", COLORS["amber"], "start"))

    elements.append(
        path(
            [
                (1390, fy("CONTENT_FAVORITE", "target_id")),
                (1365, fy("CONTENT_FAVORITE", "target_id")),
                (1365, 480),
                (890, 480),
            ],
            COLORS["amber"],
            1.6,
            dash="8 5",
            arrow="amber",
        )
    )
    elements.append(
        edge_label(1090, 466, "逻辑目标：ARTICLE / POST（二选一）", COLORS["amber"], 13)
    )

    # 精选应用对文章的逻辑关联。
    elements.append(
        path(
            [
                (260, cards["DISCOVER_APPLICATION"]["bottom"]),
                (260, 1198),
                (1830, 1198),
                (1830, 590),
                (1790, 590),
            ],
            COLORS["amber"],
            1.6,
            dash="8 5",
            arrow="amber",
        )
    )
    elements.append(text(980, 1045, "逻辑：request_hash 对应 DISCOVER_ARTICLE", 13, COLORS["amber"]))

    # stops JSON 对核心域 ATTRACTION 的逻辑引用，以旁注表示，不增加第 12 张体验表。
    elements.extend(
        [
            path(
                [(1790, 300), (1800, 300)],
                COLORS["amber"],
                1.6,
                dash="7 4",
                arrow="amber",
            ),
            rect(1800, 281, 150, 50, COLORS["amber_bg"], COLORS["amber"], 8, 1.1, dash="5 4"),
            text(1816, 302, "stops JSON", 13, COLORS["amber"], 700),
            text(1816, 322, "→ ATTRACTION", 13, COLORS["amber"], 700),
        ]
    )

    elements.extend(
        [
            rect(70, 1210, 1760, 34, COLORS["group"], COLORS["border"], 8, 1, dash="5 4"),
            text(
                90,
                1232,
                "逻辑关联：CONTENT_FAVORITE 的文章/帖子二选一、COMMUNITY_REPORT 的帖子/评论二选一、DISCOVER_APPLICATION 的文章应用、DISCOVER_ARTICLE.stops 的景点引用。",
                13,
                COLORS["muted"],
            ),
        ]
    )
    elements.append(
        text(
            w - 58,
            1260,
            FORMAL_SIGNATURE,
            13,
            COLORS["muted"],
            None,
            "end",
        )
    )
    return w, h, elements


FIGURES = [
    ("fig2_1_use_case.svg", use_case_svg, 1900),
    ("fig2_2_activity.svg", activity_svg, 1900),
    ("fig3_1_modules.svg", modules_svg, 1900),
    ("fig3_2_architecture.svg", architecture_svg, 2000),
    ("fig3_3_er_core.svg", er_core_svg, 2000),
    ("fig3_4_er_experience.svg", er_experience_svg, 2000),
]


def main() -> None:
    for name, builder, png_width in FIGURES:
        width, height, elements = builder()
        svg_path = save_svg(name, width, height, elements, name.removesuffix(".svg"))
        png_path = render_png(svg_path, png_width)
        print(f"{png_path.name}: {png_width}x{height}px, {png_path.stat().st_size} bytes")


if __name__ == "__main__":
    main()

