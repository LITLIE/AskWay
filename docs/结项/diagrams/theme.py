#!/usr/bin/env python3
"""AskWay 0.5.0 结项设计图共享视觉内核（现代工程出版物 / 清晰技术蓝图）。

本模块为 14 张 SVG/PNG 设计图的唯一视觉真源：
- 统一 AskWay 官网 3.2.1 品牌色与 Magpie/Archify 技术出版物语法；
- 仅依赖 Python 标准库与本机 `rsvg-convert`；
- 提供面板、语义卡片、ER 表卡、决策菱形、胶囊、正交路由、双区序列图、图例与几何自检。
"""

from __future__ import annotations

from dataclasses import dataclass
from html import escape
import math
from pathlib import Path
import struct
import subprocess
import sys
import tempfile
from typing import Iterable, Literal, Sequence


CANVAS: dict[str, tuple[int, int]] = {
    "plate": (1600, 1000),  # 16:10 结构图与双区序列图（13 张）
    "wide": (1600, 900),    # 16:9 活动主链路宽图（fig2_2）
}

CHROME: dict[str, int] = {
    "header": 84,
    "footer": 46,
    "side": 40,
    "bottom": 24,
}

TEXT_SAFETY: dict[str, float] = {
    "regular": 1.08,
    "bold": 1.12,
}

PALETTE: dict[str, str] = {
    "DEEP_SEA": "#082D3D",
    "PRIMARY": "#0B6E99",
    "GOLD": "#E8A33D",
    "PAPER": "#FAF9F6",
    "SURFACE": "#FFFFFF",
    "SOFT_BAND": "#F2F1EC",
    "INK": "#173441",
    "MUTED": "#52646D",
    "HAIRLINE": "#D7DEE0",
    "DOT_GRID": "#D6E0E3",
    "BLUE_TINT": "#EAF4F8",
    "TEAL_TINT": "#DFEDF0",
    "GOLD_TINT": "#FBF1DF",
    "GOLD_STRONG": "#F6CB78",
    "GOLD_STRONG_STROKE": "#C98218",
    "GOLD_STROKE": "#B87818",
    "RUST": "#B85038",
    "RUST_INK": "#8A3527",
    "RUST_TINT": "#FBF0EC",
    "SLATE_TINT": "#EEF2F3",
    "DARK_SURFACE": "#0D394B",
    "DARK_LINE": "#2A586A",
    "ON_DARK": "#F7F5EF",
    "ON_DARK_MUTED": "#B9CCD2",
}

FONTS: dict[str, str] = {
    "serif": '"Noto Serif CJK SC", "Source Han Serif SC", "Songti SC", serif',
    "sans": '"Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif',
    "mono": '"JetBrains Mono", "Noto Sans Mono CJK SC", "SFMono-Regular", Consolas, monospace',
    "num": '"Inter", "Noto Sans CJK SC", sans-serif',
}

ROLES = ("client", "server", "storage", "external", "security", "highlight", "neutral")
EDGE_KINDS = ("flow", "call", "return", "fallback", "logical", "fk", "security")


@dataclass(frozen=True)
class RoleStyle:
    fill: str
    stroke: str
    text: str
    accent: str
    dash: tuple[int, int] | None = None
    stroke_width: float = 1.5


ROLE_STYLES: dict[str, RoleStyle] = {
    "client": RoleStyle(
        fill=PALETTE["BLUE_TINT"],
        stroke=PALETTE["PRIMARY"],
        text=PALETTE["INK"],
        accent=PALETTE["PRIMARY"],
        dash=None,
        stroke_width=1.5,
    ),
    "server": RoleStyle(
        fill=PALETTE["TEAL_TINT"],
        stroke=PALETTE["DEEP_SEA"],
        text=PALETTE["INK"],
        accent=PALETTE["DEEP_SEA"],
        dash=None,
        stroke_width=1.5,
    ),
    "storage": RoleStyle(
        fill=PALETTE["GOLD_TINT"],
        stroke=PALETTE["GOLD_STROKE"],
        text=PALETTE["INK"],
        accent=PALETTE["GOLD_STROKE"],
        dash=None,
        stroke_width=1.5,
    ),
    "external": RoleStyle(
        fill=PALETTE["SLATE_TINT"],
        stroke=PALETTE["MUTED"],
        text=PALETTE["MUTED"],
        accent=PALETTE["MUTED"],
        dash=(6, 4),
        stroke_width=1.4,
    ),
    "security": RoleStyle(
        fill=PALETTE["RUST_TINT"],
        stroke=PALETTE["RUST"],
        text=PALETTE["RUST_INK"],
        accent=PALETTE["RUST"],
        dash=None,
        stroke_width=1.5,
    ),
    "highlight": RoleStyle(
        fill=PALETTE["GOLD_STRONG"],
        stroke=PALETTE["GOLD_STRONG_STROKE"],
        text=PALETTE["INK"],
        accent=PALETTE["DEEP_SEA"],
        dash=None,
        stroke_width=2.0,
    ),
    "neutral": RoleStyle(
        fill=PALETTE["SURFACE"],
        stroke=PALETTE["HAIRLINE"],
        text=PALETTE["INK"],
        accent=PALETTE["MUTED"],
        dash=None,
        stroke_width=1.1,
    ),
}


@dataclass(frozen=True)
class EdgeStyle:
    color: str
    width: float
    dash: tuple[int, int] | None
    marker: str
    label_color: str


EDGE_STYLES: dict[str, EdgeStyle] = {
    "flow": EdgeStyle(PALETTE["PRIMARY"], 1.8, None, "arrow-primary", PALETTE["DEEP_SEA"]),
    "call": EdgeStyle(PALETTE["DEEP_SEA"], 1.7, None, "arrow-deep", PALETTE["DEEP_SEA"]),
    "return": EdgeStyle(PALETTE["MUTED"], 1.5, (6, 4), "arrow-muted", PALETTE["MUTED"]),
    "fallback": EdgeStyle(PALETTE["MUTED"], 1.5, (5, 4), "arrow-muted", PALETTE["MUTED"]),
    "logical": EdgeStyle(PALETTE["GOLD_STROKE"], 1.6, (6, 4), "arrow-gold", PALETTE["GOLD_STROKE"]),
    "fk": EdgeStyle(PALETTE["DEEP_SEA"], 1.6, None, "arrow-deep", PALETTE["INK"]),
    "security": EdgeStyle(PALETTE["RUST"], 1.8, (7, 4), "arrow-rust", PALETTE["RUST_INK"]),
}


LEGEND_KEYS: dict[str, tuple[str, str, str]] = {
    # key -> (kind: "role"|"edge"|"boundary", style_key, label)
    "client": ("role", "client", "客户端 / 前端模块"),
    "server": ("role", "server", "服务端 / 核心模块"),
    "storage": ("role", "storage", "持久化 / 本地存储"),
    "external": ("role", "external", "外部能力 / 降级回退"),
    "security": ("role", "security", "鉴权 / 治理 / 硬约束"),
    "highlight": ("role", "highlight", "关键路径 / 扩展焦点"),
    "neutral": ("role", "neutral", "容器 / 独立技术节点"),
    "edge_flow": ("edge", "flow", "主流程 / 数据流"),
    "edge_call": ("edge", "call", "同步调用 / 控制流"),
    "edge_return": ("edge", "return", "返回 / 异步回执"),
    "edge_fallback": ("edge", "fallback", "降级 / 恢复路径"),
    "edge_logical": ("edge", "logical", "逻辑关联（无物理外键）"),
    "edge_fk": ("edge", "fk", "外键关联（FK）"),
    "boundary": ("boundary", "security", "安全与数据不落库边界"),
}


FIG_META: dict[str, dict[str, str]] = {
    "fig2_1_use_case": {
        "num": "图 2-1",
        "eyebrow": "FIG. 2-1 · USE CASE",
        "title": "问途 AskWay 0.5.0 总体用例图",
        "kind": "plate",
    },
    "fig2_2_activity": {
        "num": "图 2-2",
        "eyebrow": "FIG. 2-2 · ACTIVITY FLOW",
        "title": "商讨规划、跨端保存与现场执行活动图",
        "kind": "wide",
    },
    "fig3_1_modules": {
        "num": "图 3-1",
        "eyebrow": "FIG. 3-1 · MODULE MAP",
        "title": "服务端 11 个业务模块划分与依赖边界图",
        "kind": "plate",
    },
    "fig3_2_architecture": {
        "num": "图 3-2",
        "eyebrow": "FIG. 3-2 · SYSTEM ARCHITECTURE",
        "title": "四端运行形态、技术架构与降级部署图",
        "kind": "plate",
    },
    "fig3_3_er_core": {
        "num": "图 3-3",
        "eyebrow": "FIG. 3-3 · CORE ERD",
        "title": "核心规划与行程域数据库 E-R 图（13 表）",
        "kind": "plate",
    },
    "fig3_4_er_experience": {
        "num": "图 3-4",
        "eyebrow": "FIG. 3-4 · EXPERIENCE ERD",
        "title": "发现、社区与内容治理域数据库 E-R 图（11 表）",
        "kind": "plate",
    },
    "fig4_1_class_auth": {
        "num": "图 4-1",
        "eyebrow": "FIG. 4-1 · CLASS & MODULE",
        "title": "账号认证、权限控制与多端连接模块类图",
        "kind": "plate",
    },
    "fig4_2_seq_auth": {
        "num": "图 4-2",
        "eyebrow": "FIG. 4-2 · SEQUENCE",
        "title": "Android 登录与桌面端服务连接/切换序列图",
        "kind": "plate",
    },
    "fig4_3_class_planning": {
        "num": "图 4-3",
        "eyebrow": "FIG. 4-3 · CLASS & MODULE",
        "title": "自然语言商讨、条件确认与硬约束规划类图",
        "kind": "plate",
    },
    "fig4_4_seq_planning": {
        "num": "图 4-4",
        "eyebrow": "FIG. 4-4 · SEQUENCE",
        "title": "对话抽取、方案生成与比较采用/撤销序列图",
        "kind": "plate",
    },
    "fig4_5_class_execution": {
        "num": "图 4-5",
        "eyebrow": "FIG. 4-5 · CLASS & MODULE",
        "title": "行程版本保存、离线缓存与现场讲解模块类图",
        "kind": "plate",
    },
    "fig4_6_seq_execution": {
        "num": "图 4-6",
        "eyebrow": "FIG. 4-6 · SEQUENCE",
        "title": "版本保存复核、跨端同步与到点讲解序列图",
        "kind": "plate",
    },
    "fig4_7_class_experience": {
        "num": "图 4-7",
        "eyebrow": "FIG. 4-7 · CLASS & MODULE",
        "title": "发现精选、社区互动与内容治理模块类图",
        "kind": "plate",
    },
    "fig4_8_seq_experience": {
        "num": "图 4-8",
        "eyebrow": "FIG. 4-8 · SEQUENCE",
        "title": "精选结构化应用与社区审核治理序列图",
        "kind": "plate",
    },
}


class LayoutError(ValueError):
    """设计图几何、溢出或校验失败异常。"""


def measure_text(text: str, size: float, *, bold: bool = False, mono: bool = False) -> float:
    """估算中英文混排视觉宽度（含 Pango/librsvg 安全冗余系数）。"""
    factor = TEXT_SAFETY["bold"] if bold else TEXT_SAFETY["regular"]
    total = 0.0
    for ch in text:
        code = ord(ch)
        if code > 127:
            # 中文全角标点与汉字
            total += size * 1.02
        elif mono:
            total += size * 0.62
        elif ch in " ilI.,;:'|`!":
            total += size * 0.34
        elif ch in "MW@#%&":
            total += size * 0.78
        elif ch.isupper():
            total += size * 0.66
        else:
            total += size * 0.56
    return total * factor


def wrap_text(
    text: str,
    size: float,
    max_width: float,
    *,
    bold: bool = False,
    mono: bool = False,
) -> list[str]:
    """按可用像素宽度自动断行（不截断、不加省略号，优先保持英文单词/数字完整）。"""
    if max_width <= size:
        raise LayoutError(f"可用宽度 {max_width:.1f}px 过窄，无法排布字号 {size}px 的文本: {text!r}")

    def tokenize(line: str) -> list[str]:
        tokens: list[str] = []
        buf = ""
        for ch in line:
            if ord(ch) < 128 and (ch.isalnum() or ch in "_-./:#"):
                buf += ch
            else:
                if buf:
                    tokens.append(buf)
                    buf = ""
                tokens.append(ch)
        if buf:
            tokens.append(buf)
        return tokens

    out: list[str] = []
    for raw in text.split("\n"):
        if not raw:
            out.append("")
            continue
        cur = ""
        for tok in tokenize(raw):
            cand = cur + tok
            if cur and measure_text(cand, size, bold=bold, mono=mono) > max_width:
                out.append(cur.rstrip())
                if measure_text(tok.lstrip(), size, bold=bold, mono=mono) > max_width:
                    # 单个超长标识符才按字符拆
                    cur = ""
                    for ch in tok.lstrip():
                        if cur and measure_text(cur + ch, size, bold=bold, mono=mono) > max_width:
                            out.append(cur)
                            cur = ch
                        else:
                            cur += ch
                else:
                    cur = tok.lstrip() if tok == " " else tok
            else:
                cur = cand
        if cur:
            out.append(cur.rstrip())
    return out


@dataclass(frozen=True)
class BBox:
    x: float
    y: float
    w: float
    h: float

    @property
    def x2(self) -> float:
        return self.x + self.w

    @property
    def y2(self) -> float:
        return self.y + self.h

    @property
    def cx(self) -> float:
        return self.x + self.w / 2.0

    @property
    def cy(self) -> float:
        return self.y + self.h / 2.0

    def port(
        self,
        side: Literal["top", "right", "bottom", "left"],
        frac: float = 0.5,
        *,
        gap: float = 0.0,
    ) -> tuple[float, float]:
        if side == "top":
            return (self.x + self.w * frac, self.y - gap)
        if side == "bottom":
            return (self.x + self.w * frac, self.y2 + gap)
        if side == "left":
            return (self.x - gap, self.y + self.h * frac)
        if side == "right":
            return (self.x2 + gap, self.y + self.h * frac)
        raise ValueError(f"Unknown side: {side}")

    def intersects(self, other: "BBox", pad: float = 0.0) -> bool:
        return not (
            self.x2 + pad <= other.x
            or other.x2 + pad <= self.x
            or self.y2 + pad <= other.y
            or other.y2 + pad <= self.y
        )

    def contains_box(self, other: "BBox") -> bool:
        return (
            other.x >= self.x - 0.5
            and other.y >= self.y - 0.5
            and other.x2 <= self.x2 + 0.5
            and other.y2 <= self.y2 + 0.5
        )


class Node(BBox):
    """带角色语义的画布节点。"""

    def __init__(self, x: float, y: float, w: float, h: float, *, role: str = "neutral", label: str = ""):
        super().__init__(x, y, w, h)
        object.__setattr__(self, "role", role)
        object.__setattr__(self, "label", label)


@dataclass(frozen=True)
class Pill(BBox):
    text: str = ""
    role: str = "neutral"


@dataclass(frozen=True)
class Lifeline:
    id: str
    x: float
    top: float
    bottom: float
    role: str = "neutral"
    frame_idx: int = 0

    def point(self, y: float) -> tuple[float, float]:
        return (self.x, y)


@dataclass(frozen=True)
class Edge:
    points: tuple[tuple[float, float], ...]
    kind: str
    label: str | None = None
    label_box: BBox | None = None


def _segment_hits_box(
    p1: tuple[float, float],
    p2: tuple[float, float],
    box: BBox,
    *,
    margin: float = 2.0,
) -> bool:
    x1, y1 = p1
    x2, y2 = p2
    bx1, by1 = box.x - margin, box.y - margin
    bx2, by2 = box.x2 + margin, box.y2 + margin
    if abs(x1 - x2) < 1e-3:
        # 垂直线段
        lo, hi = min(y1, y2), max(y1, y2)
        return bx1 < x1 < bx2 and hi > by1 and lo < by2
    if abs(y1 - y2) < 1e-3:
        # 水平线段
        lo, hi = min(x1, x2), max(x1, x2)
        return by1 < y1 < by2 and hi > bx1 and lo < bx2
    return False


def _point_near_box(pt: tuple[float, float], box: BBox, tol: float = 12.0) -> bool:
    return (
        box.x - tol <= pt[0] <= box.x2 + tol
        and box.y - tol <= pt[1] <= box.y2 + tol
    )


def _ortho_path_d(points: Sequence[tuple[float, float]], radius: float = 8.0) -> str:
    if len(points) < 2:
        return ""
    # 合并共线中间点
    cleaned: list[tuple[float, float]] = [points[0]]
    for pt in points[1:]:
        if math.hypot(pt[0] - cleaned[-1][0], pt[1] - cleaned[-1][1]) < 0.5:
            continue
        if len(cleaned) >= 2:
            a, b = cleaned[-2], cleaned[-1]
            if (abs(a[0] - b[0]) < 0.5 and abs(b[0] - pt[0]) < 0.5) or (
                abs(a[1] - b[1]) < 0.5 and abs(b[1] - pt[1]) < 0.5
            ):
                cleaned[-1] = pt
                continue
        cleaned.append(pt)
    if len(cleaned) < 2:
        return ""
    if len(cleaned) == 2 or radius <= 0:
        return "M " + " L ".join(f"{x:.1f} {y:.1f}" for x, y in cleaned)

    parts = [f"M {cleaned[0][0]:.1f} {cleaned[0][1]:.1f}"]
    for i in range(1, len(cleaned) - 1):
        p0, p1, p2 = cleaned[i - 1], cleaned[i], cleaned[i + 1]
        d1 = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        d2 = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
        r = min(radius, d1 / 2.0, d2 / 2.0)
        if r < 1.0:
            parts.append(f"L {p1[0]:.1f} {p1[1]:.1f}")
            continue
        ux1, uy1 = (p0[0] - p1[0]) / d1, (p0[1] - p1[1]) / d1
        ux2, uy2 = (p2[0] - p1[0]) / d2, (p2[1] - p1[1]) / d2
        q1 = (p1[0] + ux1 * r, p1[1] + uy1 * r)
        q2 = (p1[0] + ux2 * r, p1[1] + uy2 * r)
        parts.append(f"L {q1[0]:.1f} {q1[1]:.1f}")
        parts.append(f"Q {p1[0]:.1f} {p1[1]:.1f} {q2[0]:.1f} {q2[1]:.1f}")
    parts.append(f"L {cleaned[-1][0]:.1f} {cleaned[-1][1]:.1f}")
    return " ".join(parts)


class Canvas:
    """统一设计图画布与渲染/校验器。"""

    def __init__(
        self,
        fig_id: str,
        eyebrow: str,
        title: str,
        *,
        kind: Literal["plate", "wide"] = "plate",
        subtitle: str | None = None,
        date_tag: str = "ASKWAY 0.5.0 · 2026-12",
        footer_left: str | None = None,
    ):
        if kind not in CANVAS:
            raise ValueError(f"Unknown canvas kind: {kind}")
        self.fig_id = fig_id
        self.eyebrow = eyebrow
        self.title = title
        self.kind = kind
        self.subtitle = subtitle
        self.date_tag = date_tag
        self.footer_left = footer_left or f"{FIG_META.get(fig_id, {}).get('num', fig_id)} · {title}"
        self.width, self.height = CANVAS[kind]
        self.safe_area = BBox(
            CHROME["side"],
            CHROME["header"] + 10,
            self.width - 2 * CHROME["side"],
            self.height - CHROME["header"] - CHROME["footer"] - CHROME["bottom"] - 6,
        )

        # 分层 SVG 片段（保证视觉层级：面板 < 序列生命线/激活条 < 连线 < 节点/卡片 < 胶囊/标签 < 图例）
        self._layer_panels: list[str] = []
        self._layer_seq_bg: list[str] = []
        self._layer_edges: list[str] = []
        self._layer_nodes: list[str] = []
        self._layer_labels: list[str] = []
        self._layer_legend: list[str] = []

        # 校验追踪
        self._nodes: list[Node] = []
        self._pills: list[Pill] = []
        self._edges: list[Edge] = []
        self._edge_labels: list[BBox] = []
        self._panels: list[BBox] = []
        self._legend_boxes: list[BBox] = []
        self._legend_keys_used: set[str] = set()
        self._roles_used: set[str] = set()
        self._highlight_count: int = 0
        self._min_font_seen: float = 999.0
        self._errors: list[str] = []

        # 序列图追踪
        self._lifelines: dict[str, Lifeline] = {}
        self._seq_frames: list[BBox] = []
        self._seq_activations: list[tuple[str, BBox]] = []
        self._seq_messages_by_frame: dict[int, list[tuple[int, float]]] = {}
        self._seq_nums_seen: set[int] = set()

    def _note_font(self, size: float, context: str) -> None:
        if size < self._min_font_seen:
            self._min_font_seen = size
        if size < 15.0:
            self._errors.append(f"字号过小 ({size:.1f}px < 15px): {context}")

    def _text_el(
        self,
        x: float,
        y: float,
        content: str,
        *,
        size: float = 18.0,
        family: Literal["serif", "sans", "mono", "num"] = "sans",
        fill: str | None = None,
        weight: int = 400,
        anchor: str = "start",
        letter_spacing: float | None = None,
        baseline: str | None = None,
    ) -> str:
        self._note_font(size, content[:24])
        attrs = [
            f'x="{x:.1f}"',
            f'y="{y:.1f}"',
            f'font-family=\'{FONTS[family]}\'',
            f'font-size="{size:.1f}"',
            f'fill="{fill or PALETTE["INK"]}"',
        ]
        if weight != 400:
            attrs.append(f'font-weight="{weight}"')
        if anchor != "start":
            attrs.append(f'text-anchor="{anchor}"')
        if letter_spacing is not None:
            attrs.append(f'letter-spacing="{letter_spacing:.1f}"')
        if baseline:
            attrs.append(f'dominant-baseline="{baseline}"')
        return f'<text {" ".join(attrs)}>{escape(content)}</text>'

    def panel(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        title: str,
        *,
        role: str = "neutral",
        subtitle: str | None = None,
        dashed: bool = False,
    ) -> BBox:
        """绘制分区背景容器（浅底、细边框、顶部眉签标题）。"""
        st = ROLE_STYLES[role]
        box = BBox(x, y, w, h)
        self._panels.append(box)
        if role == "security" and dashed:
            fill = PALETTE["RUST_TINT"]
            fill_op = "0.52"
            stroke = PALETTE["RUST"]
            sw = 1.8
            dash_attr = ' stroke-dasharray="7 5"'
            title_fill = PALETTE["RUST_INK"]
        elif role == "neutral":
            fill = PALETTE["SURFACE"]
            fill_op = "0.86"
            stroke = PALETTE["HAIRLINE"]
            sw = 1.1
            dash_attr = ' stroke-dasharray="6 4"' if dashed else ""
            title_fill = PALETTE["DEEP_SEA"]
        else:
            fill = st.fill
            fill_op = "0.45"
            stroke = st.stroke
            sw = 1.3
            dash_attr = ' stroke-dasharray="6 4"' if (dashed or st.dash) else ""
            title_fill = st.accent if role != "security" else PALETTE["RUST_INK"]

        els = [
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="12" '
            f'fill="{fill}" fill-opacity="{fill_op}" stroke="{stroke}" stroke-width="{sw}"{dash_attr}/>',
            # 顶部极细标题分隔线
            f'<line x1="{x + 14:.1f}" y1="{y + 34:.1f}" x2="{x + w - 14:.1f}" y2="{y + 34:.1f}" '
            f'stroke="{PALETTE["HAIRLINE"]}" stroke-width="0.9"/>',
            self._text_el(x + 16, y + 23, title, size=16.5, family="sans", fill=title_fill, weight=700),
        ]
        if subtitle:
            els.append(
                self._text_el(
                    x + w - 16,
                    y + 23,
                    subtitle,
                    size=15.0,
                    family="mono",
                    fill=PALETTE["MUTED"],
                    anchor="end",
                )
            )
        self._layer_panels.append("\n".join(els))
        return box

    def card(
        self,
        x: float,
        y: float,
        w: float,
        h: float | None,
        role: str,
        title: str,
        lines: Sequence[str] = (),
        *,
        stereotype: str | None = None,
        badge: str | None = None,
        mono_title: bool = False,
        dashed: bool = False,
        title_size: float = 20.0,
        body_size: float = 16.5,
        padding: float = 14.0,
    ) -> Node:
        """绘制语义卡片。固定高度放不下时抛 LayoutError；h=None 自动增高。"""
        if role not in ROLE_STYLES:
            raise ValueError(f"Unknown role: {role}")
        st = ROLE_STYLES[role]
        self._roles_used.add(role)
        if role == "highlight":
            self._highlight_count += 1

        inner_w = w - 2 * padding
        if inner_w < 60:
            raise LayoutError(f"卡片过窄 ({w}px): {title}")

        # 计算标题行（如有 badge，预留右上胶囊宽度）
        badge_w = (measure_text(badge, 15.0, bold=True, mono=True) + 20.0) if badge else 0.0
        title_max_w = inner_w - (badge_w + 8.0 if (badge and not stereotype) else 0.0)
        title_lines = wrap_text(title, title_size, title_max_w, bold=True, mono=mono_title)

        body_wrapped: list[str] = []
        for ln in lines:
            body_wrapped.extend(wrap_text(ln, body_size, inner_w, bold=False, mono=False))

        stereo_h = 20.0 if stereotype else 0.0
        title_lh = title_size * 1.28
        body_lh = body_size * 1.38
        title_block_h = len(title_lines) * title_lh
        sep_h = 10.0 if body_wrapped else 0.0
        body_block_h = len(body_wrapped) * body_lh
        needed_h = padding * 2 + stereo_h + title_block_h + sep_h + body_block_h

        if h is None:
            actual_h = math.ceil(needed_h)
        else:
            if needed_h > h + 2.0:
                raise LayoutError(
                    f"卡片 '{title}' 文本溢出: 需要高度 {needed_h:.1f}px > 固定高度 {h:.1f}px "
                    f"(width={w}, lines={len(body_wrapped)})"
                )
            actual_h = h

        node = Node(x, y, w, actual_h, role=role, label=title)
        self._nodes.append(node)

        dash_str = ""
        if dashed or st.dash:
            d = st.dash or (6, 4)
            dash_str = f' stroke-dasharray="{d[0]} {d[1]}"'

        els = [
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{actual_h:.1f}" rx="10" '
            f'fill="{st.fill}" stroke="{st.stroke}" stroke-width="{st.stroke_width}"{dash_str}/>',
            # 左侧 3.5px 语义强调条（出版物风格细节）
            f'<rect x="{x + 1.5:.1f}" y="{y + 8:.1f}" width="3.5" height="{max(actual_h - 16, 8):.1f}" rx="1.8" '
            f'fill="{st.stroke}" opacity="0.88"/>',
        ]

        cur_y = y + padding
        if stereotype:
            els.append(
                self._text_el(
                    x + padding + 4,
                    cur_y + 13,
                    stereotype,
                    size=15.0,
                    family="mono",
                    fill=st.accent if role != "security" else PALETTE["RUST_INK"],
                    weight=600,
                )
            )
            cur_y += stereo_h

        if badge:
            bx = x + w - padding - badge_w
            by = y + padding - 2
            els.append(
                f'<rect x="{bx:.1f}" y="{by:.1f}" width="{badge_w:.1f}" height="22" rx="11" '
                f'fill="{PALETTE["SURFACE"]}" stroke="{st.stroke}" stroke-width="1.0"/>'
            )
            els.append(
                self._text_el(
                    bx + badge_w / 2.0,
                    by + 15.5,
                    badge,
                    size=15.0,
                    family="mono",
                    fill=st.accent if role != "security" else PALETTE["RUST_INK"],
                    weight=600,
                    anchor="middle",
                )
            )

        for tline in title_lines:
            els.append(
                self._text_el(
                    x + padding + 4,
                    cur_y + title_size * 0.92,
                    tline,
                    size=title_size,
                    family="mono" if mono_title else "sans",
                    fill=PALETTE["DEEP_SEA"] if role not in ("security", "external") else st.text,
                    weight=700,
                )
            )
            cur_y += title_lh

        if body_wrapped:
            els.append(
                f'<line x1="{x + padding + 4:.1f}" y1="{cur_y + 3:.1f}" '
                f'x2="{x + w - padding:.1f}" y2="{cur_y + 3:.1f}" '
                f'stroke="{st.stroke}" stroke-opacity="0.28" stroke-width="0.9"/>'
            )
            cur_y += sep_h
            for bline in body_wrapped:
                els.append(
                    self._text_el(
                        x + padding + 4,
                        cur_y + body_size * 0.9,
                        bline,
                        size=body_size,
                        family="sans",
                        fill=st.text,
                    )
                )
                cur_y += body_lh

        self._layer_nodes.append("\n".join(els))
        return node

    def erd_table(
        self,
        x: float,
        y: float,
        w: float,
        h: float | None,
        table: str,
        fields: Sequence[str | tuple[str, str]],
        *,
        role: str = "storage",
        badge: str | None = None,
        logical: bool = False,
    ) -> Node:
        """绘制统一风格的数据库 ER 表卡。fields 可为 'PK id · TEXT' 或 ('PK', 'id · TEXT')。"""
        st = ROLE_STYLES[role]
        self._roles_used.add(role)
        header_h = 34.0
        row_h = 25.0
        pad_x = 12.0
        pad_b = 10.0

        norm_fields: list[tuple[str | None, str]] = []
        for f in fields:
            if isinstance(f, tuple):
                norm_fields.append((f[0], f[1]))
            else:
                parts = f.split(" ", 1)
                if len(parts) == 2 and parts[0] in ("PK", "FK", "UK", "IDX", "CK", "COL"):
                    norm_fields.append((parts[0], parts[1]))
                else:
                    norm_fields.append((None, f))

        # 宽度校验
        title_need = measure_text(table, 16.5, bold=True, mono=True) + pad_x * 2 + (
            measure_text(badge, 15.0, bold=True, mono=True) + 22 if badge else 0
        )
        if title_need > w + 2.0:
            raise LayoutError(f"ER 表 '{table}' 表头过宽: 需要 {title_need:.1f}px > 卡片宽 {w:.1f}px")

        for tag, desc in norm_fields:
            tag_w = 44.0 if tag else 0.0
            need_w = pad_x * 2 + tag_w + measure_text(desc, 15.5, mono=True)
            if need_w > w + 4.0:
                raise LayoutError(
                    f"ER 表 '{table}' 字段 '{desc}' 超出宽度: 需要 {need_w:.1f}px > {w:.1f}px"
                )

        needed_h = header_h + 6.0 + len(norm_fields) * row_h + pad_b
        if h is None:
            actual_h = math.ceil(needed_h)
        else:
            if needed_h > h + 2.0:
                raise LayoutError(f"ER 表 '{table}' 高度溢出: 需要 {needed_h:.1f}px > {h:.1f}px")
            actual_h = h

        node = Node(x, y, w, actual_h, role=role, label=table)
        self._nodes.append(node)

        dash_attr = ' stroke-dasharray="6 4"' if logical else ""
        header_fill = PALETTE["DEEP_SEA"] if role == "server" else (
            PALETTE["RUST"] if role == "security" else (
                PALETTE["MUTED"] if role == "neutral" else PALETTE["GOLD_STROKE"]
            )
        )
        if role == "client":
            header_fill = PALETTE["PRIMARY"]

        els = [
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{actual_h:.1f}" rx="9" '
            f'fill="{PALETTE["SURFACE"]}" stroke="{st.stroke}" stroke-width="1.5"{dash_attr}/>',
            # 顶部表头色带
            f'<path d="M {x + 9:.1f} {y:.1f} H {x + w - 9:.1f} '
            f'Q {x + w:.1f} {y:.1f} {x + w:.1f} {y + 9:.1f} '
            f'V {y + header_h:.1f} H {x:.1f} V {y + 9:.1f} '
            f'Q {x:.1f} {y:.1f} {x + 9:.1f} {y:.1f} Z" fill="{header_fill}"/>',
            self._text_el(
                x + pad_x,
                y + 22.5,
                table,
                size=16.0,
                family="mono",
                fill=PALETTE["ON_DARK"],
                weight=700,
            ),
        ]
        if badge:
            bw = measure_text(badge, 15.0, bold=True, mono=True) + 14.0
            bx = x + w - pad_x - bw
            els.append(
                f'<rect x="{bx:.1f}" y="{y + 6:.1f}" width="{bw:.1f}" height="22" rx="11" '
                f'fill="{PALETTE["PAPER"]}" fill-opacity="0.92"/>'
            )
            els.append(
                self._text_el(
                    bx + bw / 2.0,
                    y + 21.5,
                    badge,
                    size=15.0,
                    family="mono",
                    fill=PALETTE["DEEP_SEA"],
                    weight=700,
                    anchor="middle",
                )
            )

        cur_y = y + header_h + 6.0
        for idx, (tag, desc) in enumerate(norm_fields):
            if idx % 2 == 1:
                els.append(
                    f'<rect x="{x + 2:.1f}" y="{cur_y:.1f}" width="{w - 4:.1f}" height="{row_h:.1f}" '
                    f'fill="{PALETTE["SOFT_BAND"]}" opacity="0.65"/>'
                )
            tx = x + pad_x
            if tag:
                tag_bg = PALETTE["GOLD_STRONG"] if tag == "PK" else (
                    PALETTE["BLUE_TINT"] if tag == "FK" else PALETTE["RUST_TINT"]
                )
                tag_fg = PALETTE["DEEP_SEA"] if tag != "UK" else PALETTE["RUST_INK"]
                els.append(
                    f'<rect x="{tx:.1f}" y="{cur_y + 3:.1f}" width="36" height="19" rx="4" '
                    f'fill="{tag_bg}"/>'
                )
                els.append(
                    self._text_el(
                        tx + 18,
                        cur_y + 16.5,
                        tag,
                        size=15.0,
                        family="mono",
                        fill=tag_fg,
                        weight=700,
                        anchor="middle",
                    )
                )
                tx += 44.0
            els.append(
                self._text_el(
                    tx,
                    cur_y + 17.5,
                    desc,
                    size=15.5,
                    family="mono",
                    fill=PALETTE["INK"],
                )
            )
            cur_y += row_h

        self._layer_nodes.append("\n".join(els))
        return node

    def diamond(
        self,
        cx: float,
        cy: float,
        w: float,
        h: float,
        title: str,
        *,
        role: str = "security",
        size: float = 16.0,
    ) -> Node:
        """绘制活动图决策菱形。"""
        st = ROLE_STYLES[role]
        self._roles_used.add(role)
        x, y = cx - w / 2.0, cy - h / 2.0
        node = Node(x, y, w, h, role=role, label=title)
        self._nodes.append(node)
        pts = f"{cx:.1f},{y:.1f} {x + w:.1f},{cy:.1f} {cx:.1f},{y + h:.1f} {x:.1f},{cy:.1f}"
        lines = wrap_text(title, size, w * 0.62, bold=True)
        lh = size * 1.22
        start_y = cy - (len(lines) - 1) * lh / 2.0 + size * 0.35
        els = [
            f'<polygon points="{pts}" fill="{st.fill}" stroke="{st.stroke}" stroke-width="1.6"/>'
        ]
        for i, ln in enumerate(lines):
            els.append(
                self._text_el(
                    cx,
                    start_y + i * lh,
                    ln,
                    size=size,
                    family="sans",
                    fill=st.text,
                    weight=700,
                    anchor="middle",
                )
            )
        self._layer_nodes.append("\n".join(els))
        return node

    def note(
        self,
        x: float,
        y: float,
        w: float,
        h: float | None,
        title: str,
        lines: Sequence[str],
        *,
        role: str = "neutral",
        size: float = 16.0,
    ) -> Node:
        """绘制轻量侧边说明/边界注记框（左侧 3px 色条，无阴影）。"""
        st = ROLE_STYLES[role]
        if role != "neutral":
            self._roles_used.add(role)
        pad = 12.0
        inner_w = w - 2 * pad - 4
        wrapped: list[str] = []
        for ln in lines:
            wrapped.extend(wrap_text(ln, size, inner_w))
        needed_h = pad * 2 + 24.0 + len(wrapped) * (size * 1.36)
        actual_h = math.ceil(needed_h) if h is None else h
        if h is not None and needed_h > h + 2.0:
            raise LayoutError(f"注记框 '{title}' 溢出: 需要 {needed_h:.1f}px > {h:.1f}px")

        node = Node(x, y, w, actual_h, role=role, label=title)
        self._nodes.append(node)
        fill = PALETTE["SURFACE"] if role == "neutral" else st.fill
        bar = PALETTE["DEEP_SEA"] if role == "neutral" else st.stroke
        els = [
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{actual_h:.1f}" rx="8" '
            f'fill="{fill}" stroke="{PALETTE["HAIRLINE"]}" stroke-width="1.0"/>',
            f'<rect x="{x:.1f}" y="{y:.1f}" width="4" height="{actual_h:.1f}" rx="2" fill="{bar}"/>',
            self._text_el(
                x + pad + 4,
                y + pad + 15,
                title,
                size=16.5,
                family="sans",
                fill=PALETTE["RUST_INK"] if role == "security" else PALETTE["DEEP_SEA"],
                weight=700,
            ),
        ]
        cy = y + pad + 26
        for ln in wrapped:
            els.append(
                self._text_el(
                    x + pad + 4,
                    cy + size * 0.88,
                    ln,
                    size=size,
                    family="sans",
                    fill=st.text if role == "security" else PALETTE["MUTED"],
                )
            )
            cy += size * 1.36
        self._layer_nodes.append("\n".join(els))
        return node

    def pill(
        self,
        x: float,
        y: float,
        text: str,
        *,
        role: str = "neutral",
        anchor: Literal["left", "center", "right"] = "center",
        size: float = 16.0,
        mono: bool = False,
        track_overlap: bool = True,
    ) -> Pill:
        """绘制圆角胶囊标签（自动测宽并注册占位）。"""
        st = ROLE_STYLES[role]
        if role != "neutral":
            self._roles_used.add(role)
        w = math.ceil(measure_text(text, size, bold=True, mono=mono) + 22.0)
        h = math.ceil(size * 1.65)
        if anchor == "center":
            bx = x - w / 2.0
        elif anchor == "right":
            bx = x - w
        else:
            bx = x
        by = y - h / 2.0
        p = Pill(bx, by, w, h, text=text, role=role)
        if track_overlap:
            self._pills.append(p)
        fill = PALETTE["SURFACE"] if role == "neutral" else st.fill
        stroke = st.stroke
        fg = PALETTE["RUST_INK"] if role == "security" else (
            PALETTE["DEEP_SEA"] if role in ("highlight", "neutral") else st.text
        )
        els = [
            f'<rect x="{bx:.1f}" y="{by:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{h / 2:.1f}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="1.2"/>',
            self._text_el(
                bx + w / 2.0,
                by + h * 0.68,
                text,
                size=size,
                family="mono" if mono else "sans",
                fill=fg,
                weight=600,
                anchor="middle",
            ),
        ]
        self._layer_labels.append("\n".join(els))
        return p

    def _place_edge_label(
        self,
        points: Sequence[tuple[float, float]],
        label: str,
        kind: str,
        label_at: float,
        label_offset: tuple[float, float] = (0.0, 0.0),
    ) -> BBox:
        est = EDGE_STYLES[kind]
        size = 16.0
        lw = math.ceil(measure_text(label, size, bold=True) + 18.0)
        lh = 25.0

        # 按折线总长插值，优先寻找与现有节点/标签不冲突的位置
        segs: list[tuple[tuple[float, float], tuple[float, float], float]] = []
        total_len = 0.0
        for i in range(len(points) - 1):
            d = math.hypot(points[i + 1][0] - points[i][0], points[i + 1][1] - points[i][1])
            if d > 1.0:
                segs.append((points[i], points[i + 1], d))
                total_len += d

        def point_at(t: float) -> tuple[float, float]:
            target = max(0.0, min(1.0, t)) * total_len
            acc = 0.0
            for a, b, d in segs:
                if acc + d >= target:
                    u = (target - acc) / d if d > 0 else 0.5
                    return (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
                acc += d
            return points[-1]

        candidates = [
            (label_at, 0.0),
            (0.5, 0.0),
            (label_at, -22.0),
            (label_at, 22.0),
            (0.35, 0.0),
            (0.65, 0.0),
            (0.5, -24.0),
            (0.5, 24.0),
            (0.25, 0.0),
            (0.75, 0.0),
        ]
        best_box: BBox | None = None
        for t, dy in candidates:
            cx, cy = point_at(t)
            cx += label_offset[0]
            cy += label_offset[1] + dy
            box = BBox(cx - lw / 2.0, cy - lh / 2.0, lw, lh)
            clash = any(box.intersects(n, 2.0) for n in self._nodes) or any(
                box.intersects(b, 2.0) for b in self._edge_labels
            )
            if best_box is None:
                best_box = box
            if not clash and self.safe_area.contains_box(box):
                best_box = box
                break

        assert best_box is not None
        self._edge_labels.append(best_box)
        els = [
            f'<rect x="{best_box.x:.1f}" y="{best_box.y:.1f}" width="{best_box.w:.1f}" '
            f'height="{best_box.h:.1f}" rx="12.5" fill="{PALETTE["PAPER"]}" fill-opacity="0.96" '
            f'stroke="{est.color}" stroke-opacity="0.45" stroke-width="1.0"/>',
            self._text_el(
                best_box.cx,
                best_box.y + 17.5,
                label,
                size=size,
                family="sans",
                fill=est.label_color,
                weight=600,
                anchor="middle",
            ),
        ]
        self._layer_labels.append("\n".join(els))
        return best_box

    def edge(
        self,
        points: Sequence[tuple[float, float]],
        *,
        kind: str = "flow",
        label: str | None = None,
        label_at: float = 0.5,
        label_offset: tuple[float, float] = (0.0, 0.0),
        start_marker: Literal["none", "arrow", "dot"] = "none",
        end_marker: Literal["none", "arrow", "dot"] = "arrow",
        radius: float = 8.0,
    ) -> Edge:
        """绘制正交圆角折线（带共享箭头与不透明遮罩胶囊标签）。"""
        if kind not in EDGE_STYLES:
            raise ValueError(f"Unknown edge kind: {kind}")
        est = EDGE_STYLES[kind]
        d = _ortho_path_d(points, radius=radius)
        dash_attr = f' stroke-dasharray="{est.dash[0]} {est.dash[1]}"' if est.dash else ""
        sm = f' marker-start="url(#{est.marker}-start)"' if start_marker == "arrow" else (
            ' marker-start="url(#dot-marker)"' if start_marker == "dot" else ""
        )
        em = f' marker-end="url(#{est.marker})"' if end_marker == "arrow" else (
            ' marker-end="url(#dot-marker)"' if end_marker == "dot" else ""
        )
        self._layer_edges.append(
            f'<path d="{d}" fill="none" stroke="{est.color}" stroke-width="{est.width}" '
            f'stroke-linecap="round" stroke-linejoin="round"{dash_attr}{sm}{em}/>'
        )
        lbox = (
            self._place_edge_label(points, label, kind, label_at, label_offset)
            if label
            else None
        )
        e = Edge(tuple(points), kind, label, lbox)
        self._edges.append(e)
        return e

    def ortho(
        self,
        start: tuple[float, float],
        end: tuple[float, float],
        *,
        kind: str = "flow",
        label: str | None = None,
        avoid: Sequence[BBox] = (),
        label_at: float = 0.5,
        label_offset: tuple[float, float] = (0.0, 0.0),
        via: Sequence[tuple[float, float]] = (),
        prefer: Literal["auto", "hv", "vh"] = "auto",
        start_marker: Literal["none", "arrow", "dot"] = "none",
        end_marker: Literal["none", "arrow", "dot"] = "arrow",
    ) -> Edge:
        """自动正交路由（避开非端点节点）。"""
        if via:
            pts = [start, *via, end]
            return self.edge(
                pts,
                kind=kind,
                label=label,
                label_at=label_at,
                label_offset=label_offset,
                start_marker=start_marker,
                end_marker=end_marker,
            )

        obstacles = [
            b
            for b in (avoid if avoid else self._nodes)
            if not _point_near_box(start, b, 10.0) and not _point_near_box(end, b, 10.0)
        ]

        x1, y1 = start
        x2, y2 = end
        if abs(x1 - x2) < 1.0 or abs(y1 - y2) < 1.0:
            candidates = [[start, end]]
        else:
            mx = (x1 + x2) / 2.0
            my = (y1 + y2) / 2.0
            if prefer == "hv":
                candidates = [[start, (x2, y1), end], [start, (mx, y1), (mx, y2), end]]
            elif prefer == "vh":
                candidates = [[start, (x1, y2), end], [start, (x1, my), (x2, my), end]]
            else:
                candidates = [
                    [start, (mx, y1), (mx, y2), end],
                    [start, (x1, my), (x2, my), end],
                    [start, (x2, y1), end],
                    [start, (x1, y2), end],
                ]
            # 增加上方/下方/左右绕行通道候选
            if obstacles:
                min_y = min(b.y for b in obstacles) - 18.0
                max_y = max(b.y2 for b in obstacles) + 18.0
                candidates.append([start, (x1, min_y), (x2, min_y), end])
                candidates.append([start, (x1, max_y), (x2, max_y), end])

        chosen = candidates[0]
        for cand in candidates:
            hit = False
            for i in range(len(cand) - 1):
                if any(_segment_hits_box(cand[i], cand[i + 1], ob) for ob in obstacles):
                    hit = True
                    break
            if not hit:
                chosen = cand
                break

        return self.edge(
            chosen,
            kind=kind,
            label=label,
            label_at=label_at,
            label_offset=label_offset,
            start_marker=start_marker,
            end_marker=end_marker,
        )

    def sequence_frame(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        title: str,
        participants: Sequence[tuple[str, str, str]],
        *,
        right_gutter: float = 0.0,
    ) -> dict[str, Lifeline]:
        """绘制统一风格的序列图分区与参与者生命线。

        participants: [(id, label, role), ...]
        right_gutter: 为右侧备注栏预留的宽度（生命线自动分布在左侧主序列区）。
        """
        frame_idx = len(self._seq_frames)
        frame_box = BBox(x, y, w, h)
        self._seq_frames.append(frame_box)
        self._panels.append(frame_box)
        self._seq_messages_by_frame[frame_idx] = []

        els = [
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="12" '
            f'fill="{PALETTE["SURFACE"]}" fill-opacity="0.90" stroke="{PALETTE["HAIRLINE"]}" stroke-width="1.2"/>',
            # 左上角区标题标牌
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{min(w - 20, measure_text(title, 16.5, bold=True) + 28):.1f}" '
            f'height="30" rx="8" fill="{PALETTE["DEEP_SEA"]}"/>',
            self._text_el(
                x + 14,
                y + 20.5,
                title,
                size=16.0,
                family="sans",
                fill=PALETTE["ON_DARK"],
                weight=700,
            ),
        ]

        seq_w = w - right_gutter - 24.0
        n = len(participants)
        if n < 2:
            raise LayoutError(f"序列区 '{title}' 至少需要 2 个参与者")

        col_w = seq_w / n
        box_w = min(174.0, col_w - 14.0)
        box_h = 46.0
        box_y = y + 40.0
        life_top = box_y + box_h
        life_bottom = y + h - 14.0

        result: dict[str, Lifeline] = {}
        for idx, (pid, plabel, prole) in enumerate(participants):
            st = ROLE_STYLES[prole]
            self._roles_used.add(prole)
            cx = x + 12.0 + col_w * (idx + 0.5)
            bx = cx - box_w / 2.0
            # 生命线虚线
            els.append(
                f'<line x1="{cx:.1f}" y1="{life_top:.1f}" x2="{cx:.1f}" y2="{life_bottom:.1f}" '
                f'stroke="{st.stroke}" stroke-opacity="0.45" stroke-width="1.4" stroke-dasharray="5 5"/>'
            )
            # 参与者头盒
            dash_attr = ' stroke-dasharray="5 3"' if st.dash else ""
            els.append(
                f'<rect x="{bx:.1f}" y="{box_y:.1f}" width="{box_w:.1f}" height="{box_h:.1f}" rx="8" '
                f'fill="{st.fill}" stroke="{st.stroke}" stroke-width="1.5"{dash_attr}/>'
            )
            p_lines = wrap_text(plabel, 15.5, box_w - 14.0, bold=True)
            if len(p_lines) > 2:
                raise LayoutError(f"参与者标签过长超过 2 行: {plabel}")
            if len(p_lines) == 1:
                els.append(
                    self._text_el(
                        cx,
                        box_y + 28.5,
                        p_lines[0],
                        size=15.5,
                        family="sans",
                        fill=PALETTE["DEEP_SEA"] if prole != "security" else PALETTE["RUST_INK"],
                        weight=700,
                        anchor="middle",
                    )
                )
            else:
                els.append(
                    self._text_el(
                        cx,
                        box_y + 19.5,
                        p_lines[0],
                        size=15.0,
                        family="sans",
                        fill=PALETTE["DEEP_SEA"] if prole != "security" else PALETTE["RUST_INK"],
                        weight=700,
                        anchor="middle",
                    )
                )
                els.append(
                    self._text_el(
                        cx,
                        box_y + 37.5,
                        p_lines[1],
                        size=15.0,
                        family="sans",
                        fill=PALETTE["MUTED"],
                        weight=600,
                        anchor="middle",
                    )
                )
            lf = Lifeline(pid, cx, life_top, life_bottom, prole, frame_idx)
            self._lifelines[pid] = lf
            result[pid] = lf

        self._layer_seq_bg.append("\n".join(els))
        return result

    def seq_activation(
        self,
        participant: str | Lifeline,
        y0: float,
        y1: float,
        *,
        width: float = 10.0,
        role: str = "client",
    ) -> BBox:
        """在指定生命线上绘制激活条。"""
        lf = self._lifelines[participant] if isinstance(participant, str) else participant
        if y0 < lf.top - 1.0 or y1 > lf.bottom + 1.0 or y1 <= y0:
            raise LayoutError(
                f"激活条越出生命线范围 ({lf.id}: {y0:.1f}..{y1:.1f} vs {lf.top:.1f}..{lf.bottom:.1f})"
            )
        st = ROLE_STYLES[role]
        box = BBox(lf.x - width / 2.0, y0, width, y1 - y0)
        self._seq_activations.append((lf.id, box))
        self._layer_seq_bg.append(
            f'<rect x="{box.x:.1f}" y="{box.y:.1f}" width="{box.w:.1f}" height="{box.h:.1f}" rx="3" '
            f'fill="{st.fill}" stroke="{st.stroke}" stroke-width="1.3"/>'
        )
        return box

    def seq_message(
        self,
        seq: int,
        src: str | Lifeline,
        dst: str | Lifeline,
        y: float,
        label: str,
        *,
        kind: str = "call",
    ) -> Edge:
        """在两条生命线之间绘制带编号徽标的序列消息。"""
        lf_s = self._lifelines[src] if isinstance(src, str) else src
        lf_d = self._lifelines[dst] if isinstance(dst, str) else dst
        if seq in self._seq_nums_seen:
            self._errors.append(f"序列消息编号重复: {seq}")
        self._seq_nums_seen.add(seq)
        if lf_s.frame_idx != lf_d.frame_idx:
            raise LayoutError(f"序列消息 #{seq} 跨越了不同序列区")
        if y < lf_s.top + 8.0 or y > lf_s.bottom - 8.0:
            raise LayoutError(f"序列消息 #{seq} y={y:.1f} 越出生命线范围")

        self._seq_messages_by_frame[lf_s.frame_idx].append((seq, y))
        est = EDGE_STYLES[kind]
        direction = 1.0 if lf_d.x >= lf_s.x else -1.0
        x1 = lf_s.x + direction * 6.0
        x2 = lf_d.x - direction * 8.0
        dash_attr = f' stroke-dasharray="{est.dash[0]} {est.dash[1]}"' if est.dash else ""
        self._layer_edges.append(
            f'<line x1="{x1:.1f}" y1="{y:.1f}" x2="{x2:.1f}" y2="{y:.1f}" '
            f'stroke="{est.color}" stroke-width="{est.width}" marker-end="url(#{est.marker})"{dash_attr}/>'
        )

        # 编号圆标 + 遮罩文字，位于箭线上方 6px
        badge_r = 10.5
        mid_x = (lf_s.x + lf_d.x) / 2.0
        txt_w = measure_text(label, 15.5, bold=(kind in ("call", "flow", "security")))
        total_w = badge_r * 2 + 6 + txt_w + 14
        pill_x = mid_x - total_w / 2.0
        pill_y = y - 27.0
        lbox = BBox(pill_x, pill_y, total_w, 23.0)
        self._edge_labels.append(lbox)

        badge_cx = pill_x + 4 + badge_r
        badge_cy = pill_y + 11.5
        badge_fill = PALETTE["GOLD_STRONG"] if kind == "flow" else (
            PALETTE["RUST"] if kind == "security" else PALETTE["DEEP_SEA"]
        )
        badge_fg = PALETTE["DEEP_SEA"] if kind == "flow" else PALETTE["ON_DARK"]

        els = [
            f'<rect x="{lbox.x:.1f}" y="{lbox.y:.1f}" width="{lbox.w:.1f}" height="{lbox.h:.1f}" rx="11.5" '
            f'fill="{PALETTE["PAPER"]}" fill-opacity="0.96"/>',
            f'<circle cx="{badge_cx:.1f}" cy="{badge_cy:.1f}" r="{badge_r:.1f}" fill="{badge_fill}"/>',
            self._text_el(
                badge_cx,
                badge_cy + 5.0,
                str(seq),
                size=15.0,
                family="mono",
                fill=badge_fg,
                weight=700,
                anchor="middle",
            ),
            self._text_el(
                badge_cx + badge_r + 6.0,
                pill_y + 16.5,
                label,
                size=15.5,
                family="sans",
                fill=est.label_color,
                weight=600 if kind != "return" else 400,
            ),
        ]
        self._layer_labels.append("\n".join(els))
        e = Edge(((x1, y), (x2, y)), kind, label, lbox)
        self._edges.append(e)
        return e

    def legend(
        self,
        x: float,
        y: float,
        keys: Sequence[str],
        *,
        cols: int = 4,
    ) -> BBox:
        """在指定位置（通常底部页脚带上方或内嵌页脚区）绘制共享语义图例。"""
        if not keys:
            return BBox(x, y, 0, 0)
        items: list[tuple[str, str, str, float]] = []
        for k in keys:
            if k not in LEGEND_KEYS:
                raise ValueError(f"Unknown legend key: {k}")
            self._legend_keys_used.add(k)
            kind, skey, lbl = LEGEND_KEYS[k]
            w = 34.0 + measure_text(lbl, 15.0) + 18.0
            items.append((kind, skey, lbl, w))

        rows = math.ceil(len(items) / cols)
        col_widths = [0.0] * cols
        for idx, (_, _, _, w) in enumerate(items):
            c = idx % cols
            col_widths[c] = max(col_widths[c], w)
        total_w = sum(col_widths) + 20.0
        row_h = 24.0
        total_h = rows * row_h + 12.0
        box = BBox(x, y, total_w, total_h)
        self._legend_boxes.append(box)

        els = [
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{total_w:.1f}" height="{total_h:.1f}" rx="8" '
            f'fill="{PALETTE["SURFACE"]}" fill-opacity="0.94" stroke="{PALETTE["HAIRLINE"]}" stroke-width="1.0"/>'
        ]
        for idx, (lkind, skey, lbl, _) in enumerate(items):
            r = idx // cols
            c = idx % cols
            ix = x + 12.0 + sum(col_widths[:c])
            iy = y + 6.0 + r * row_h
            if lkind == "role":
                st = ROLE_STYLES[skey]
                dash_attr = f' stroke-dasharray="{st.dash[0]} {st.dash[1]}"' if st.dash else ""
                els.append(
                    f'<rect x="{ix:.1f}" y="{iy + 4:.1f}" width="22" height="14" rx="4" '
                    f'fill="{st.fill}" stroke="{st.stroke}" stroke-width="1.4"{dash_attr}/>'
                )
            elif lkind == "boundary":
                els.append(
                    f'<rect x="{ix:.1f}" y="{iy + 4:.1f}" width="22" height="14" rx="4" '
                    f'fill="{PALETTE["RUST_TINT"]}" stroke="{PALETTE["RUST"]}" stroke-width="1.6" stroke-dasharray="4 3"/>'
                )
            else:
                est = EDGE_STYLES[skey]
                dash_attr = f' stroke-dasharray="{est.dash[0]} {est.dash[1]}"' if est.dash else ""
                els.append(
                    f'<line x1="{ix:.1f}" y1="{iy + 11:.1f}" x2="{ix + 22:.1f}" y2="{iy + 11:.1f}" '
                    f'stroke="{est.color}" stroke-width="2.0"{dash_attr}/>'
                )
            els.append(
                self._text_el(ix + 28.0, iy + 16.0, lbl, size=15.0, family="sans", fill=PALETTE["MUTED"])
            )

        self._layer_legend.append("\n".join(els))
        return box

    def validate(self, *, strict: bool = True) -> list[str]:
        """几何、文字、连线穿框与语义规范自检。"""
        errors = list(self._errors)
        canvas_bounds = BBox(
            CHROME["side"] - 4,
            CHROME["header"] + 4,
            self.width - 2 * CHROME["side"] + 8,
            self.height - CHROME["header"] - CHROME["bottom"] - 4,
        )

        # 1. 安全区越界检查
        for n in self._nodes:
            if not canvas_bounds.contains_box(n):
                errors.append(f"节点越出安全区: {n.label!r} ({n.x:.0f},{n.y:.0f},{n.x2:.0f},{n.y2:.0f})")
        for p in self._pills:
            if not canvas_bounds.contains_box(p):
                errors.append(f"胶囊越出安全区: {p.text!r}")

        # 2. 节点之间重叠检查（留 4px 间隙）
        for i in range(len(self._nodes)):
            for j in range(i + 1, len(self._nodes)):
                a, b = self._nodes[i], self._nodes[j]
                if a.intersects(b, 3.0):
                    errors.append(f"节点重叠: {a.label!r} 与 {b.label!r}")

        # 3. 胶囊之间及胶囊与图例重叠检查
        for i in range(len(self._pills)):
            for j in range(i + 1, len(self._pills)):
                if self._pills[i].intersects(self._pills[j], 2.0):
                    errors.append(f"胶囊重叠: {self._pills[i].text!r} 与 {self._pills[j].text!r}")
        for lb in self._legend_boxes:
            for n in self._nodes:
                if lb.intersects(n, 2.0):
                    errors.append(f"图例与节点重叠: {n.label!r}")

        # 3b. 连线标签与节点/其他连线标签重叠检查
        for e in self._edges:
            if e.label_box is None:
                continue
            for n in self._nodes:
                if e.label_box.intersects(n, 1.0):
                    errors.append(f"连线标签 {e.label!r} 与节点 {n.label!r} 重叠")
        for i in range(len(self._edge_labels)):
            for j in range(i + 1, len(self._edge_labels)):
                if self._edge_labels[i].intersects(self._edge_labels[j], 1.0):
                    errors.append(f"连线标签之间发生重叠 (idx={i}, {j})")

        # 4. 连线穿非端点节点检查
        for e in self._edges:
            if len(e.points) < 2:
                continue
            start_pt, end_pt = e.points[0], e.points[-1]
            for i in range(len(e.points) - 1):
                for n in self._nodes:
                    if _point_near_box(start_pt, n, 14.0) or _point_near_box(end_pt, n, 14.0):
                        continue
                    if _segment_hits_box(e.points[i], e.points[i + 1], n, margin=1.0):
                        errors.append(f"连线穿透节点 {n.label!r} (edge={e.label or e.kind})")

        # 5. 序列消息纵向递增与最小行距检查（>= 38px 告警/报错）
        for fidx, msgs in self._seq_messages_by_frame.items():
            prev_y = None
            prev_seq = None
            for seq, my in msgs:
                if prev_y is not None:
                    if my <= prev_y:
                        errors.append(f"序列区 {fidx} 消息 #{seq} y={my:.1f} 未严格递增 (前一条 #{prev_seq} y={prev_y:.1f})")
                    elif my - prev_y < 40.0:
                        errors.append(f"序列区 {fidx} 消息 #{prev_seq}->#{seq} 间距过小 ({my - prev_y:.1f}px < 40px)")
                prev_y, prev_seq = my, seq

        # 6. 高亮节制检查与多角色图例检查
        if self._highlight_count > 3:
            errors.append(f"highlight 节点过多 ({self._highlight_count} > 3)，违背视觉节制原则")
        non_neutral = {r for r in self._roles_used if r != "neutral"}
        if len(non_neutral) >= 2 and not self._legend_boxes:
            errors.append("多语义角色图版缺少共享图例 legend()")

        if strict and errors:
            raise LayoutError(f"[{self.fig_id}] 校验失败 ({len(errors)} 项):\n- " + "\n- ".join(errors))
        return errors

    def render(self) -> str:
        """输出完整纯矢量 SVG 字符串。"""
        W, H = self.width, self.height
        sx = CHROME["side"]
        meta = FIG_META.get(self.fig_id, {})
        num_badge = meta.get("num", self.fig_id)

        defs = f"""  <defs>
    <pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="12" cy="12" r="1.15" fill="{PALETTE["DOT_GRID"]}" opacity="0.58"/>
    </pattern>
    <marker id="arrow-primary" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="{PALETTE["PRIMARY"]}"/>
    </marker>
    <marker id="arrow-deep" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="{PALETTE["DEEP_SEA"]}"/>
    </marker>
    <marker id="arrow-muted" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="{PALETTE["MUTED"]}"/>
    </marker>
    <marker id="arrow-gold" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="{PALETTE["GOLD_STROKE"]}"/>
    </marker>
    <marker id="arrow-rust" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="{PALETTE["RUST"]}"/>
    </marker>
    <marker id="dot-marker" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="5" markerHeight="5">
      <circle cx="4" cy="4" r="3" fill="{PALETTE["DEEP_SEA"]}"/>
    </marker>
  </defs>"""

        # 顶部出版物眉签 + 衬线标题 + 暖金细锚点
        header_els = [
            # 顶部极细深海蓝装饰条
            f'<rect x="0" y="0" width="{W}" height="4" fill="{PALETTE["DEEP_SEA"]}"/>',
            f'<rect x="{sx}" y="20" width="4" height="52" rx="2" fill="{PALETTE["GOLD"]}"/>',
            self._text_el(
                sx + 14,
                34,
                self.eyebrow,
                size=15.0,
                family="mono",
                fill=PALETTE["PRIMARY"],
                weight=700,
                letter_spacing=1.0,
            ),
            self._text_el(
                sx + 14,
                67,
                self.title,
                size=30.0,
                family="serif",
                fill=PALETTE["DEEP_SEA"],
                weight=700,
            ),
            # 右侧出版物编号与日期
            self._text_el(
                W - sx,
                34,
                self.date_tag,
                size=15.0,
                family="mono",
                fill=PALETTE["MUTED"],
                anchor="end",
            ),
        ]
        if self.subtitle:
            header_els.append(
                self._text_el(
                    W - sx,
                    64,
                    self.subtitle,
                    size=16.0,
                    family="sans",
                    fill=PALETTE["MUTED"],
                    anchor="end",
                )
            )
        else:
            header_els.append(
                self._text_el(
                    W - sx,
                    64,
                    num_badge,
                    size=16.0,
                    family="mono",
                    fill=PALETTE["DEEP_SEA"],
                    weight=700,
                    anchor="end",
                )
            )
        header_els.append(
            f'<line x1="{sx}" y1="{CHROME["header"]}" x2="{W - sx}" y2="{CHROME["header"]}" '
            f'stroke="{PALETTE["HAIRLINE"]}" stroke-width="1.2"/>'
        )

        # 底部细线页脚
        fy = H - CHROME["bottom"]
        footer_els = [
            f'<line x1="{sx}" y1="{fy - 18}" x2="{W - sx}" y2="{fy - 18}" '
            f'stroke="{PALETTE["HAIRLINE"]}" stroke-width="1.0"/>',
            self._text_el(sx, fy, self.footer_left, size=15.0, family="sans", fill=PALETTE["MUTED"]),
            self._text_el(
                W - sx,
                fy,
                f"问途 AskWay 0.5.0 · {num_badge}",
                size=15.0,
                family="mono",
                fill=PALETTE["MUTED"],
                anchor="end",
            ),
        ]

        sections = [
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
            defs,
            f'  <rect width="{W}" height="{H}" fill="{PALETTE["PAPER"]}"/>',
            f'  <rect x="{sx}" y="{CHROME["header"] + 4}" width="{W - 2 * sx}" '
            f'height="{H - CHROME["header"] - CHROME["bottom"] - 26}" fill="url(#dot-grid)"/>',
            '  <g id="chrome-header">\n    ' + "\n    ".join(header_els) + "\n  </g>",
            '  <g id="layer-panels">\n    ' + "\n    ".join(self._layer_panels) + "\n  </g>",
            '  <g id="layer-seq-bg">\n    ' + "\n    ".join(self._layer_seq_bg) + "\n  </g>",
            '  <g id="layer-edges">\n    ' + "\n    ".join(self._layer_edges) + "\n  </g>",
            '  <g id="layer-nodes">\n    ' + "\n    ".join(self._layer_nodes) + "\n  </g>",
            '  <g id="layer-labels">\n    ' + "\n    ".join(self._layer_labels) + "\n  </g>",
            '  <g id="layer-legend">\n    ' + "\n    ".join(self._layer_legend) + "\n  </g>",
            '  <g id="chrome-footer">\n    ' + "\n    ".join(footer_els) + "\n  </g>",
            "</svg>",
        ]
        return "\n".join(sections) + "\n"

    def save(
        self,
        svg_path: str | Path,
        png_path: str | Path,
        *,
        zoom: int = 2,
        strict: bool = True,
    ) -> tuple[int, int]:
        """校验后写入 SVG，并用 rsvg-convert 导出 2× 高清 PNG，校验精确像素尺寸。"""
        self.validate(strict=strict)
        svg_p = Path(svg_path)
        png_p = Path(png_path)
        svg_p.parent.mkdir(parents=True, exist_ok=True)
        png_p.parent.mkdir(parents=True, exist_ok=True)

        svg_text = self.render()
        if "<image" in svg_text:
            raise LayoutError(f"[{self.fig_id}] SVG 中禁止嵌入 <image> 位图元素")
        svg_p.write_text(svg_text, encoding="utf-8")

        cmd = [
            "rsvg-convert",
            "--zoom",
            str(zoom),
            "--dpi-x",
            str(96 * zoom),
            "--dpi-y",
            str(96 * zoom),
            "-o",
            str(png_p),
            str(svg_p),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True)
        if proc.returncode != 0:
            raise RuntimeError(f"rsvg-convert 失败: {proc.stderr.strip()}")

        pw, ph = read_png_size(png_p)
        exp_w, exp_h = self.width * zoom, self.height * zoom
        if (pw, ph) != (exp_w, exp_h):
            raise LayoutError(
                f"[{self.fig_id}] PNG 尺寸不符: 实际 {pw}×{ph}, 预期 {exp_w}×{exp_h}"
            )
        return (pw, ph)


def read_png_size(path: Path) -> tuple[int, int]:
    """仅用标准库读取 PNG IHDR 宽高。"""
    data = path.read_bytes()
    if len(data) < 24 or data[:8] != b"\x89PNG\r\n\x1a\n":
        raise LayoutError(f"非合法 PNG 文件: {path}")
    w, h = struct.unpack(">II", data[16:24])
    return (w, h)


def _self_test() -> None:
    """运行 theme.py 内置自检（覆盖卡片、ER、序列图、正交连线、图例与 2× PNG 导出）。"""
    c = Canvas(
        "fig3_2_architecture",
        "SELF-TEST · THEME KERNEL",
        "AskWay 0.5.0 视觉内核自检图版",
        kind="plate",
        subtitle="1600×1000 · 2× PNG 验证",
    )
    c.panel(44, 102, 460, 360, "客户端层", role="client", subtitle="LAN")
    n1 = c.card(66, 152, 416, 120, "client", "Web 规划端", ["React 18 + Vite 5 + MUI 5", "默认 :5173 · /api 代理至 3000"], badge="WEB")
    n2 = c.card(66, 294, 416, 144, "server", "Node 22 / Express 服务", ["11 个业务模块 · 统一响应包装", "鉴权 + 限流 + 单账号并发锁"], stereotype="«module»", badge=":3000")
    t1 = c.erd_table(650, 118, 410, None, "TRIP_VERSION", [
        ("PK", "id · TEXT"),
        ("FK", "user_id → USER.id"),
        ("FK", "journey_id → JOURNEY_GROUP.id"),
        ("UK", "version_no · INTEGER"),
    ], badge="CORE")
    c.note(1100, 118, 456, 140, "数据不落库边界", ["高德路线几何与供应商专有字段绝不落库。", "保存快照仅记录自有估算与用户已确认事实。"], role="security")
    c.ortho(n1.port("right", 0.5, gap=4), t1.port("left", 0.5, gap=4), kind="flow", label="保存不可变版本")
    c.ortho(n2.port("right", 0.5, gap=4), t1.port("bottom", 0.5, gap=4), kind="fk", label="事务写入")

    lf = c.sequence_frame(44, 488, 1512, 370, "序列区自检：商讨确认与版本读取", [
        ("web", "Web / Desktop", "client"),
        ("api", "Express API", "server"),
        ("db", "SQLite 24 表", "storage"),
        ("ext", "高德 / 模型", "external"),
    ], right_gutter=280)
    c.seq_activation("api", 600, 810, role="server")
    c.seq_message(1, "web", "api", 615, "POST /api/plan/generate", kind="call")
    c.seq_message(2, "api", "ext", 665, "在线路线/模型抽取（超时自动降级）", kind="fallback")
    c.seq_message(3, "api", "db", 715, "写入行程版本与保存回执", kind="flow")
    c.seq_message(4, "api", "web", 765, "200 { code: 0, versionNo }", kind="return")
    c.note(1290, 540, 248, 220, "降级边界", ["无 Key 时回退本地估算与规则引擎。", "业务码 3001–3003 按 HTTP 200 返回。"], role="external")

    c.legend(44, 876, ["client", "server", "storage", "external", "security", "edge_flow", "edge_return", "edge_fallback"], cols=4)

    with tempfile.TemporaryDirectory(prefix="askway-theme-test-") as td:
        svg_p = Path(td) / "selftest.svg"
        png_p = Path(td) / "selftest.png"
        pw, ph = c.save(svg_p, png_p, zoom=2, strict=True)
        print(f"SELF-TEST OK: {pw}x{ph} ({png_p.stat().st_size} bytes)")


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        _self_test()
    else:
        print("AskWay 0.5.0 theme kernel. Run with --self-test to verify.")
