#!/usr/bin/env python3
from __future__ import annotations

import html
import math
import re
import subprocess
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable, Sequence


OUT_DIR = Path(__file__).resolve().parent
WIDTH = 2000
FONT_FAMILY = "Noto Sans CJK SC, sans-serif"

INK = "#1E293B"
MUTED = "#475569"
BORDER = "#CBD5E1"
GROUP_BG = "#F8FAFC"
WHITE = "#FFFFFF"
BLUE = "#185FA5"
BLUE_BG = "#EFF6FF"
GREEN = "#0F6E56"
GREEN_BG = "#ECFDF5"
AMBER = "#B45309"
AMBER_BG = "#FFFBEB"
SLATE_BG = "#F1F5F9"


class LayoutError(RuntimeError):
    pass


def esc(value: object) -> str:
    return html.escape(str(value), quote=True)


def char_width(ch: str, size: float, bold: bool = False) -> float:
    if ch == "\t":
        return size * 2.0
    if ch == " ":
        return size * 0.34
    if ch in "ilI.,:;|!'`":
        return size * 0.30
    if ch in "mwMW@%&":
        return size * 0.86
    if ch.isdigit():
        return size * 0.58
    if ch.isupper():
        return size * 0.67
    if ch.islower():
        return size * 0.55
    if unicodedata.east_asian_width(ch) in {"W", "F", "A"}:
        return size * (0.96 if unicodedata.east_asian_width(ch) == "A" else 1.0)
    return size * 0.50


def text_width(text: str, size: float, bold: bool = False) -> float:
    width = sum(char_width(ch, size, bold) for ch in text)
    return width * (1.055 if bold else 1.035)


_TOKEN_RE = re.compile(
    r"[\u3000-\u303f\uff00-\uffef\u3400-\u9fff]|[^\u3000-\u303f\uff00-\uffef\u3400-\u9fff\s]+|\s+"
)


def _split_oversize(token: str, max_width: float, size: float, bold: bool) -> list[str]:
    camel_breaks = [0]
    for index in range(1, len(token)):
        if token[index].isupper() and (token[index - 1].islower() or token[index - 1].isdigit()):
            camel_breaks.append(index)
    if len(camel_breaks) > 1:
        bounds = camel_breaks + [len(token)]
        segments = [token[bounds[i] : bounds[i + 1]] for i in range(len(bounds) - 1)]
        pieces: list[str] = []
        current = ""
        for segment in segments:
            if text_width(segment, size, bold) > max_width:
                if current:
                    pieces.append(current)
                    current = ""
                pieces.extend(_split_oversize(segment, max_width, size, bold))
                continue
            candidate = current + segment
            if current and text_width(candidate, size, bold) > max_width:
                pieces.append(current)
                current = segment
            else:
                current = candidate
        if current:
            pieces.append(current)
        return pieces
    pieces: list[str] = []
    current = ""
    for ch in token:
        candidate = current + ch
        if current and text_width(candidate, size, bold) > max_width:
            pieces.append(current)
            current = ch
        else:
            current = candidate
    if current:
        pieces.append(current)
    return pieces


def wrap_text(text: str, max_width: float, size: float, bold: bool = False) -> list[str]:
    result: list[str] = []
    for raw_line in str(text).split("\n"):
        if raw_line == "":
            result.append("")
            continue
        tokens = _TOKEN_RE.findall(raw_line)
        line = ""
        for token in tokens:
            if token.isspace():
                candidate = line + " "
                if line and text_width(candidate.rstrip(), size, bold) <= max_width:
                    line = candidate
                continue
            if not line and text_width(token, size, bold) > max_width:
                chunks = _split_oversize(token, max_width, size, bold)
                result.extend(chunks[:-1])
                line = chunks[-1]
                continue
            candidate = line + token
            if text_width(candidate, size, bold) <= max_width:
                line = candidate
                continue
            result.append(line.rstrip())
            line = ""
            if text_width(token, size, bold) > max_width:
                chunks = _split_oversize(token, max_width, size, bold)
                result.extend(chunks[:-1])
                line = chunks[-1]
            else:
                line = token
        result.append(line.rstrip())
    while result and result[-1] == "":
        result.pop()
    closing = "。，、；：！？）》」』】〕，．"
    for index in range(len(result) - 1, 0, -1):
        while result[index] and result[index][0] in closing:
            result[index - 1] += result[index][0]
            result[index] = result[index][1:]
        if not result[index]:
            result.pop(index)
    return result or [""]


class Svg:
    def __init__(self, width: int, height: int):
        self.width = width
        self.height = height
        self.parts: list[str] = [
            '<?xml version="1.0" encoding="UTF-8"?>',
            (
                f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
                f'viewBox="0 0 {width} {height}">'
            ),
            (
                "<style>"
                f"text{{font-family:{FONT_FAMILY};fill:{INK};}}"
                ".small{font-size:13px}.mono{font-family:'Noto Sans Mono CJK SC','DejaVu Sans Mono',monospace}"
                "</style>"
            ),
            f'<rect width="{width}" height="{height}" fill="{WHITE}"/>',
        ]

    def add(self, value: str) -> None:
        self.parts.append(value)

    def rect(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        *,
        fill: str = WHITE,
        stroke: str = BORDER,
        sw: float = 1.2,
        rx: float = 0,
        opacity: float | None = None,
        dash: str | None = None,
    ) -> None:
        attrs = [
            f'x="{x:.2f}"',
            f'y="{y:.2f}"',
            f'width="{w:.2f}"',
            f'height="{h:.2f}"',
            f'fill="{fill}"',
            f'stroke="{stroke}"',
            f'stroke-width="{sw:.2f}"',
        ]
        if rx:
            attrs.append(f'rx="{rx:.2f}"')
        if opacity is not None:
            attrs.append(f'opacity="{opacity:.3f}"')
        if dash:
            attrs.append(f'stroke-dasharray="{dash}"')
        self.add(f"<rect {' '.join(attrs)}/>")

    def line(
        self,
        x1: float,
        y1: float,
        x2: float,
        y2: float,
        *,
        stroke: str = BORDER,
        sw: float = 1.2,
        dash: str | None = None,
        opacity: float | None = None,
    ) -> None:
        attrs = [
            f'x1="{x1:.2f}"',
            f'y1="{y1:.2f}"',
            f'x2="{x2:.2f}"',
            f'y2="{y2:.2f}"',
            f'stroke="{stroke}"',
            f'stroke-width="{sw:.2f}"',
        ]
        if dash:
            attrs.append(f'stroke-dasharray="{dash}"')
        if opacity is not None:
            attrs.append(f'opacity="{opacity:.3f}"')
        self.add(f"<line {' '.join(attrs)}/>")

    def path(
        self,
        points: Sequence[tuple[float, float]],
        *,
        stroke: str = BORDER,
        sw: float = 1.5,
        fill: str = "none",
        dash: str | None = None,
        opacity: float | None = None,
    ) -> None:
        if not points:
            return
        d = "M " + " L ".join(f"{x:.2f} {y:.2f}" for x, y in points)
        attrs = [
            f'd="{d}"',
            f'fill="{fill}"',
            f'stroke="{stroke}"',
            f'stroke-width="{sw:.2f}"',
            'stroke-linejoin="round"',
            'stroke-linecap="round"',
        ]
        if dash:
            attrs.append(f'stroke-dasharray="{dash}"')
        if opacity is not None:
            attrs.append(f'opacity="{opacity:.3f}"')
        self.add(f"<path {' '.join(attrs)}/>")

    def polygon(
        self,
        points: Sequence[tuple[float, float]],
        *,
        fill: str,
        stroke: str,
        sw: float = 1.3,
    ) -> None:
        pts = " ".join(f"{x:.2f},{y:.2f}" for x, y in points)
        self.add(
            f'<polygon points="{pts}" fill="{fill}" stroke="{stroke}" '
            f'stroke-width="{sw:.2f}" stroke-linejoin="round"/>'
        )

    def text(
        self,
        x: float,
        y: float,
        value: str,
        *,
        size: float = 14,
        weight: int = 400,
        fill: str = INK,
        anchor: str = "start",
        italic: bool = False,
        opacity: float | None = None,
        class_name: str | None = None,
    ) -> None:
        attrs = [
            f'x="{x:.2f}"',
            f'y="{y:.2f}"',
            f'font-size="{size:.2f}"',
            f'font-weight="{weight}"',
            f'fill="{fill}"',
            f'text-anchor="{anchor}"',
        ]
        if italic:
            attrs.append('font-style="italic"')
        if opacity is not None:
            attrs.append(f'opacity="{opacity:.3f}"')
        if class_name:
            attrs.append(f'class="{class_name}"')
        self.add(f"<text {' '.join(attrs)}>{esc(value)}</text>")

    def text_lines(
        self,
        x: float,
        top: float,
        lines: Sequence[str],
        *,
        size: float = 14,
        weight: int = 400,
        fill: str = INK,
        anchor: str = "start",
        line_height: float | None = None,
        italic: bool = False,
    ) -> float:
        lh = line_height or size * 1.25
        for index, line in enumerate(lines):
            self.text(
                x,
                top + size + index * lh,
                line,
                size=size,
                weight=weight,
                fill=fill,
                anchor=anchor,
                italic=italic,
            )
        return top + max(len(lines), 1) * lh

    def output(self) -> str:
        return "\n".join(self.parts + ["</svg>"]) + "\n"


def draw_page_header(svg: Svg, figure_no: str, title: str, subtitle: str) -> None:
    svg.text(44, 43, "问途 AskWay 0.5.0 · 系统详细设计", size=15, weight=600, fill=BLUE)
    svg.text(44, 78, f"{figure_no}  {title}", size=27, weight=700)
    svg.text(44, 106, subtitle, size=14.5, fill=MUTED)
    svg.line(44, 123, WIDTH - 44, 123, stroke=BORDER, sw=1.3)


def draw_footer(svg: Svg, height: int, text: str) -> None:
    svg.line(44, height - 34, WIDTH - 44, height - 34, stroke=BORDER, sw=1.0)
    svg.text(44, height - 12, text, size=13, fill=MUTED)


def draw_group(
    svg: Svg,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    *,
    tone: str = "slate",
) -> None:
    fill = GROUP_BG
    stroke = BORDER
    accent = BLUE if tone == "server" else GREEN if tone == "android" else MUTED
    svg.rect(x, y, w, h, fill=fill, stroke=stroke, sw=1.1, rx=12, dash="6 5")
    svg.rect(x + 14, y - 1, text_width(title, 15, True) + 26, 28, fill=fill, stroke="none")
    svg.text(x + 27, y + 19, title, size=15, weight=700, fill=accent)


def draw_arrowhead(
    svg: Svg,
    points: Sequence[tuple[float, float]],
    kind: str,
    color: str,
) -> None:
    if kind == "none" or len(points) < 2:
        return
    x1, y1 = points[-2]
    x2, y2 = points[-1]
    dx, dy = x2 - x1, y2 - y1
    length = math.hypot(dx, dy)
    if length < 0.1:
        return
    ux, uy = dx / length, dy / length
    px, py = -uy, ux
    size = 9.5
    if kind == "filled":
        p1 = (x2, y2)
        p2 = (x2 - ux * size + px * size * 0.48, y2 - uy * size + py * size * 0.48)
        p3 = (x2 - ux * size - px * size * 0.48, y2 - uy * size - py * size * 0.48)
        svg.polygon([p1, p2, p3], fill=color, stroke=color, sw=0.8)
    elif kind == "open":
        p1 = (x2 - ux * size + px * size * 0.5, y2 - uy * size + py * size * 0.5)
        p2 = (x2 - ux * size - px * size * 0.5, y2 - uy * size - py * size * 0.5)
        svg.path([p1, (x2, y2), p2], stroke=color, sw=1.35)
    elif kind == "triangle":
        p2 = (x2 - ux * size * 1.15 + px * size * 0.55, y2 - uy * size * 1.15 + py * size * 0.55)
        p3 = (x2 - ux * size * 1.15 - px * size * 0.55, y2 - uy * size * 1.15 - py * size * 0.55)
        svg.polygon([(x2, y2), p2, p3], fill=WHITE, stroke=color, sw=1.3)


def draw_connector(
    svg: Svg,
    points: Sequence[tuple[float, float]],
    *,
    color: str = MUTED,
    sw: float = 1.5,
    dashed: bool = False,
    arrow: str = "open",
    label: str | None = None,
    label_at: tuple[float, float] | None = None,
    label_width: float = 285,
) -> None:
    svg.path(points, stroke=color, sw=sw, dash="7 5" if dashed else None)
    draw_arrowhead(svg, points, arrow, color)
    if not label:
        return
    if label_at is None:
        x1, y1 = points[0]
        x2, y2 = points[1] if len(points) > 1 else points[0]
        label_at = ((x1 + x2) / 2, (y1 + y2) / 2)
    lines = wrap_text(label, label_width, 13.1)
    line_height = 16
    box_w = max(text_width(line, 13.1) for line in lines) + 14
    box_h = len(lines) * line_height + 7
    cx, cy = label_at
    svg.rect(
        cx - box_w / 2,
        cy - box_h / 2,
        box_w,
        box_h,
        fill=WHITE,
        stroke="none",
        rx=4,
        opacity=0.96,
    )
    svg.text_lines(
        cx,
        cy - box_h / 2 + 2.5,
        lines,
        size=13.1,
        fill=MUTED,
        anchor="middle",
        line_height=line_height,
    )


def draw_connector_label(
    svg: Svg,
    label: str,
    label_at: tuple[float, float],
    label_width: float,
) -> None:
    lines = wrap_text(label, label_width, 13.1)
    line_height = 16
    box_w = max(text_width(line, 13.1) for line in lines) + 14
    box_h = len(lines) * line_height + 7
    cx, cy = label_at
    svg.rect(
        cx - box_w / 2,
        cy - box_h / 2,
        box_w,
        box_h,
        fill=WHITE,
        stroke="none",
        rx=4,
        opacity=0.97,
    )
    svg.text_lines(
        cx,
        cy - box_h / 2 + 2.5,
        lines,
        size=13.1,
        fill=MUTED,
        anchor="middle",
        line_height=line_height,
    )


@dataclass
class ClassNode:
    key: str
    name: str
    x: float
    y: float
    w: float
    h: float
    stereotype: str = ""
    fields: list[str] = field(default_factory=list)
    methods: list[str] = field(default_factory=list)
    tone: str = "server"

    @property
    def left(self) -> float:
        return self.x

    @property
    def right(self) -> float:
        return self.x + self.w

    @property
    def top(self) -> float:
        return self.y

    @property
    def bottom(self) -> float:
        return self.y + self.h

    @property
    def cx(self) -> float:
        return self.x + self.w / 2

    @property
    def cy(self) -> float:
        return self.y + self.h / 2


class ClassDiagram:
    def __init__(self, figure_no: str, title: str, subtitle: str, height: int):
        self.svg = Svg(WIDTH, height)
        self.height = height
        self.nodes: dict[str, ClassNode] = {}
        self.notes: list[tuple[float, float, float, float, str, Sequence[str], str]] = []
        draw_page_header(self.svg, figure_no, title, subtitle)

    def group(self, x: float, y: float, w: float, h: float, title: str, tone: str) -> None:
        draw_group(self.svg, x, y, w, h, title, tone=tone)

    def node(
        self,
        key: str,
        name: str,
        x: float,
        y: float,
        w: float,
        h: float,
        *,
        stereotype: str = "",
        fields: Iterable[str] = (),
        methods: Iterable[str] = (),
        tone: str = "server",
    ) -> ClassNode:
        item = ClassNode(
            key=key,
            name=name,
            x=x,
            y=y,
            w=w,
            h=h,
            stereotype=stereotype,
            fields=list(fields),
            methods=list(methods),
            tone=tone,
        )
        self.nodes[key] = item
        return item

    def _theme(self, tone: str) -> tuple[str, str]:
        if tone == "server":
            return BLUE, BLUE_BG
        if tone == "android":
            return GREEN, GREEN_BG
        if tone == "warning":
            return AMBER, AMBER_BG
        return MUTED, SLATE_BG

    def _node_metrics(self, node: ClassNode) -> tuple[list[str], float, list[list[str]], list[list[str]], float]:
        accent, _ = self._theme(node.tone)
        name_lines = wrap_text(node.name, node.w - 34, 18.0, True)
        name_h = len(name_lines) * 22
        stereo_h = 17 if node.stereotype else 0
        header_h = 13 + stereo_h + name_h + 10
        field_lines = [wrap_text(item, node.w - 22, 13.35) for item in node.fields]
        method_lines = [wrap_text(item, node.w - 22, 13.35) for item in node.methods]
        fields_h = (10 + sum(len(lines) for lines in field_lines) * 17 + 8) if field_lines else 0
        methods_h = (10 + sum(len(lines) for lines in method_lines) * 17 + 9) if method_lines else 0
        needed = header_h + fields_h + methods_h
        if needed > node.h + 0.5:
            raise LayoutError(f"{node.key}: 需要 {needed:.1f}px，框高只有 {node.h:.1f}px")
        if max(text_width(node.name, 18.5, True), text_width(node.stereotype, 13.2, False)) > node.w - 14:
            if not name_lines:
                raise LayoutError(f"{node.key}: 标题为空")
        return name_lines, header_h, field_lines, method_lines, fields_h

    def draw_node(self, node: ClassNode) -> None:
        accent, tint = self._theme(node.tone)
        name_lines, header_h, field_lines, method_lines, fields_h = self._node_metrics(node)
        self.svg.rect(
            node.x,
            node.y,
            node.w,
            node.h,
            fill=WHITE,
            stroke=accent,
            sw=1.35,
            rx=8,
        )
        self.svg.rect(
            node.x,
            node.y,
            node.w,
            header_h,
            fill=tint,
            stroke="none",
            rx=8,
        )
        self.svg.rect(
            node.x,
            node.y + header_h - 7,
            node.w,
            7,
            fill=tint,
            stroke="none",
        )
        self.svg.line(
            node.x,
            node.y + header_h,
            node.right,
            node.y + header_h,
            stroke=accent,
            sw=1.0,
        )
        name_top = node.y + 12
        if node.stereotype:
            self.svg.text(
                node.cx,
                name_top + 12,
                node.stereotype,
                size=13.1,
                fill=accent,
                anchor="middle",
                italic=True,
            )
            name_top += 17
        self.svg.text_lines(
            node.cx,
            name_top,
            name_lines,
            size=18.5,
            weight=700,
            fill=INK,
            anchor="middle",
            line_height=22,
        )
        cursor_y = node.y + header_h
        if field_lines:
            text_y = cursor_y + 9
            for lines in field_lines:
                self.svg.text_lines(
                    node.x + 11,
                    text_y,
                    lines,
                    size=13.35,
                    fill=INK,
                    line_height=17,
                )
                text_y += len(lines) * 17
            cursor_y += fields_h
            if method_lines:
                self.svg.line(node.x, cursor_y, node.right, cursor_y, stroke=BORDER, sw=1.0)
        if method_lines:
            text_y = cursor_y + 8
            for lines in method_lines:
                self.svg.text_lines(
                    node.x + 11,
                    text_y,
                    lines,
                    size=13.35,
                    fill=INK,
                    line_height=17,
                )
                text_y += len(lines) * 17

    def connector(
        self,
        points: Sequence[tuple[float, float]],
        *,
        label: str | None = None,
        label_at: tuple[float, float] | None = None,
        dashed: bool = False,
        arrow: str = "open",
        color: str = MUTED,
        sw: float = 1.5,
        label_width: float = 285,
    ) -> None:
        draw_connector(
            self.svg,
            points,
            color=color,
            sw=sw,
            dashed=dashed,
            arrow=arrow,
            label=label,
            label_at=label_at,
            label_width=label_width,
        )

    def note(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        title: str,
        lines: Sequence[str],
        *,
        tone: str = "warning",
    ) -> None:
        self.notes.append((x, y, w, h, title, list(lines), tone))

    def _draw_note(
        self,
        x: float,
        y: float,
        w: float,
        h: float,
        title: str,
        lines: Sequence[str],
        tone: str,
    ) -> None:
        accent, tint = self._theme(tone)
        self.svg.rect(x, y, w, h, fill=tint, stroke=accent, sw=1.1, rx=7)
        self.svg.text(x + 13, y + 22, title, size=14, weight=700, fill=accent)
        text_top = y + 31
        for line in lines:
            wrapped = wrap_text(line, w - 26, 13.2)
            self.svg.text_lines(x + 13, text_top, wrapped, size=13.2, fill=MUTED, line_height=16)
            text_top += len(wrapped) * 16 + 2
        if text_top > y + h + 1:
            raise LayoutError(f"note {title}: 内容超出框高")

    def render(self, edges: Sequence[tuple[Sequence[tuple[float, float]], dict]]) -> None:
        for points, options in edges:
            line_options = {key: value for key, value in options.items() if key != "label"}
            draw_connector(self.svg, points, label=None, **line_options)
        for node in self.nodes.values():
            self.draw_node(node)
        for note in self.notes:
            self._draw_note(*note)
        for points, options in edges:
            label = options.get("label")
            if not label:
                continue
            label_at = options.get("label_at")
            if label_at is None:
                x1, y1 = points[0]
                x2, y2 = points[1] if len(points) > 1 else points[0]
                label_at = ((x1 + x2) / 2, (y1 + y2) / 2)
            draw_connector_label(
                self.svg,
                str(label),
                label_at,
                float(options.get("label_width", 285)),
            )
        draw_footer(
            self.svg,
            self.height,
            "依据 main@68e5615 的真实源码与公开接口绘制；TypeScript 侧使用「module」构造型，不虚构 ServiceImpl 类。",
        )

    def save(self, filename: str) -> None:
        (OUT_DIR / filename).write_text(self.svg.output(), encoding="utf-8")


def build_fig4_1() -> ClassDiagram:
    d = ClassDiagram(
        "图 4-1",
        "账号认证与多端连接模块类图",
        "认证路由、账号限权、Electron 本地代理与 Android 会话范围的职责边界",
        1620,
    )
    d.group(40, 138, 760, 752, "服务端认证与访问控制", "server")
    d.group(825, 138, 1135, 752, "Windows Desktop 本地连接层", "slate")
    d.group(40, 922, 1920, 630, "Android 账号与会话连接层", "android")

    d.node(
        "auth_routes",
        "auth/routes.ts",
        65,
        190,
        320,
        184,
        stereotype="«module»",
        methods=[
            "authRouter: Router",
            "POST /api/auth/register",
            "POST /api/auth/login",
            "GET /api/auth/me",
        ],
    )
    d.node(
        "auth_middleware",
        "auth/middleware.ts",
        410,
        190,
        360,
        166,
        stereotype="«module»",
        methods=[
            "requireAuth(req, res, next): void",
            "optionalAuth(req, res, next): void",
        ],
    )
    d.node(
        "auth_service",
        "auth/service.ts",
        65,
        400,
        320,
        300,
        stereotype="«module»",
        methods=[
            "register(account, password, nickname)",
            "login(account, password)",
            "verifyToken(token): userId",
            "getUserById(userId)",
            "ensureOwnership(resourceUserId, currentUserId)",
        ],
    )
    d.node(
        "access",
        "experience/access.ts",
        410,
        400,
        360,
        226,
        stereotype="«module»",
        methods=[
            "accountAccess(userId)",
            "requireActiveAccount(userId)",
            "assertAdmin(userId)",
        ],
    )
    d.node(
        "user_table",
        "USER",
        65,
        720,
        320,
        135,
        stereotype="«table»",
        fields=["user_id PK · account UNIQUE", "pwd_hash · pwd_salt", "nickname · created_at · updated_at"],
        tone="data",
    )
    d.node(
        "account_access_table",
        "ACCOUNT_ACCESS",
        410,
        720,
        360,
        135,
        stereotype="«table»",
        fields=["user_id PK · role", "restricted · restriction_reason", "updated_at"],
        tone="data",
    )

    d.node(
        "settings",
        "连接设置页",
        850,
        190,
        260,
        168,
        stereotype="«window»",
        methods=[
            "askwayDesktop.info()",
            "askwayConnection.connect(url)",
        ],
        tone="data",
    )
    d.node(
        "main",
        "main.cjs",
        1130,
        190,
        330,
        238,
        stereotype="«module»",
        methods=[
            "openSettings() · openProduct()",
            "trusted(event) · secureWindow(...)",
            "saveConfig(value)",
            "IPC askway:info/check/settings/connect",
        ],
        tone="data",
    )
    d.node(
        "connection_json",
        "connection.json",
        1480,
        190,
        250,
        132,
        stereotype="«artifact»",
        fields=["serviceUrl", "port"],
        tone="data",
    )
    d.node(
        "product",
        "产品窗口",
        850,
        420,
        260,
        168,
        stereotype="«window»",
        methods=[
            "contextIsolation=true",
            "sandbox=true",
            "按服务 URL 使用独立 partition",
        ],
        tone="data",
    )
    d.node(
        "connection_module",
        "connection.cjs",
        1130,
        460,
        330,
        300,
        stereotype="«module»",
        methods=[
            "normalizeServiceUrl(input)",
            "servicePartition(input)",
            "checkService(input): Promise<Result>",
            "createLocalProxy({webRoot, serviceUrl, onError})",
        ],
        tone="data",
    )
    d.node(
        "local_proxy",
        "LocalProxy",
        1480,
        355,
        250,
        210,
        stereotype="«object»",
        methods=[
            "setService(value)",
            "start(port) · close()",
            "校验 askway-desktop cookie",
            "剥离 cookie/origin/referer",
        ],
        tone="data",
    )
    d.node(
        "remote_node",
        "Node HTTP :3000",
        1480,
        610,
        250,
        118,
        stereotype="«external service»",
        methods=["/api/health", "/api/*"],
        tone="warning",
    )

    d.node(
        "account_fragment",
        "AccountFragment",
        65,
        985,
        390,
        300,
        methods=[
            "authenticate(register: Boolean)",
            "showServerDialog()",
            "readCacheStatus()",
            "render(message: String?)",
        ],
        tone="android",
    )
    d.node(
        "app_prefs",
        "AppPrefs",
        490,
        985,
        390,
        300,
        methods=[
            "session(): SessionContext?",
            "beginAuthentication(account, register)",
            "installSession(origin, token, userId, account)",
            "clearSession() · setServer(raw)",
        ],
        tone="android",
    )
    d.node(
        "trip_repository_auth",
        "TripRepository",
        915,
        985,
        350,
        205,
        methods=[
            "login(...) · register(...)",
            "health()",
            "统一返回 ApiResult",
        ],
        tone="android",
    )
    d.node(
        "api_client",
        "ApiClient",
        1300,
        985,
        330,
        190,
        methods=[
            "createService(origin, token?)",
            "createService(session)",
            "Bearer 注入 · 禁止重定向",
        ],
        tone="android",
    )
    d.node(
        "askway_api",
        "AskWayApi",
        1665,
        985,
        260,
        160,
        stereotype="«interface»",
        methods=["login(...)", "register(...)", "health()"],
        tone="android",
    )
    d.node(
        "session_scope",
        "SessionScope",
        65,
        1325,
        260,
        190,
        stereotype="«data class»",
        fields=["origin · userId", "key=SHA-256(origin + NUL + userId)"],
        methods=["normalizeOrigin(raw)", "of(origin, userId)"],
        tone="android",
    )
    d.node(
        "session_continuity",
        "SessionContinuity",
        355,
        1325,
        250,
        170,
        methods=["canRenew(current, origin, account, register)"],
        tone="android",
    )
    d.note(
        850,
        775,
        560,
        105,
        "本地代理安全边界",
        [
            "产品页 HTML 写入 HttpOnly、SameSite=Strict 的秘密 cookie；",
            "所有 /api/* 先验 cookie，再剥离 hop headers 后转发。",
            "上游失败统一返回 503 {code:5000,data:null,message}，不建本地业务库。",
        ],
        tone="warning",
    )
    d.note(
        930,
        1325,
        700,
        175,
        "会话与请求代次",
        [
            "会话键必须同时绑定服务 origin 与 userId；服务地址变化时先清会话。",
            "切换账号推进 RequestGeneration.epoch，清空 TripSession 与沿途提醒会话。",
            "旧请求晚到不得写入新账号；token 仅保存于 askway_prefs 的私有会话区。",
        ],
        tone="android",
    )

    edges = [
        (
            [(225, 374), (225, 400)],
            dict(label="register / login", label_at=(300, 387), label_width=150),
        ),
        (
            [(385, 270), (410, 270)],
            dict(label="requireAuth", label_at=(398, 256), label_width=105),
        ),
        (
            [(590, 356), (590, 400)],
            dict(label="写入 req.userId 前逐次校验", label_at=(590, 378), label_width=205),
        ),
        (
            [(225, 700), (225, 720)],
            dict(label="SELECT / INSERT", label_at=(305, 710), label_width=130, dashed=True),
        ),
        (
            [(590, 626), (590, 720)],
            dict(label="角色与限制", label_at=(660, 676), label_width=110, dashed=True),
        ),
        (
            [(980, 358), (980, 389), (1130, 389)],
            dict(label="askway:connect", label_at=(1040, 388), label_width=150),
        ),
        (
            [(1260, 428), (1260, 460)],
            dict(label="checkService / createLocalProxy", label_at=(1360, 446), label_width=310),
        ),
        (
            [(1460, 285), (1480, 285)],
            dict(),
        ),
        (
            [(1460, 620), (1480, 590)],
            dict(),
        ),
        (
            [(1605, 565), (1605, 610)],
            dict(label="转发 /api/*", label_at=(1665, 588), label_width=110),
        ),
        (
            [(1130, 480), (1110, 480)],
            dict(),
        ),
        (
            [(260, 985), (260, 952), (1090, 952), (1090, 985)],
            dict(label="login / register", label_at=(670, 942), label_width=155),
        ),
        (
            [(455, 1085), (490, 1085)],
            dict(),
        ),
        (
            [(585, 1285), (585, 1305), (195, 1305), (195, 1325)],
            dict(label="installSession", label_at=(390, 1304), label_width=120),
        ),
        (
            [(625, 1285), (625, 1325)],
            dict(),
        ),
        (
            [(1265, 1085), (1300, 1085)],
            dict(),
        ),
        (
            [(1630, 1085), (1665, 1085)],
            dict(),
        ),
        (
            [(1795, 985), (1795, 900), (735, 900), (735, 890)],
            dict(
                label="HTTP JSON · /api/auth/*",
                label_at=(1180, 898),
                label_width=210,
                dashed=True,
                color=BLUE,
            ),
        ),
    ]
    d.render(edges)
    return d


def build_fig4_3() -> ClassDiagram:
    d = ClassDiagram(
        "图 4-3",
        "商讨规划、路线编辑与硬约束校验模块类图",
        "Web 工作台、对话抽取、条件与旅行归组、候选排序及独立校验的真实依赖",
        1520,
    )
    d.group(40, 138, 270, 1320, "Web 工作台", "slate")
    d.group(330, 138, 310, 1320, "对话与模型", "server")
    d.group(660, 138, 330, 1320, "条件、旅行与内容", "server")
    d.group(1010, 138, 330, 1320, "规划器", "server")
    d.group(1360, 138, 600, 1320, "地图与硬约束校验", "server")

    d.node(
        "app_context",
        "AppContext.tsx",
        60,
        195,
        230,
        300,
        methods=[
            "sendMessage(text)",
            "saveField(field, value)",
            "saveRouteStops(stops, mode)",
            "confirmCondition() · generate()",
            "recompute(overrides)",
            "adoptAdjustment() · undoRecompute()",
        ],
        tone="data",
    )
    d.node(
        "web_endpoints",
        "api/endpoints.ts",
        60,
        535,
        230,
        190,
        stereotype="«module»",
        methods=[
            "统一解包 {code,data,message}",
            "注入 Authorization: Bearer",
            "120 s 超时 · 取消信号",
            "业务码映射与代次围栏",
        ],
        tone="data",
    )
    d.note(
        60,
        1180,
        230,
        220,
        "路线编辑约束",
        [
            "2–7 个有序锚点，最多 5 个中间途经点。",
            "停留 0–1440 分钟整数；0 分钟仅经过。",
            "库内点必须携带真实 attractionId。",
            "未知事实不得当作免费或已核验。",
        ],
        tone="warning",
    )

    d.node(
        "dialog_routes",
        "dialog/routes.ts",
        350,
        195,
        270,
        156,
        stereotype="«module»",
        methods=[
            "dialogRouter",
            "requireAuth · rateLimit(30)",
            "withOperationLimit(userId)",
            "POST /message · POST /field",
        ],
    )
    d.node(
        "dialog_service",
        "dialog/service.ts",
        350,
        390,
        270,
        270,
        stereotype="«module»",
        methods=[
            "handleMessage(userId, text)",
            "applyFieldEdit(userId, field, value)",
            "事务内复核 prefId + 条件 JSON",
            "applyPlaceIntent(...)",
        ],
    )
    d.node(
        "extractor",
        "dialog/extractor.ts",
        350,
        700,
        270,
        158,
        stereotype="«module»",
        methods=[
            "extract(text, attractions)",
            "规则结果优先",
            "source: hybrid | rules",
        ],
    )
    d.node(
        "rules",
        "dialog/rules-engine.ts",
        350,
        898,
        270,
        154,
        stereotype="«module»",
        methods=[
            "extractByRules(text, attractions)",
            "日期/时间/预算/步行/地点",
            "不臆造未知地点",
        ],
    )
    d.node(
        "model_service",
        "ModelService",
        350,
        1092,
        270,
        205,
        stereotype="«class»",
        methods=[
            "isAvailable() · status()",
            "extract(text)",
            "extractWithMeta(text)",
            "模型链/超时/熔断",
        ],
        tone="warning",
    )
    d.node(
        "intent_edits",
        "dialog/intent-edits.ts",
        350,
        1335,
        270,
        102,
        stereotype="«module»",
        methods=["applyPlaceIntent(...)"],
    )

    d.node(
        "condition_routes",
        "condition/routes.ts",
        680,
        195,
        290,
        150,
        stereotype="«module»",
        methods=[
            "conditionRouter",
            "GET · PATCH /api/condition",
            "POST /merge · POST /confirm",
        ],
    )
    d.node(
        "condition_service",
        "condition/service.ts",
        680,
        380,
        290,
        300,
        stereotype="«module»",
        methods=[
            "getPreference(userId)",
            "updatePreference(userId, patch, ...)",
            "mergeField(userId, field, value)",
            "confirmPreference(userId)",
            "getConfirmedPreference(userId)",
            "buildView(pref)",
        ],
    )
    d.node(
        "conflict",
        "condition/conflict.ts",
        680,
        718,
        290,
        118,
        stereotype="«module»",
        methods=[
            "detectConflicts(pref)",
            "未识别/必去不去交集/非法值",
        ],
    )
    d.node(
        "planning_store",
        "planning/store.ts",
        680,
        880,
        290,
        220,
        stereotype="«module»",
        methods=[
            "currentJourney(userId)",
            "ensureCurrentJourney(userId, prefId)",
            "updateJourneyTitle(pref)",
            "appendDialogMessages(...)",
            "readDraftMessages(...)",
        ],
    )
    d.node(
        "planning_service",
        "planning/service.ts",
        680,
        1142,
        290,
        148,
        stereotype="«module»",
        methods=[
            "getPlanningDraft(userId)",
            "newPlanningDraft(userId, expectedPrefId)",
        ],
    )
    d.node(
        "content_service",
        "content/service.ts",
        680,
        1330,
        290,
        121,
        stereotype="«module»",
        methods=["listAttractions()", "getAttraction(id)"],
    )

    d.node(
        "planner_routes",
        "planner/routes.ts",
        1030,
        195,
        290,
        158,
        stereotype="«module»",
        methods=[
            "plannerRouter",
            "requireAuth · rateLimit(20)",
            "withOperationLimit(userId)",
            "Cache-Control: no-store",
        ],
    )
    d.node(
        "planner_service",
        "planner/service.ts",
        1030,
        392,
        290,
        348,
        stereotype="«module»",
        methods=[
            "generateItinerary(userId)",
            "generateFromPreference(pref, options)",
            "recomputeItinerary(userId, overrides)",
            "adoptItinerary(userId, {proposalToken})",
            "undoRecomputeItinerary(userId, input)",
            "waypointSuggestions(userId, receipt)",
            "statusToCode(status)",
        ],
    )
    d.node(
        "candidate",
        "planner/candidate.ts",
        1030,
        780,
        290,
        130,
        stereotype="«module»",
        methods=["filterCandidates(pref, all)", "硬排除不去/不可用候选"],
    )
    d.node(
        "order",
        "planner/order.ts",
        1030,
        950,
        290,
        160,
        stereotype="«module»",
        methods=[
            "order(input)",
            "rebuildJourney(...)",
            "有界回溯 · 乐观截止",
        ],
    )
    d.node(
        "receipt",
        "planner/receipt.ts",
        1030,
        1150,
        290,
        170,
        stereotype="«module»",
        methods=[
            "receiptFor(pref, plan)",
            "readPlanReceipt(...)",
            "signTicket/readTicket(...)",
            "15 min 短期凭证",
        ],
    )
    d.node(
        "waypoint_store",
        "WaypointSuggestionStore",
        1030,
        1340,
        290,
        118,
        stereotype="«class»",
        methods=[
            "owner · conditionKey · planKey",
            "expiresAt 绑定与清理",
        ],
    )

    d.node(
        "map_provider",
        "MapProvider",
        1385,
        195,
        560,
        260,
        stereotype="«interface»",
        methods=[
            "kind: 'local' | 'amap'",
            "routeTime(from, to, mode, options?)",
            "geocode(text, city?, options?)",
            "poiSearch(keyword, region?, options?)",
            "poiSearchWithStatus?(...) · poiAround?(...)",
            "isOnline(): boolean",
        ],
        tone="data",
    )
    d.node(
        "create_map",
        "map/index.ts",
        1385,
        492,
        560,
        136,
        stereotype="«module»",
        methods=[
            "createMapProvider(): MapProvider",
            "amap 无 AMAP_WEB_KEY → local",
            "非法 MAP_PROVIDER 启动期失败",
        ],
    )
    d.node(
        "local_provider",
        "LocalMapProvider",
        1385,
        660,
        270,
        248,
        stereotype="«class»",
        methods=[
            "implements MapProvider",
            "Haversine × 绕行系数",
            "source='estimate'",
            "isOnline()=false",
            "仅匹配自有景点目录",
        ],
        tone="data",
    )
    d.node(
        "amap_provider",
        "AmapMapProvider",
        1675,
        660,
        270,
        248,
        stereotype="«class»",
        methods=[
            "implements MapProvider",
            "高德 Web 服务",
            "失败降级本地估算",
            "fallbackReason/source",
        ],
        tone="data",
    )
    d.node(
        "validator",
        "validator/service.ts",
        1385,
        948,
        560,
        220,
        stereotype="«module»",
        methods=[
            "validate(activities, pref, context?)",
            "→ {passed, violations, uncertainties, verdict, metrics}",
            "INFEASIBLE / ESTIMATED / FEASIBLE",
            "独立重算，不采信 planner 中间指标",
        ],
    )
    d.note(
        1385,
        1202,
        560,
        205,
        "双降级与叶节点边界",
        [
            "模型无 Key、失败或熔断：extract 只返回规则结果，不阻断商讨。",
            "地图无 Key/在线失败：Planner 继续使用 LocalMapProvider 估算并标记不确定性。",
            "validator 是叶节点，不反向依赖 planner、map 或 provider。",
            "3001/3002/3003 仍为 HTTP 200 业务码，携带方案与调整建议。",
        ],
        tone="warning",
    )

    edges = [
        ([(175, 495), (175, 535)], dict(label="调用", label_at=(218, 515), label_width=70)),
        (
            [(290, 610), (312, 610), (312, 170), (1175, 170)],
            dict(label="HTTP /api/*", label_at=(720, 182), label_width=120, dashed=True, color=BLUE),
        ),
        ([(495, 170), (495, 195)], dict()),
        ([(825, 170), (825, 195)], dict()),
        ([(1175, 170), (1175, 195)], dict()),
        ([(495, 351), (495, 390)], dict()),
        ([(825, 345), (825, 380)], dict(label="条件读写/确认", label_at=(875, 364), label_width=145)),
        ([(1175, 353), (1175, 392)], dict()),
        ([(495, 660), (495, 700)], dict(label="extract", label_at=(535, 682), label_width=90)),
        ([(440, 858), (440, 898)], dict(label="先规则解析", label_at=(480, 880), label_width=125)),
        (
            [(350, 780), (337, 780), (337, 1120), (350, 1120)],
            dict(label="模型可用时", label_at=(370, 1070), label_width=100, dashed=True, color=AMBER),
        ),
        (
            [(350, 1120), (337, 1120), (337, 1384), (350, 1384)],
            dict(dashed=True, color=AMBER),
        ),
        (
            [(620, 480), (650, 480), (650, 470), (680, 470)],
            dict(),
        ),
        (
            [(620, 610), (648, 610), (648, 960), (680, 960)],
            dict(),
        ),
        (
            [(620, 640), (654, 640), (654, 1384), (680, 1384)],
            dict(dashed=True),
        ),
        ([(825, 680), (825, 718)], dict(label="detectConflicts", label_at=(880, 700), label_width=140)),
        ([(825, 1100), (825, 1142)], dict(label="旅行分组", label_at=(880, 1122), label_width=95)),
        ([(1175, 740), (1175, 780)], dict(label="filterCandidates", label_at=(1230, 760), label_width=145)),
        (
            [(1030, 690), (1018, 690), (1018, 1030), (1030, 1030)],
            dict(),
        ),
        (
            [(1018, 1030), (1018, 1235), (1030, 1235)],
            dict(),
        ),
        (
            [(1018, 1235), (1018, 1410), (1030, 1410)],
            dict(dashed=True, color=GREEN),
        ),
        (
            [(1320, 520), (1352, 520), (1352, 320), (1385, 320)],
            dict(),
        ),
        (
            [(1320, 1030), (1368, 1030), (1368, 370), (1385, 370)],
            dict(dashed=True, color=MUTED),
        ),
        (
            [(1320, 700), (1342, 700), (1342, 1050), (1385, 1050)],
            dict(color=GREEN),
        ),
        (
            [(1665, 622), (1665, 640), (1520, 640), (1520, 660)],
            dict(),
        ),
        ([(1665, 640), (1810, 640), (1810, 660)], dict()),
        (
            [(1385, 720), (1372, 720), (1372, 300), (1385, 300)],
            dict(dashed=True, arrow="triangle", color=BLUE),
        ),
        (
            [(1945, 720), (1956, 720), (1956, 295), (1945, 295)],
            dict(dashed=True, arrow="triangle", color=BLUE),
        ),
    ]
    d.render(edges)
    return d


def build_fig4_5() -> ClassDiagram:
    d = ClassDiagram(
        "图 4-5",
        "行程版本管理、跨端同步与现场游览模块类图",
        "服务端不可变版本与乐观锁，Android 缓存、前台定位、到点触发与音频播放",
        1920,
    )
    d.group(40, 138, 1920, 650, "服务端：版本保存、凭证与读取", "server")
    d.group(40, 825, 1920, 1040, "Android：跨端读取、现场执行与本地进度", "android")

    d.node(
        "trip_routes",
        "tripplan/routes.ts",
        65,
        195,
        310,
        180,
        stereotype="«module»",
        methods=[
            "tripRouter",
            "requireAuth · no-store",
            "POST /api/trips/save",
            "GET /latest · /:id · /",
            "POST /:id/along-route-refresh-intent",
        ],
    )
    d.node(
        "trip_service",
        "tripplan/service.ts",
        405,
        195,
        390,
        330,
        stereotype="«module»",
        methods=[
            "saveTrip(userId, options): SaveResult",
            "refreshTripRoutes(userId, versionId, options)",
            "getLatestTrip(userId): TripDetail | null",
            "getTripById(userId, versionId): TripDetail",
            "listTrips(userId) · listJourneys(userId)",
            "expectedVersionNo 乐观锁 · contentHash 幂等",
        ],
    )
    d.node(
        "receipt",
        "planner/receipt.ts",
        825,
        195,
        270,
        185,
        stereotype="«module»",
        methods=[
            "receiptPreference(userId)",
            "readTicket(token, purpose, ...)",
            "planChanges(before, after)",
            "receiptFor(pref, plan)",
        ],
    )
    d.node(
        "validator",
        "validator/service.ts",
        1125,
        195,
        270,
        180,
        stereotype="«module»",
        methods=[
            "validate(activities, pref, context?)",
            "独立重建硬约束",
            "verdict/metrics",
        ],
    )
    d.node(
        "map_provider",
        "MapProvider",
        1425,
        195,
        260,
        190,
        stereotype="«interface»",
        methods=[
            "kind: 'local' | 'amap'",
            "routeTime(from, to, mode, options?)",
            "geocode(...) · isOnline()",
        ],
        tone="data",
    )
    d.node(
        "condition_service",
        "condition/service.ts",
        1715,
        195,
        245,
        140,
        stereotype="«module»",
        methods=[
            "getConfirmedPreference(userId)",
            "buildView(pref)",
        ],
    )
    d.node(
        "content_service",
        "content/service.ts",
        1715,
        350,
        245,
        120,
        stereotype="«module»",
        methods=[
            "listAttractions()",
            "listGuides(attractionId?)",
        ],
    )
    d.node(
        "planning_store",
        "planning/store.ts",
        825,
        405,
        270,
        180,
        stereotype="«module»",
        methods=[
            "currentJourney(userId)",
            "ensureCurrentJourney(userId, prefId)",
            "updateJourneyTitle(pref)",
        ],
    )
    d.node(
        "order",
        "planner/order.ts",
        1125,
        405,
        270,
        160,
        stereotype="«module»",
        methods=[
            "order(input)",
            "rebuildJourney(...)",
            "5 s 有界路线查询",
        ],
    )
    d.node(
        "trip_db",
        "SQLite 行程域",
        1425,
        505,
        535,
        165,
        stereotype="«database»",
        fields=[
            "TRIP_VERSION：不可变版本、confirmed_pref_snapshot、journey_snapshot",
            "TRIP_ACTIVITY：seq、attraction_id、leg_mode、计划到离/停留/费用",
            "TRIP_SAVE_RECEIPT：token_id、condition_key、version_id、过期时间",
            "journey_snapshot 只存自有估算与用户已确认事实，不存高德几何",
        ],
        tone="data",
    )
    d.note(
        65,
        610,
        320,
        145,
        "保存事务",
        [
            "REVIEW_REQUIRED 时不写版本。",
            "同内容幂等；expectedVersionNo 不匹配返回 4001。",
            "新版本号按账号全局递增。",
        ],
        tone="warning",
    )

    d.node(
        "trip_repository",
        "TripRepository",
        65,
        890,
        280,
        220,
        methods=[
            "fetchLatest(versionId?, readResponse?)",
            "buildSnapshot(version, activities)",
            "toSpot(...) · 与景点/讲解 join",
        ],
        tone="android",
    )
    d.node(
        "askway_api",
        "AskWayApi",
        65,
        1140,
        280,
        152,
        stereotype="«interface»",
        methods=[
            "register/login/me",
            "latestTrip() · tripDetail(versionId)",
            "attractions() · guides()",
            "health() · searchPlaces(body)",
        ],
        tone="android",
    )
    d.node(
        "refresh_operation",
        "VersionOnlineRefreshOperation",
        50,
        1320,
        335,
        158,
        methods=[
            "readResponse()",
            "publishSelection(candidate, accepts, ...)",
            "close()",
        ],
        tone="android",
    )
    d.note(
        50,
        1490,
        335,
        310,
        "离线恢复边界",
        [
            "网络/上游失败：refreshRoute 返回 onlineStatus='unavailable'。",
            "保留已保存基准、已下载资料与逐修订进度。",
            "不把在线参考静默写入执行基准。",
            "在线地图几何不落 Room，也不伪造路线。",
        ],
        tone="warning",
    )

    d.node(
        "trip_cache",
        "TripCacheRepository",
        390,
        890,
        300,
        240,
        methods=[
            "history() · restore()",
            "cached(versionId)",
            "cacheSaved/cacheLatest/select",
            "progressCount(versionId)",
        ],
        tone="android",
    )
    d.node(
        "room_store",
        "RoomTripCacheStore",
        390,
        1160,
        300,
        150,
        methods=["TripCacheStore 实现", "事务读写 · scopeKey 隔离"],
        tone="android",
    )
    d.node(
        "app_database",
        "AppDatabase",
        390,
        1340,
        300,
        190,
        stereotype="«Room v3»",
        fields=[
            "exec_progress",
            "owned_snapshots",
            "trip_state",
        ],
        methods=["按 scopeKey 隔离服务器+账号"],
        tone="android",
    )
    d.node(
        "progress_repository",
        "ProgressRepository",
        390,
        1560,
        300,
        136,
        methods=[
            "load(versionId)",
            "markArrived / markPlayed / markCompleted",
            "playedIds() · cooldownMap()",
        ],
        tone="android",
    )
    d.node(
        "progress_dao",
        "ProgressDao",
        390,
        1710,
        300,
        120,
        stereotype="«DAO»",
        methods=["setArrived · setPlayed", "setCompleted · getByVersion"],
        tone="android",
    )

    d.node(
        "trip_detail",
        "TripDetailFragment",
        745,
        890,
        390,
        355,
        methods=[
            "initialize(selected, bundle, active)",
            "setupSteps() · setupMap() · observeProgress()",
            "markArrived(spot) · markCompleted(spot)",
            "playSpot(spot, manual)",
            "startTracking()/stopTracking()",
            "evaluateTrigger(lat, lng)",
            "refreshOnlineRoute() · navigateNext()",
        ],
        tone="android",
    )
    d.node(
        "route_map",
        "RouteMapHost",
        745,
        1280,
        390,
        220,
        methods=[
            "configure(consent, state, scope, ...)",
            "setRoute(spots, legs, refit, offline)",
            "setAlongRoutePois(items, selectedId?)",
            "updateFix(fix) · onResume/onPause",
        ],
        tone="android",
    )
    d.node(
        "amap_view",
        "AmapViewWrapper",
        745,
        1530,
        220,
        160,
        methods=["在线高德地图", "setRoute(...)", "onResume/onPause/", "onDestroy"],
        tone="android",
    )
    d.node(
        "simple_map",
        "SimpleMapView",
        970,
        1530,
        185,
        160,
        methods=["自绘降级", "setSpots(spots, offline)", "setCurrentLocation(lat, lng)"],
        tone="android",
    )
    d.note(
        745,
        1715,
        390,
        110,
        "地图降级",
        ["高德失败/无网回落 SimpleMapView；", "位置、地图权限失败仍可手动选择与标记。"],
        tone="warning",
    )

    d.node(
        "location_controller",
        "ForegroundLocationController",
        1200,
        890,
        345,
        175,
        methods=[
            "request() · visible(Boolean)",
            "fresh(): LocationFix?",
            "30 s 新鲜度门",
        ],
        tone="android",
    )
    d.node(
        "guide_consumer",
        "GuideLocationConsumer",
        1575,
        890,
        345,
        130,
        methods=["onFix(fix)", "onUnavailable(event)"],
        tone="android",
    )
    d.node(
        "trigger_engine",
        "TriggerEngine",
        1200,
        1095,
        345,
        190,
        methods=[
            "observe(lat, lng, targets, played,",
            "  cooldownUntil, nowMillis): Decision",
            "半径 300 m · 连续 3 次",
            "10 min 冷却 · 已播过滤",
        ],
        tone="android",
    )
    d.node(
        "audio_player",
        "AudioPlayer",
        1575,
        1045,
        345,
        200,
        methods=[
            "hasAsset(attractionId, guideText?)",
            "play/pause/resume/stop/release",
            "预置 MP3 文本+字节哈希校验",
            "缺失/失败回 TTS",
        ],
        tone="android",
    )
    d.node(
        "playback",
        "PlaybackSequence",
        1575,
        1275,
        345,
        150,
        methods=[
            "begin(id, text) · accepts(id)",
            "confirmStarted/finishSegment",
            "generation 防迟到回调",
        ],
        tone="android",
    )
    d.node(
        "poi_controller",
        "AlongRoutePoiController",
        1200,
        1310,
        345,
        180,
        methods=[
            "load(owner, ref, geometry, retry, query)",
            "select(id) · visible(Boolean)",
            "受控刷新 · 过期不发布",
        ],
        tone="android",
    )
    d.note(
        1200,
        1540,
        720,
        285,
        "现场执行约束",
        [
            "定位门：显示 30 s 新鲜度；精确设点需精确定位权限且误差 ≤50 m。",
            "触发：距离半径 + 连续 3 次命中 + 未播放/未冷却；切站清计数。",
            "无定位/权限拒绝：转手动播放、到达、完成，不阻断游览。",
            "音频预置 hash 通过则播 MP3，否则 TTS；PlaybackSequence 防暂停/切站迟到回调。",
            "进度主键含 versionId；同一行程不同修订分别恢复，前后台切换暂停定位/地图。",
        ],
        tone="android",
    )

    edges = [
        ([(375, 285), (405, 285)], dict()),
        ([(795, 280), (825, 280)], dict()),
        (
            [(600, 195), (600, 175), (1555, 175), (1555, 195)],
            dict(dashed=True, color=BLUE),
        ),
        (
            [(600, 525), (600, 600), (1260, 600), (1260, 375)],
            dict(color=GREEN),
        ),
        (
            [(750, 525), (750, 700), (1700, 700), (1700, 670)],
            dict(label="事务写库", label_at=(1620, 692), label_width=90),
        ),
        ([(795, 480), (825, 480)], dict()),
        (
            [(205, 1110), (205, 1140)],
            dict(),
        ),
        (
            [(65, 980), (28, 980), (28, 810), (220, 810), (220, 375)],
            dict(
                label="GET /api/trips/* · Bearer",
                label_at=(130, 804),
                label_width=210,
                dashed=True,
                color=BLUE,
            ),
        ),
        (
            [(830, 890), (830, 865), (250, 865), (250, 890)],
            dict(label="fetchLatest + join", label_at=(550, 860), label_width=155),
        ),
        ([(540, 1130), (540, 1160)], dict()),
        ([(540, 1310), (540, 1340)], dict()),
        ([(745, 1050), (690, 1050)], dict()),
        (
            [(830, 1245), (715, 1245), (715, 1625), (690, 1625)],
            dict(color=GREEN),
        ),
        ([(540, 1690), (540, 1710)], dict()),
        ([(900, 1245), (900, 1280)], dict()),
        ([(852, 1500), (852, 1530)], dict()),
        ([(1048, 1500), (1048, 1530)], dict()),
        ([(1135, 1000), (1200, 1000)], dict()),
        ([(1545, 960), (1575, 960)], dict()),
        ([(1748, 1020), (1748, 1095)], dict()),
        (
            [(1200, 1140), (1168, 1140), (1168, 1100), (1135, 1100)],
            dict(label="HIT", label_at=(1152, 1116), label_width=45, color=AMBER),
        ),
        (
            [(1135, 1170), (1160, 1170), (1160, 1050), (1575, 1050)],
            dict(label="playSpot", label_at=(1360, 1041), label_width=80),
        ),
        ([(1748, 1245), (1748, 1275)], dict()),
        (
            [(1370, 1065), (1370, 1310)],
            dict(dashed=True, color=GREEN),
        ),
    ]
    d.render(edges)
    return d


def build_fig4_7() -> ClassDiagram:
    d = ClassDiagram(
        "图 4-7",
        "发现精选、社区互动与内容治理模块类图",
        "精选应用、社区审核、图片净化、管理员 CAS 与 Web/Android 客户端入口",
        1455,
    )
    d.group(40, 138, 1040, 1240, "服务端：发现、社区、媒体与治理", "server")
    d.group(1420, 138, 540, 520, "Web 页面", "slate")
    d.group(1420, 690, 540, 688, "Android 页面与会话", "android")

    d.node(
        "experience_routes",
        "experience/routes.ts",
        65,
        195,
        440,
        260,
        stereotype="«module»",
        methods=[
            "discoverRouter · communityRouter · adminRouter",
            "optionalAuth / requireAuth / assertAdmin",
            "rateLimit(30/20/60) · withOperationLimit",
            "POST /api/discover/:id/apply",
            "PATCH /api/admin/posts/:id",
            "PATCH /api/admin/comments/:id",
        ],
    )
    d.node(
        "experience_service",
        "experience/service.ts",
        65,
        500,
        440,
        420,
        stereotype="«module»",
        methods=[
            "articleRow/listArticles/applyArticle",
            "saveArticle/setFavorite",
            "postRow/savePost/deletePost/setLike",
            "createComment/editComment/reportContent",
            "moderate(userId,type,id,status,note,",
            "  expectedUpdatedAt)",
            "resolveReport/listUsers/restrictUser/overview",
        ],
    )
    d.node(
        "experience_access",
        "experience/access.ts",
        540,
        195,
        450,
        180,
        stereotype="«module»",
        methods=[
            "accountAccess(userId)",
            "requireActiveAccount(userId)",
            "assertAdmin(userId)",
        ],
    )
    d.node(
        "content_service",
        "content/service.ts",
        540,
        410,
        450,
        130,
        stereotype="«module»",
        methods=["listAttractions()", "getAttraction(id)"],
    )
    d.node(
        "condition_service",
        "condition/service.ts",
        540,
        575,
        450,
        140,
        stereotype="«module»",
        methods=[
            "getPreference(userId)",
            "updatePreference(userId, patch, ...)",
        ],
    )
    d.node(
        "experience_media",
        "experience/media.ts",
        540,
        750,
        450,
        210,
        stereotype="«module»",
        methods=[
            "sanitizeImage(mime, data)",
            "uploadMedia(userId, input)",
            "readableMedia(id, userId?)",
            "deleteMedia(userId, id)",
            "写 data/media + COMMUNITY_MEDIA",
            "nosniff · private, no-store",
        ],
    )
    d.node(
        "experience_db",
        "体验域 SQLite（11 表）",
        65,
        985,
        925,
        190,
        stereotype="«database»",
        fields=[
            "DISCOVER_ARTICLE · DISCOVER_APPLICATION · CONTENT_FAVORITE",
            "COMMUNITY_POST · COMMUNITY_COMMENT · COMMUNITY_LIKE · COMMUNITY_REPORT",
            "COMMUNITY_MEDIA · COMMUNITY_POST_MEDIA · CONTENT_AUDIT · ACCOUNT_ACCESS",
            "管理员审核使用 expectedUpdatedAt CAS；应用精选使用 clientRequestId 幂等",
        ],
        tone="data",
    )
    d.note(
        65,
        1205,
        925,
        145,
        "图片与审核边界",
        [
            "每帖最多 6 张，每张 ≤4 MiB，账号累计 ≤100 MiB；仅 JPEG/PNG/WebP。",
            "校验实际文件结构并去元数据，拒绝动画；失败清理磁盘文件。",
            "帖子/评论新建或编辑后均为 PENDING；管理员 CAS 不一致返回 4001。",
        ],
        tone="warning",
    )

    d.node(
        "http_api",
        "AskWay HTTP API",
        1130,
        195,
        240,
        220,
        stereotype="«component»",
        fields=[
            "/api/discover",
            "/api/community",
            "/api/admin",
            "{code,data,message}",
        ],
        methods=["Bearer · 统一错误码", "媒体独立 6 MiB JSON 限制"],
        tone="data",
    )

    d.node(
        "discover_page",
        "DiscoverPage.tsx",
        1445,
        195,
        490,
        112,
        stereotype="«component»",
        methods=["列表/筛选/详情/收藏 · 预览编辑 · 明确应用"],
        tone="data",
    )
    d.node(
        "community_page",
        "CommunityPage.tsx",
        1445,
        315,
        490,
        112,
        stereotype="«component»",
        methods=["浏览/发帖/评论/赞收藏/举报 · ProtectedImage"],
        tone="data",
    )
    d.node(
        "admin_page",
        "AdminPage.tsx",
        1445,
        435,
        490,
        112,
        stereotype="«component»",
        methods=["文章版本/帖子评论审核/举报处置/限号"],
        tone="data",
    )

    d.node(
        "discover_fragment",
        "DiscoverFragment",
        1445,
        750,
        210,
        225,
        methods=[
            "renderList() · renderDetail()",
            "收藏精选",
            "预览并编辑路线点",
            "明确应用当前草稿",
        ],
        tone="android",
    )
    d.node(
        "community_fragment",
        "CommunityFragment",
        1690,
        750,
        245,
        250,
        methods=[
            "load() · renderPost()",
            "renderEditor() · publish()",
            "≤6 图 / ≤7 景点预览",
            "评论/回复/举报",
            "本人编辑删除",
        ],
        tone="android",
    )
    d.node(
        "draft_session",
        "ContentDraftSession",
        1445,
        1020,
        250,
        160,
        stereotype="«ViewModel»",
        methods=[
            "SavedStateHandle 恢复",
            "按 owner 持久化",
            "提交不确定不自动重发",
        ],
        tone="android",
    )
    d.note(
        1710,
        1035,
        225,
        180,
        "客户端边界",
        [
            "Selected media 先预览，提交前明确公开字段。",
            "不附加私人起终点、日期、预算、同行信息或行程凭证。",
            "游客/其他用户不可见 PENDING 内容。",
        ],
        tone="android",
    )

    edges = [
        (
            [(1130, 250), (1075, 250), (1075, 170), (300, 170), (300, 195)],
            dict(label="HTTP /api/*", label_at=(760, 182), label_width=115, dashed=True, color=BLUE),
        ),
        ([(1370, 240), (1420, 240)], dict(dashed=True, color=BLUE)),
        ([(1370, 350), (1420, 350)], dict(dashed=True, color=BLUE)),
        (
            [(1420, 462), (1375, 462), (1375, 400), (1370, 400)],
            dict(dashed=True, color=BLUE),
        ),
        (
            [(1420, 800), (1395, 800), (1395, 430), (1370, 430)],
            dict(dashed=True, color=GREEN),
        ),
        (
            [(1795, 750), (1795, 715), (1395, 715), (1395, 430), (1370, 430)],
            dict(dashed=True, color=GREEN),
        ),
        ([(285, 455), (285, 500)], dict()),
        ([(505, 250), (540, 250)], dict()),
        (
            [(375, 455), (520, 455), (520, 700), (540, 700), (540, 750)],
            dict(dashed=True, color=BLUE),
        ),
        ([(505, 540), (540, 500)], dict()),
        ([(505, 640), (540, 640)], dict()),
        ([(505, 800), (540, 800)], dict()),
        ([(285, 920), (285, 985)], dict(label="事务", label_at=(320, 952), label_width=60)),
        ([(765, 960), (765, 985)], dict()),
    ]
    d.render(edges)
    return d


@dataclass
class Participant:
    key: str
    label: str
    sub: str
    tone: str = "server"


@dataclass
class Msg:
    frm: str
    to: str
    label: str
    kind: str = "call"
    dashed: bool = False


@dataclass
class SelfMsg:
    who: str
    label: str
    kind: str = "guard"


@dataclass
class NoteItem:
    text: str
    start: str | None = None
    end: str | None = None
    tone: str = "warning"


@dataclass
class FrameBlock:
    condition: str
    items: list[object] = field(default_factory=list)


@dataclass
class Frame:
    kind: str
    blocks: list[FrameBlock] = field(default_factory=list)


@dataclass
class Gap:
    height: float = 14


def _seq_theme(tone: str) -> tuple[str, str]:
    if tone == "server":
        return BLUE, BLUE_BG
    if tone == "android":
        return GREEN, GREEN_BG
    if tone == "data":
        return MUTED, SLATE_BG
    if tone == "warning":
        return AMBER, AMBER_BG
    return BLUE, BLUE_BG


class SeqPanel:
    def __init__(
        self,
        title: str,
        subtitle: str,
        participants: Sequence[Participant],
        items: Sequence[object],
    ):
        self.title = title
        self.subtitle = subtitle
        self.participants = list(participants)
        self.items = list(items)
        self.by_key = {p.key: p for p in self.participants}
        count = len(self.participants)
        if count < 2:
            raise LayoutError("序列图面板至少需要两个参与者")
        self.box_w = min(190.0, max(146.0, (WIDTH - 220) / (count - 1) - 16))
        left = 110.0
        right = WIDTH - 110.0
        self.step = (right - left) / (count - 1)
        self.x = {p.key: left + index * self.step for index, p in enumerate(self.participants)}
        self.panel_x = 32.0
        self.panel_w = WIDTH - 64.0
        self.header_h = 70.0
        self.lifeline_top = 0.0
        self.content_top = 0.0
        self.height = 0.0

    def _other_x_bounds(self) -> tuple[float, float]:
        left = min(self.x.values()) - self.box_w / 2 - 18
        right = max(self.x.values()) + self.box_w / 2 + 18
        return (
            max(self.panel_x + 12, left),
            min(self.panel_x + self.panel_w - 12, right),
        )

    def _msg_lines(self, item: Msg) -> list[str]:
        span = abs(self.x[item.to] - self.x[item.frm])
        max_width = max(138.0, min(470.0, span - 26))
        return wrap_text(item.label, max_width, 13.4)

    def _self_layout(self, item: SelfMsg) -> tuple[float, list[str]]:
        x = self.x[item.who]
        ordered = [p.key for p in self.participants]
        index = ordered.index(item.who)
        next_gap = (
            self.x[ordered[index + 1]] - x
            if index + 1 < len(ordered)
            else WIDTH - 80 - x
        )
        prev_gap = (
            x - self.x[ordered[index - 1]]
            if index > 0
            else x - 80
        )
        room_right = next_gap
        room_left = prev_gap
        side = 1 if room_right >= room_left else -1
        room = room_right if side > 0 else room_left
        max_width = max(120.0, min(430.0, room - 75))
        return side, wrap_text(item.label, max_width, 13.4)

    def _note_width(self, item: NoteItem) -> tuple[float, float]:
        left_bound, right_bound = self._other_x_bounds()
        start = self.x[item.start] if item.start else left_bound
        end = self.x[item.end] if item.end else right_bound
        left = min(start, end)
        right = max(start, end)
        if right - left < 320:
            right = min(self.panel_x + self.panel_w - 24, left + 320)
        return left, right

    def _measure(self, items: Sequence[object]) -> float:
        total = 0.0
        for item in items:
            if isinstance(item, Msg):
                lines = self._msg_lines(item)
                total += 16 * len(lines) + 32
            elif isinstance(item, SelfMsg):
                _, lines = self._self_layout(item)
                total += 40 + 16 * len(lines)
            elif isinstance(item, NoteItem):
                left, right = self._note_width(item)
                lines = wrap_text(item.text, right - left - 26, 13.3)
                total += 18 + 16 * len(lines) + 10
            elif isinstance(item, Gap):
                total += item.height
            elif isinstance(item, Frame):
                frame_h = 20.0
                for block_index, block in enumerate(item.blocks):
                    frame_h += 26 + self._measure(block.items)
                    if block_index < len(item.blocks) - 1:
                        frame_h += 15
                total += frame_h + 14
            else:
                raise LayoutError(f"未知序列项：{type(item).__name__}")
        return total

    def layout(self, top: float) -> float:
        self.lifeline_top = top + 58
        self.content_top = top + 70 + 82 + 18
        content_h = self._measure(self.items)
        self.height = 70 + 82 + 18 + content_h + 24
        return self.height

    def _draw_participant_header(
        self,
        svg: Svg,
        participant: Participant,
        center_x: float,
        top: float,
    ) -> None:
        accent, tint = _seq_theme(participant.tone)
        box_w = self.box_w
        x = center_x - box_w / 2
        svg.rect(x, top, box_w, 74, fill=tint, stroke=accent, sw=1.2, rx=7)
        name_lines: list[str] = []
        name_size = 14.8
        for name_size in (14.8, 14.4, 14.0, 13.6, 13.2, 13.0):
            candidate = wrap_text(participant.label, box_w - 14, name_size, True)
            if len(candidate) <= 2 and all(
                text_width(line, name_size, True) <= box_w - 12 for line in candidate
            ):
                name_lines = candidate
                break
        if not name_lines:
            name_lines = wrap_text(participant.label, box_w - 14, 13.0, True)[:2]
            name_size = 13.0
        svg.text_lines(
            center_x,
            top + 9,
            name_lines,
            size=name_size,
            weight=700,
            fill=INK,
            anchor="middle",
            line_height=18,
        )
        svg.text(
            center_x,
            top + 65,
            participant.sub,
            size=13.0,
            weight=500,
            fill=accent,
            anchor="middle",
        )

    def _draw_message(self, svg: Svg, item: Msg, y: float) -> float:
        lines = self._msg_lines(item)
        color = BLUE if item.kind == "http" else AMBER if item.kind == "guard" else INK
        if item.kind == "return":
            color = MUTED
        x1, x2 = self.x[item.frm], self.x[item.to]
        arrow_y = y + 8 + 16 * len(lines)
        label_center = (x1 + x2) / 2
        svg.text_lines(
            label_center,
            y,
            lines,
            size=13.4,
            weight=650 if item.kind == "http" else 400,
            fill=color,
            anchor="middle",
            line_height=16,
        )
        dash = "6 4" if item.dashed or item.kind == "return" else None
        svg.line(x1, arrow_y, x2, arrow_y, stroke=color, sw=1.5, dash=dash)
        arrow = "open" if item.kind == "return" else "filled"
        draw_arrowhead(svg, [(x1, arrow_y), (x2, arrow_y)], arrow, color)
        return y + 16 * len(lines) + 32

    def _draw_self(self, svg: Svg, item: SelfMsg, y: float) -> float:
        side, lines = self._self_layout(item)
        x = self.x[item.who]
        color = AMBER if item.kind in {"guard", "degrade"} else BLUE
        loop_top = y + 8
        loop_bottom = loop_top + 18 + 14 * (len(lines) - 1)
        loop_x = x + side * 42
        svg.path(
            [(x, loop_top), (loop_x, loop_top), (loop_x, loop_bottom), (x, loop_bottom)],
            stroke=color,
            sw=1.35,
        )
        draw_arrowhead(
            svg,
            [(loop_x, loop_bottom), (x, loop_bottom)],
            "filled",
            color,
        )
        text_x = x + side * 55
        svg.text_lines(
            text_x,
            y,
            lines,
            size=13.4,
            fill=color,
            anchor="start" if side > 0 else "end",
            line_height=16,
        )
        return y + max(52, 40 + 16 * len(lines))

    def _draw_note(self, svg: Svg, item: NoteItem, y: float) -> float:
        left, right = self._note_width(item)
        accent, tint = _seq_theme(item.tone)
        lines = wrap_text(item.text, right - left - 26, 13.3)
        height = 16 * len(lines) + 18
        svg.rect(left, y, right - left, height, fill=tint, stroke=accent, sw=1.1, rx=6, opacity=0.98)
        svg.rect(left, y, 5, height, fill=accent, stroke="none", rx=2)
        svg.text_lines(
            left + 13,
            y + 7,
            lines,
            size=13.3,
            fill=MUTED,
            line_height=16,
        )
        return y + height + 10

    def _draw_frame(self, svg: Svg, item: Frame, y: float) -> float:
        left, right = self._other_x_bounds()
        accent = AMBER if item.kind in {"alt", "opt"} else BLUE
        fill = AMBER_BG if item.kind in {"alt", "opt"} else BLUE_BG
        frame_h = self._measure([item])
        svg.rect(left, y, right - left, frame_h - 14, fill=fill, stroke=accent, sw=1.2, rx=6, opacity=0.64)
        tab_w = 54 + text_width(item.kind, 13.4, True)
        svg.rect(left, y, tab_w, 25, fill=accent, stroke="none", rx=5)
        svg.text(left + 9, y + 17, item.kind, size=13.4, weight=700, fill=WHITE)
        cursor = y + 30
        for index, block in enumerate(item.blocks):
            condition = block.condition
            if index > 0:
                svg.line(left + 12, cursor - 5, right - 12, cursor - 5, stroke=accent, sw=1.0, dash="5 4")
                condition = f"else {condition}" if condition else "else"
            if condition:
                condition_x = left + tab_w + 14 if index == 0 else left + 14
                svg.text(
                    condition_x,
                    y + 18 if index == 0 else cursor + 12,
                    condition,
                    size=13.2,
                    weight=600,
                    fill=accent,
                )
            if index == 0:
                cursor = y + 34
            else:
                cursor += 18
            cursor = self._draw_items(svg, block.items, cursor)
        return y + frame_h

    def _draw_items(self, svg: Svg, items: Sequence[object], y: float) -> float:
        for item in items:
            if isinstance(item, Msg):
                y = self._draw_message(svg, item, y)
            elif isinstance(item, SelfMsg):
                y = self._draw_self(svg, item, y)
            elif isinstance(item, NoteItem):
                y = self._draw_note(svg, item, y)
            elif isinstance(item, Gap):
                y += item.height
            elif isinstance(item, Frame):
                y = self._draw_frame(svg, item, y)
            else:
                raise LayoutError(f"未知序列项：{type(item).__name__}")
        return y

    def draw(self, svg: Svg, top: float) -> float:
        svg.rect(
            self.panel_x,
            top,
            self.panel_w,
            self.height,
            fill="#FCFDFE",
            stroke=BORDER,
            sw=1.1,
            rx=12,
        )
        svg.text(self.panel_x + 22, top + 30, self.title, size=18, weight=700, fill=BLUE)
        svg.text(self.panel_x + 22, top + 51, self.subtitle, size=13.2, fill=MUTED)
        participant_top = top + 70
        for participant in self.participants:
            center_x = self.x[participant.key]
            self._draw_participant_header(svg, participant, center_x, participant_top)
            accent, _ = _seq_theme(participant.tone)
            svg.line(
                center_x,
                participant_top + 78,
                center_x,
                top + self.height - 16,
                stroke=BORDER,
                sw=1.1,
                dash="5 6",
            )
            svg.rect(center_x - 2.5, participant_top + 74, 5, 5, fill=accent, stroke="none", rx=2.5)
        content_y = top + 70 + 82 + 18
        self._draw_items(svg, self.items, content_y)
        return top + self.height


def render_sequence(
    figure_no: str,
    title: str,
    subtitle: str,
    panels: Sequence[SeqPanel],
    stem: str,
) -> None:
    header_h = 132
    for panel in panels:
        if panel.height <= 0:
            panel.layout(header_h)
    total_h = header_h + sum(panel.height + 24 for panel in panels) + 42
    svg = Svg(WIDTH, total_h)
    draw_page_header(svg, figure_no, title, subtitle)
    cursor = header_h
    for panel in panels:
        cursor = panel.draw(svg, cursor) + 24
    draw_footer(
        svg,
        total_h,
        "序列图严格使用真实 HTTP 路径、中间件与业务分支；返回体统一为 {code,data,message}。",
    )
    svg_path = OUT_DIR / f"{stem}.svg"
    png_path = OUT_DIR / f"{stem}.png"
    svg_path.write_text(svg.output(), encoding="utf-8")
    subprocess.run(
        [
            "/usr/bin/rsvg-convert",
            "-w",
            str(WIDTH),
            "-b",
            "#FFFFFF",
            "-o",
            str(png_path),
            str(svg_path),
        ],
        check=True,
    )
    print(f"{stem}.svg  {WIDTH}×{total_h}")
    print(f"{stem}.png  rendered at width {WIDTH}")


def build_fig4_2() -> list[SeqPanel]:
    login = SeqPanel(
        "场景 A · Android 登录、限号校验与会话安装",
        "登录公开限流；token 虽已签发，后续受保护请求仍在每次 requireAuth 中检查账号状态",
        [
            Participant("account", "AccountFragment", "Android", "android"),
            Participant("prefs", "AppPrefs", "Android", "android"),
            Participant("repo", "TripRepository", "Android", "android"),
            Participant("router", "authRouter", "Server", "server"),
            Participant("service", "auth/service", "Server", "server"),
            Participant("access", "experience/access", "Server", "server"),
            Participant("db", "USER / ACCOUNT_ACCESS", "SQLite", "data"),
        ],
        [
            SelfMsg("account", "authenticate(false)：读取账号/密码\n推进请求代次，清密码前保留原会话判定"),
            Msg("account", "prefs", "beginAuthentication(account, false)\n捕获 origin / epoch"),
            Msg("prefs", "account", "允许续登录或清旧会话", kind="return", dashed=True),
            Msg("account", "repo", "login(account, password)"),
            Msg("repo", "router", "POST /api/auth/login", kind="http"),
            SelfMsg("router", "validate(loginSchema)\nrateLimit(30/min)"),
            Msg("router", "service", "login(account, password)"),
            Msg("service", "db", "SELECT USER WHERE account=?"),
            Msg("db", "service", "{pwd_hash, pwd_salt, user}", kind="return", dashed=True),
            SelfMsg("service", "hashPassword(scrypt) → timingSafeEqual"),
            Msg("service", "access", "requireActiveAccount(userId)"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "账号不存在或 restricted=1",
                        [
                            Msg("access", "service", "AppError 1002 / 1003", kind="return", dashed=True),
                            Msg("service", "router", "{code:1002/1003,data:null,message}", kind="return", dashed=True),
                            Msg("router", "repo", "HTTP 错误响应·不签发会话", kind="return", dashed=True),
                            Msg("repo", "account", "ApiResult.Error", kind="return", dashed=True),
                            NoteItem("不安装会话，不写 token；界面展示统一业务错误。"),
                        ],
                    ),
                    FrameBlock(
                        "账号有效且未限制",
                        [
                            Msg("access", "service", "通过", kind="return", dashed=True),
                            SelfMsg("service", "signToken(userId)：HS256 / JWT"),
                            Msg("service", "router", "{token, user}", kind="return", dashed=True),
                            Msg("router", "repo", "{code:0,data:{token,user}}", kind="return", dashed=True),
                            Msg("repo", "account", "Session", kind="return", dashed=True),
            Msg("account", "prefs", "installSession(origin,token,\nuserId,account)"),
                            Msg("prefs", "account", "清阅读指针，渲染成功", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
            NoteItem(
                "后续请求：ApiClient 注入 Bearer → requireAuth 验签 → 再次 requireActiveAccount；旧 token 在限号后仍返回 1003。",
                tone="warning",
            ),
        ],
    )

    desktop = SeqPanel(
        "场景 B · Desktop 服务连接、原子切换与本地代理保护",
        "健康检查成功才写配置；切换先持久化，再销毁旧窗口、更新代理目标并按服务 partition 重开",
        [
            Participant("settings", "连接设置页", "Desktop", "data"),
            Participant("main", "main.cjs", "Desktop", "data"),
            Participant("conn", "connection.cjs", "Desktop", "data"),
            Participant("proxy", "LocalProxy", "Desktop", "data"),
            Participant("node", "Node HTTP :3000", "Server", "server"),
        ],
        [
            Msg("settings", "main", "askway:info"),
            Msg("main", "settings", "{serviceUrl, version}", kind="return", dashed=True),
            Msg("settings", "main", "askwayConnection.connect(url)"),
            SelfMsg("main", "trusted(event)\nnormalizeServiceUrl(url)：只保留 http(s) origin"),
            Msg("main", "conn", "checkService(url)"),
            Msg("conn", "node", "GET <origin>/api/health（7 s）", kind="http"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "健康检查成功",
                        [
                            Msg("node", "conn", "{code:0,service:'askway-server',status:'up',version}", kind="return", dashed=True),
                            Msg("conn", "main", "{ok:true,serviceUrl,version}", kind="return", dashed=True),
                            Frame(
                                "opt",
                                [
                                    FrameBlock(
                                        "已有产品窗口且地址变化",
                                        [
                                            SelfMsg("main", "确认切换提示：未保存路线可能丢失"),
                                            SelfMsg("main", "saveConfig：connection.json.next → rename"),
                                            SelfMsg("main", "销毁旧产品窗口 → localProxy.setService(newUrl)"),
                                            Msg("main", "proxy", "setService(newUrl)"),
                                            Msg("proxy", "main", "就绪", kind="return", dashed=True),
                                            SelfMsg("main", "openProduct()：按新服务 partition 加载"),
                                        ],
                                    ),
                                ],
                            ),
                            Msg("main", "settings", "连接成功，关闭设置页", kind="return", dashed=True),
                        ],
                    ),
                    FrameBlock(
                        "健康检查失败 / 地址非法",
                        [
                            Msg("conn", "main", "{ok:false,message}", kind="return", dashed=True),
                            Msg("main", "settings", "可读错误·不写 connection.json", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
            Msg("proxy", "node", "转发 /api/*（上游 135 s）", kind="http"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "上游可用",
                        [
                            Msg("node", "proxy", "{code,data,message}", kind="return", dashed=True),
                            SelfMsg("proxy", "产品页写 askway-desktop secret cookie\n校验 cookie；剥离 cookie/origin/referer"),
                        ],
                    ),
                    FrameBlock(
                        "上游超时 / 断线",
                        [
                            SelfMsg("proxy", "503 {code:5000,data:null,message}\n保留旧窗口，不创建本地业务库", kind="degrade"),
                        ],
                    ),
                ],
            ),
            NoteItem(
                "产品页经本地代理同源访问 /api；token 在产品页 localStorage，按服务 partition 隔离，不跨服务复用。",
            ),
        ],
    )
    return [login, desktop]


def build_fig4_4() -> list[SeqPanel]:
    dialog = SeqPanel(
        "场景 A · 对话抽取、规则优先与条件事务落库",
        "模型可用时做混合抽取，无 Key/失败时仅用规则；条件快照变化返回 4001",
        [
            Participant("web", "AppContext.tsx", "Web", "data"),
            Participant("router", "dialogRouter", "Server", "server"),
            Participant("service", "dialog/service.ts", "Server", "server"),
            Participant("content", "content/service.ts", "Server", "server"),
            Participant("condition", "condition/service.ts", "Server", "server"),
            Participant("extractor", "dialog/extractor.ts", "Server", "server"),
            Participant("rules", "dialog/rules-engine.ts", "Server", "server"),
            Participant("model", "ModelService", "Server", "warning"),
            Participant("store", "planning/store.ts", "Server", "server"),
        ],
        [
            Msg("web", "router", "POST /api/dialog/message\n{text}", kind="http"),
            SelfMsg("router", "requireAuth → rateLimit(30/min)\nwithOperationLimit(userId)"),
            Msg("router", "service", "handleMessage(userId, text)"),
            Msg("service", "condition", "getPreference(userId)"),
            Msg("condition", "service", "Preference + 当前 prefId", kind="return", dashed=True),
            Msg("service", "content", "listAttractions()"),
            Msg("content", "service", "Attraction[]", kind="return", dashed=True),
            Msg("service", "extractor", "extract(text, attractions)"),
            Msg("extractor", "rules", "extractByRules(text, attractions)"),
            Msg("rules", "extractor", "PartialPreferenceFields", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "ModelService.isAvailable()",
                        [
                            Msg("extractor", "model", "extractWithMeta(text)"),
                            Msg("model", "extractor", "{fields, modelUsed}", kind="return", dashed=True),
                            SelfMsg("extractor", "规则结果覆盖同名字段\n排除模型伪造的路线点/负证据"),
                        ],
                    ),
                    FrameBlock(
                        "无 Key / 模型失败 / 熔断",
                        [
                            SelfMsg("extractor", "仅返回规则字段\nsource='rules'", kind="degrade"),
                            NoteItem("模型降级不阻断商讨；conditionPatchSchema 禁用 routeStops/waypointMode。", tone="warning"),
                        ],
                    ),
                ],
            ),
            Msg("extractor", "service", "{fields, source, modelUsed}", kind="return", dashed=True),
            SelfMsg("service", "applyPlaceIntent 按子句处理必去/不去\n合并 allowedModes，生成 ConditionPatch"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "事务内 prefId + 条件 JSON 已变化",
                        [
                            SelfMsg("service", "AppError 4001：条件已被另一处修改", kind="degrade"),
                            Msg("service", "router", "{code:4001,data:null,message}", kind="return", dashed=True),
                            Msg("router", "web", "4001：刷新条件后重试", kind="return", dashed=True),
                            NoteItem("不写入旧抽取结果，不追加对话消息。"),
                        ],
                    ),
                    FrameBlock(
                        "条件快照未变化",
                        [
                            Msg("service", "condition", "updatePreference(userId, patch, ...)"),
                            Msg("condition", "service", "ConditionView", kind="return", dashed=True),
                            Msg("service", "store", "appendDialogMessages(...)"),
                            Msg("store", "service", "事务提交", kind="return", dashed=True),
                            Msg("service", "router", "DialogReply", kind="return", dashed=True),
                            Msg(
                                "router",
                                "web",
                                "{preference,fieldStates,missing,\nconflicts,messages,source,unmatched}",
                                kind="return",
                                dashed=True,
                            ),
                        ],
                    ),
                ],
            ),
            NoteItem(
                "未识别地点进入 unresolvedPlaces 并追问；缺失/冲突项不自动确认。模型不能伪造坐标或费用。",
            ),
        ],
    )

    generate = SeqPanel(
        "场景 B · 条件确认、独立校验与 3001–3003 业务码",
        "确认门禁后生成；求解状态始终以 HTTP 200 + 业务码返回，并附调整建议",
        [
            Participant("web", "AppContext.tsx", "Web", "data"),
            Participant("confirm_router", "conditionRouter", "Server", "server"),
            Participant("condition", "condition/service.ts", "Server", "server"),
            Participant("plan_router", "plannerRouter", "Server", "server"),
            Participant("planner", "planner/service.ts", "Server", "server"),
            Participant("order", "planner/order.ts", "Server", "server"),
            Participant("map", "MapProvider", "Server / Map", "data"),
            Participant("validator", "validator/service.ts", "Server", "server"),
            Participant("receipt", "planner/receipt.ts", "Server", "server"),
        ],
        [
            Msg("web", "confirm_router", "POST /api/condition/confirm", kind="http"),
            SelfMsg("confirm_router", "requireAuth"),
            Msg("confirm_router", "condition", "confirmPreference(userId)"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "存在冲突",
                        [
                            Msg("condition", "confirm_router", "{code:2002,\ndata:ConditionView}", kind="return", dashed=True),
                            Msg("confirm_router", "web", "2002：先处理冲突", kind="return", dashed=True),
                        ],
                    ),
                    FrameBlock(
                        "存在缺失硬字段",
                        [
                            Msg("condition", "confirm_router", "{code:2001,\ndata:ConditionView}", kind="return", dashed=True),
                            Msg("confirm_router", "web", "2001：先补齐条件", kind="return", dashed=True),
                        ],
                    ),
                    FrameBlock(
                        "无冲突且无缺失",
                        [
                            SelfMsg("condition", "status: DRAFT → CONFIRMED"),
                            Msg("condition", "confirm_router", "ConditionView(CONFIRMED)", kind="return", dashed=True),
                            Msg("confirm_router", "web", "{code:0,data:ConditionView}", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
            NoteItem("确认成功后，用户再点击生成；确认本身不生成或保存行程。"),
            Msg("web", "plan_router", "POST /api/plan/generate", kind="http"),
            SelfMsg("plan_router", "requireAuth → rateLimit(20/min)\nwithOperationLimit；Cache-Control:no-store"),
            Msg("plan_router", "planner", "generateItinerary(userId)"),
            Msg("planner", "condition", "getConfirmedPreference(userId)"),
            Msg("condition", "planner", "已确认 Preference", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "生成期间条件变化",
                        [
                            SelfMsg("planner", "AppError 4001", kind="degrade"),
                            Msg("planner", "plan_router", "{code:4001,data:null}", kind="return", dashed=True),
                            Msg("plan_router", "web", "4001：刷新后重新生成", kind="return", dashed=True),
                        ],
                    ),
                    FrameBlock(
                        "条件未变",
                        [
                            SelfMsg("planner", "filterCandidates → resolveRoutePoint\n5 s 乐观截止"),
                            Msg("planner", "order", "order(input)"),
                            Msg("order", "map", "routeTime(from,to,mode,\noptions?)"),
                            Msg("map", "order", "RouteEstimate / estimate + fallbackReason", kind="return", dashed=True),
                            Msg("order", "planner", "OrderResult", kind="return", dashed=True),
                            Msg("planner", "validator", "validate(activities, pref, context)"),
                            Msg("validator", "planner", "{passed, verdict, violations, metrics}", kind="return", dashed=True),
                            Msg("planner", "receipt", "receiptFor(pref, plan)"),
                            Msg("receipt", "planner", "planReceipt（15 min）", kind="return", dashed=True),
                            Frame(
                                "alt",
                                [
                                    FrameBlock(
                                        "NO_FEASIBLE / TIMEOUT",
                                        [
                                            Msg(
                                                "planner",
                                                "plan_router",
                                                "{code:3001|3002|3003,\ndata:Itinerary}",
                                                kind="return",
                                                dashed=True,
                                            ),
                                            Msg("plan_router", "web", "HTTP 200 + 调整建议", kind="return", dashed=True),
                                        ],
                                    ),
                                    FrameBlock(
                                        "OK",
                                        [
                                            Msg("planner", "plan_router", "{code:0,data:Itinerary}", kind="return", dashed=True),
                                            Msg("plan_router", "web", "planReceipt + alongRouteContext", kind="return", dashed=True),
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    ),
                ],
            ),
            NoteItem("地图在线失败使用 LocalMapProvider 估算并标记不确定性；未知费用不得写成免费。"),
        ],
    )

    adjust = SeqPanel(
        "场景 C · 重算预览、采用事务与撤销重放",
        "recompute 不改当前条件；只有 adopt 提交条件，undo 恢复采用前快照",
        [
            Participant("web", "AppContext.tsx", "Web", "data"),
            Participant("router", "plannerRouter", "Server", "server"),
            Participant("planner", "planner/service.ts", "Server", "server"),
            Participant("receipt", "planner/receipt.ts", "Server", "server"),
            Participant("condition", "condition/service.ts", "Server", "server"),
            Participant("validator", "validator/service.ts", "Server", "server"),
            Participant("map", "MapProvider", "Server / Map", "data"),
            Participant("db", "PLAN_ADOPTION / PLAN_UNDO", "SQLite", "data"),
        ],
        [
            NoteItem("① 调整预览：只返回 before/after 和 proposalToken，不写当前条件。", tone="warning"),
            Msg("web", "router", "POST /api/plan/recompute\n{basePlanReceipt, add/remove/replace, routeSelection}", kind="http"),
            SelfMsg("router", "requireAuth → rateLimit(20/min)\nwithOperationLimit"),
            Msg("router", "planner", "recomputeItinerary(userId, overrides)"),
            Msg("planner", "receipt", "readPlanReceipt(basePlanReceipt, userId, pref)"),
            Msg("receipt", "planner", "{plan, expiresAt}", kind="return", dashed=True),
            SelfMsg("planner", "normalize add/remove/replace/routeSelection\n重建候选并重新校验"),
            Msg("planner", "map", "routeTime / route alternatives（有界）"),
            Msg("map", "planner", "RouteEstimate", kind="return", dashed=True),
            Msg("planner", "validator", "validate(afterActivities, pref, context)"),
            Msg("validator", "planner", "ValidationResult", kind="return", dashed=True),
            Msg("planner", "router", "{before, after, changes, proposalToken}", kind="return", dashed=True),
            Msg("router", "web", "预览返回·当前条件未变化", kind="return", dashed=True),
            NoteItem("② 采用：校验 proposalToken 与当前方案，事务内提交条件并写采用凭证。", tone="warning"),
            Msg("web", "router", "POST /api/plan/adopt\n{proposalToken}", kind="http"),
            SelfMsg("router", "requireAuth → rateLimit(20/min)\nwithOperationLimit"),
            Msg("router", "planner", "adoptItinerary(userId, {proposalToken})"),
            Msg("planner", "receipt", "readTicket(proposalToken, 'proposal', ...)"),
            Msg("receipt", "planner", "{before, after, proposal}", kind="return", dashed=True),
            Msg("planner", "db", "SELECT PLAN_ADOPTION WHERE token_id=sha256(token)"),
            Msg("db", "planner", "none / 已重放结果", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "token 过期 / 方案变化 / 条件冲突",
                        [
                            SelfMsg("planner", "AppError 4001", kind="degrade"),
                            Msg("planner", "router", "{code:4001,data:null}", kind="return", dashed=True),
                            Msg("router", "web", "刷新方案与条件后重试", kind="return", dashed=True),
                            NoteItem("不提交条件，不新增采用记录。"),
                        ],
                    ),
                    FrameBlock(
                        "校验通过",
                        [
                            Msg("planner", "condition", "updatePreference + confirmPreference"),
                            Msg("condition", "planner", "ConditionView", kind="return", dashed=True),
                            Msg("planner", "db", "INSERT PLAN_ADOPTION(before,after)")
                            ,
                            Msg("db", "planner", "adoption receipt", kind="return", dashed=True),
                            Msg("planner", "receipt", "签 undoToken"),
                            Msg("receipt", "planner", "undoToken", kind="return", dashed=True),
                            Msg("planner", "router", "{after, planReceipt, undoToken}", kind="return", dashed=True),
                            Msg("router", "web", "已采用 adjustment", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
            NoteItem("③ 撤销：仅接受当前方案对应的 undoToken，并写入单独的 PLAN_UNDO 重放记录。", tone="warning"),
            Msg("web", "router", "POST /api/plan/undo\n{undoToken, basePlanReceipt}", kind="http"),
            SelfMsg("router", "requireAuth → rateLimit(20/min)\nwithOperationLimit"),
            Msg("router", "planner", "undoRecomputeItinerary(userId, input)"),
            Msg("planner", "receipt", "readTicket(undoToken, 'undo', ...)"),
            Msg("receipt", "planner", "{before, after}", kind="return", dashed=True),
            Msg("planner", "db", "SELECT PLAN_UNDO WHERE token_id=sha256(token)"),
            Msg("db", "planner", "none / 已重放结果", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "撤销凭证失效或当前方案已变化",
                        [
                            SelfMsg("planner", "AppError 4001", kind="degrade"),
                            Msg("planner", "router", "{code:4001,data:null}", kind="return", dashed=True),
                            Msg("router", "web", "未恢复条件", kind="return", dashed=True),
                        ],
                    ),
                    FrameBlock(
                        "撤销通过",
                        [
                            Msg("planner", "condition", "恢复 beforePreference"),
                            Msg("condition", "planner", "ConditionView", kind="return", dashed=True),
                            Msg("planner", "db", "INSERT PLAN_UNDO(before,after)"),
                            Msg("db", "planner", "undo receipt", kind="return", dashed=True),
                            Msg("planner", "router", "{after, planReceipt}", kind="return", dashed=True),
                            Msg("router", "web", "已撤销上次调整", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
        ],
    )
    return [dialog, generate, adjust]


def build_fig4_6() -> list[SeqPanel]:
    save = SeqPanel(
        "场景 A · Web 保存版本、复核分支与 CAS 提交",
        "保存前重建并独立校验；交通变化返回 REVIEW_REQUIRED，确认后仍受 expectedVersionNo 乐观锁保护",
        [
            Participant("web", "TripsPage / AppContext", "Web", "data"),
            Participant("router", "tripRouter", "Server", "server"),
            Participant("service", "tripplan/service.ts", "Server", "server"),
            Participant("receipt", "planner/receipt.ts", "Server", "server"),
            Participant("validator", "validator/service.ts", "Server", "server"),
            Participant("map", "MapProvider", "Server / Map", "data"),
            Participant("db", "TRIP_VERSION / TRIP_ACTIVITY / SAVE_RECEIPT", "SQLite", "data"),
        ],
        [
            Msg(
                "web",
                "router",
                "POST /api/trips/save\nplanReceipt|reviewToken · activities · expectedVersionNo",
                kind="http",
            ),
            SelfMsg("router", "requireAuth → withOperationLimit\nCache-Control:no-store"),
            Msg("router", "service", "saveTrip(userId, options)"),
            Msg("service", "receipt", "receiptPreference → readTicket(planReceipt)"),
            Msg("receipt", "service", "{plan, pref, expiresAt}", kind="return", dashed=True),
            SelfMsg("service", "校验 seq/attractionId/legMode\nhash(token) → 查保存回执"),
            Msg("service", "db", "SELECT TRIP_SAVE_RECEIPT WHERE token_id=?"),
            Msg("db", "service", "receipt / none", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "已提交且该版本仍是当前最新",
                        [
                            Msg("service", "router", "SAVED created=false", kind="return", dashed=True),
                            Msg("router", "web", "{code:0,data:SavedResult}", kind="return", dashed=True),
                            NoteItem("响应丢失后的重试直接返回同一版本，不重复写库。"),
                        ],
                    ),
                    FrameBlock(
                        "首次提交 / 复核后提交",
                        [
                            SelfMsg("service", "rebuildSubmittedJourney：自有目录重建\n客户端只提供顺序、选择与停留"),
                            Msg("service", "map", "routeTime（有界 5 s）"),
                            Msg("map", "service", "RouteEstimate / fallbackReason", kind="return", dashed=True),
                            Msg("service", "validator", "validate(onlineView.activities, pref, context)"),
                            Msg("validator", "service", "ValidationResult", kind="return", dashed=True),
                            Frame(
                                "alt",
                                [
                                    FrameBlock(
                                        "路线/时间/费用变化或 hard fail",
                                        [
                                            Msg("service", "router", "REVIEW_REQUIRED", kind="return", dashed=True),
                                            Msg(
                                                "router",
                                                "web",
                                                "{refreshedPlan, changes, canSave,\nreviewToken(5 min)}",
                                                kind="return",
                                                dashed=True,
                                            ),
                                            NoteItem("不写 TRIP_VERSION；用户确认变化后携 reviewToken 重新提交。"),
                                        ],
                                    ),
                                    FrameBlock(
                                        "复核通过",
                                        [
                                            Msg("service", "db", "ensureCurrentJourney → contentHash"),
                                            SelfMsg("service", "expectedVersionNo CAS\n事务：版本号递推 + 写保存回执"),
                                            Msg("service", "db", "BEGIN IMMEDIATE"),
                                            Frame(
                                                "alt",
                                                [
                                                    FrameBlock(
                                                        "expectedVersionNo 不匹配",
                                                        [
                                                            Msg("db", "service", "AppError 4001", kind="return", dashed=True),
                                                            Msg("service", "router", "{code:4001,data:null}", kind="return", dashed=True),
                                                            Msg("router", "web", "刷新后重新保存", kind="return", dashed=True),
                                                            NoteItem("事务回滚，不覆盖新版本。"),
                                                        ],
                                                    ),
                                                    FrameBlock(
                                                        "CAS 通过",
                                                        [
                                                            Msg(
                                                                "service",
                                                                "db",
                                                                "INSERT TRIP_VERSION + TRIP_ACTIVITY\n+ TRIP_SAVE_RECEIPT",
                                                            ),
                                                            Msg("db", "service", "versionId / versionNo", kind="return", dashed=True),
                                                            Msg("service", "router", "SAVED created=true", kind="return", dashed=True),
                                                            Msg("router", "web", "{code:0,data:SavedResult}", kind="return", dashed=True),
                                                        ],
                                                    ),
                                                ],
                                            ),
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    ),
                ],
            ),
            NoteItem(
                "expectedVersionNo 不匹配 → 4001，不覆盖新版本；journey_snapshot 只存自有估算和用户已确认事实，不存高德几何。",
                tone="warning",
            ),
        ],
    )

    read = SeqPanel(
        "场景 B · Android 同账号读取、在线参考与 Room 缓存",
        "读取同 origin + userId 的版本；在线刷新只生成参考，失败保留保存基准",
        [
            Participant("detail", "TripDetailFragment", "Android", "android"),
            Participant("repo", "TripRepository", "Android", "android"),
            Participant("router", "tripRouter", "Server", "server"),
            Participant("service", "tripplan/service.ts", "Server", "server"),
            Participant("map", "MapProvider", "Server / Map", "data"),
            Participant("api", "AskWayApi", "Android", "android"),
            Participant("cache", "TripCacheRepository", "Android", "android"),
            Participant("room", "RoomTripCacheStore", "Android", "android"),
            Participant("db", "AppDatabase", "Room v3", "data"),
        ],
        [
            Msg("detail", "repo", "fetchLatest(versionId?, readResponse?)"),
            Msg("repo", "router", "GET /api/trips/latest?refreshRoute=true\nAuthorization: Bearer", kind="http"),
            SelfMsg("router", "requireAuth → rateLimit(30/min)\nrefreshRoute 时 withOperationLimit"),
            Msg("router", "service", "getLatestTrip / refreshTripRoutes"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "refreshRoute=true 且在线地图可用",
                        [
                            Msg("service", "map", "按不可变选择重查在线路线"),
                            Msg("map", "service", "onlineJourney", kind="return", dashed=True),
                        ],
                    ),
                    FrameBlock(
                        "在线地图失败 / 超时",
                        [
                            SelfMsg("service", "onlineStatus='unavailable'\n保存基准不变", kind="degrade"),
                        ],
                    ),
                ],
            ),
            Msg("service", "router", "TripDetail + onlineJourney", kind="return", dashed=True),
            Msg("router", "repo", "{code:0,data:TripLatestDto}", kind="return", dashed=True),
            Msg("repo", "api", "GET /api/attractions + GET /api/guides", kind="http"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "资料读取成功",
                        [
                            Msg("api", "repo", "Attraction[] / Guide[]", kind="return", dashed=True),
                            SelfMsg("repo", "buildSnapshot：join 名称、坐标、讲解"),
                        ],
                    ),
                    FrameBlock(
                        "资料读取失败",
                        [
                            SelfMsg("repo", "保留已下载旧资料\ncontentWarnings", kind="degrade"),
                        ],
                    ),
                ],
            ),
            Msg("repo", "detail", "TripSnapshot", kind="return", dashed=True),
            Msg("detail", "cache", "select(snapshot) / cacheLatest(snapshot)"),
            Msg("cache", "room", "事务写入"),
            Msg("room", "db", "upsert owned_snapshots + trip_state"),
            Msg("db", "room", "提交", kind="return", dashed=True),
            Frame(
                "opt",
                [
                    FrameBlock(
                        "服务不可用 / 离线",
                        [
                            Msg("repo", "cache", "restore() / cached(versionId)"),
                            Msg("cache", "db", "SELECT scopeKey + versionId"),
                            Msg("db", "cache", "OwnedSnapshot / latest", kind="return", dashed=True),
                            Msg("cache", "detail", "旧执行快照 + 离线提示", kind="return", dashed=True),
                            NoteItem("exec_progress 按 versionId 保留；在线参考不静默改写执行基准。"),
                        ],
                    ),
                ],
            ),
        ],
    )

    onsite = SeqPanel(
        "场景 C · Android 前台定位、到点触发、音频与逐修订进度",
        "前台定位 → 30 s/50 m 显示门 → 连续 3 次触发 → MP3/TTS → Room 进度",
        [
            Participant("detail", "TripDetailFragment", "Android", "android"),
            Participant("route_map", "RouteMapHost", "Android", "android"),
            Participant("location", "ForegroundLocationController", "Android", "android"),
            Participant("consumer", "GuideLocationConsumer", "Android", "android"),
            Participant("trigger", "TriggerEngine", "Android", "android"),
            Participant("audio", "AudioPlayer", "Android", "android"),
            Participant("playback", "PlaybackSequence", "Android", "android"),
            Participant("progress", "ProgressRepository", "Android", "android"),
            Participant("dao", "ProgressDao /\nAppDatabase", "Room v3", "data"),
        ],
        [
            SelfMsg("detail", "initialize(selected, bundle, active)"),
            Msg("detail", "progress", "load(versionId)"),
            Msg("progress", "dao", "getByVersion(scopeKey, versionId)"),
            Msg("dao", "progress", "ProgressEntity[]", kind="return", dashed=True),
            Msg("progress", "detail", "进度状态", kind="return", dashed=True),
            Msg("detail", "route_map", "configure(...) → setRoute(spots, legs, offline)"),
            Msg("route_map", "detail", "地图就绪 / 自绘降级", kind="return", dashed=True),
            Frame(
                "opt",
                [
                    FrameBlock(
                        "页面可见且前台",
                        [
                            Msg("detail", "location", "visible(true) → request()"),
                            NoteItem("显示门：定位不超过 30 s；精确设点需精确定位权限且误差 ≤50 m。"),
                            Msg("location", "consumer", "onFix(fix)"),
                            Msg("consumer", "trigger", "observe(lat,lng,targets,played,cooldownUntil,now)"),
                            Frame(
                                "alt",
                                [
                                    FrameBlock(
                                        "连续 N 次命中且未播/未冷却",
                                        [
                                            Msg("trigger", "consumer", "Decision(triggerActivityId)", kind="return", dashed=True),
                                            Msg("consumer", "detail", "evaluateTrigger → playSpot(spot,false)", kind="return", dashed=True),
                                            Msg("detail", "audio", "play(attractionId, guideText)"),
                                            Msg("audio", "playback", "begin(id, text)"),
                                            Frame(
                                                "alt",
                                                [
                                                    FrameBlock(
                                                        "预置 MP3 文本/字节哈希通过",
                                                        [
                                                            SelfMsg("audio", "播放 assets/audio/<id>.mp3"),
                                                            Msg("audio", "detail", "onPlaybackStarted", kind="return", dashed=True),
                                                            Msg("detail", "progress", "markPlayed(versionId, activityId, 10 min)"),
                                                            Msg("progress", "dao", "setPlayed + cooldownUntil"),
                                                            Msg("dao", "progress", "提交", kind="return", dashed=True),
                                                        ],
                                                    ),
                                                    FrameBlock(
                                                        "预置缺失 / 哈希失败",
                                                        [
                                                            SelfMsg("audio", "回退 TTS 播放讲解文本", kind="degrade"),
                                                            NoteItem("TTS 成功开始后同样写 played/playedAt/cooldownUntil。"),
                                                        ],
                                                    ),
                                                ],
                                            ),
                                        ],
                                    ),
                                    FrameBlock(
                                        "首次命中 / 冷却 / 已播 / 非最近点",
                                        [
                                            Msg("trigger", "consumer", "Decision(triggerActivityId=null)", kind="return", dashed=True),
                                            SelfMsg("trigger", "保持计数/清计数\n不自动重播", kind="degrade"),
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    ),
                ],
            ),
            Frame(
                "opt",
                [
                    FrameBlock(
                        "定位不可用 / 权限拒绝",
                        [
                            Msg("location", "consumer", "onUnavailable(event)", kind="degrade"),
                            Msg("consumer", "detail", "转手动模式", kind="return", dashed=True),
                            NoteItem("用户仍可手动选择讲解、标记到达/完成；不阻断路线浏览。"),
                        ],
                    ),
                ],
            ),
            Msg("detail", "progress", "markArrived(spot) / markCompleted(spot)"),
            Msg("progress", "dao", "exec_progress: versionId + activityId"),
            Msg("dao", "progress", "写入成功", kind="return", dashed=True),
            NoteItem("onPause：stopTracking + RouteMapHost.onPause；进度按修订保留，切换版本不覆写另一修订。"),
        ],
    )
    return [save, read, onsite]


def build_fig4_8() -> list[SeqPanel]:
    discover = SeqPanel(
        "场景 A · 发现精选、明确应用与草稿 CAS",
        "应用精选只更新当前条件；clientRequestId 幂等重放，草稿变化或请求哈希不一致返回 4001",
        [
            Participant("client", "DiscoverPage / DiscoverFragment", "Web / Android", "android"),
            Participant("router", "discoverRouter", "Server", "server"),
            Participant("service", "experience/service.ts", "Server", "server"),
            Participant("condition", "condition/service.ts", "Server", "server"),
            Participant("db", "DISCOVER_ARTICLE /\nDISCOVER_APPLICATION", "SQLite", "data"),
        ],
        [
            Msg("client", "router", "GET /api/discover\n可选认证", kind="http"),
            Msg("router", "service", "listArticles(userId?, query)"),
            Msg("service", "db", "SELECT DISCOVER_ARTICLE WHERE status='PUBLISHED'"),
            Msg("db", "service", "文章行 + 收藏状态", kind="return", dashed=True),
            Msg("service", "router", "articleDto[]", kind="return", dashed=True),
            Msg("router", "client", "{code:0,data:Page<Article>}", kind="return", dashed=True),
            NoteItem("非管理读取只返回 PUBLISHED；articleDto 标记 verificationStatus='UNVERIFIED'。"),
            Msg("client", "router", "PUT /api/discover/:id/favorite\n{active}", kind="http"),
            SelfMsg("router", "requireAuth → setFavorite(ARTICLE,id,active)"),
            Msg("router", "service", "setFavorite(userId, 'ARTICLE', id, active)"),
            Msg("service", "router", "{favorite, active}", kind="return", dashed=True),
            Msg("router", "client", "{code:0,data:...}", kind="return", dashed=True),
            Msg(
                "client",
                "router",
                "POST /api/discover/:id/apply\nexpectedPrefId · expectedUpdatedAt · stops · clientRequestId",
                kind="http",
            ),
            SelfMsg("router", "requireAuth → withOperationLimit(userId)"),
            Msg("router", "service", "applyArticle(userId, id, input)"),
            Msg("service", "db", "articleRow(id,userId)：检查可见性"),
            Msg("service", "condition", "getPreference(userId)"),
            Msg("condition", "service", "当前 Preference", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "clientRequestId 已存在",
                        [
                            Msg("service", "db", "SELECT DISCOVER_APPLICATION\nWHERE user_id + request_id"),
                            Msg("db", "service", "{request_hash,result}", kind="return", dashed=True),
                            Frame(
                                "alt",
                                [
                                    FrameBlock(
                                        "请求哈希一致且草稿未变",
                                        [
                                            Msg("service", "router", "JSON.parse(prior.result)", kind="return", dashed=True),
                                            Msg("router", "client", "幂等返回原 ConditionView", kind="return", dashed=True),
                                            NoteItem("不再写条件或新应用记录。"),
                                        ],
                                    ),
                                    FrameBlock(
                                        "哈希不同 / 草稿此后已修改",
                                        [
                                            SelfMsg("service", "AppError 4001", kind="degrade"),
                                            Msg("service", "router", "{code:4001,data:null}", kind="return", dashed=True),
                                            Msg("router", "client", "刷新条件后重新确认应用", kind="return", dashed=True),
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    ),
                    FrameBlock(
                        "首次应用",
                        [
                            Frame(
                                "alt",
                                [
                                    FrameBlock(
                                        "prefId / updatedAt CAS 不一致",
                                        [
                                            SelfMsg("service", "AppError 4001\n当前草稿已在另一处修改", kind="degrade"),
                                            Msg("service", "router", "{code:4001,data:null}", kind="return", dashed=True),
                                            Msg("router", "client", "刷新条件后重试", kind="return", dashed=True),
                                        ],
                                    ),
                                    FrameBlock(
                                        "CAS 通过",
                                        [
                                            SelfMsg(
                                                "service",
                                                "validateStops：2–7 点、角色有序\n库内 ID/坐标一致、停留 0–1440",
                                            ),
                                            Msg(
                                                "service",
                                                "condition",
                                                "updatePreference({routeStops,\nmustVisit:[], waypointMode:'MANUAL'})",
                                            ),
                                            Msg("condition", "service", "ConditionView", kind="return", dashed=True),
                                            Msg("service", "db", "INSERT DISCOVER_APPLICATION\n(request_hash,result)"),
                                            Msg("db", "service", "提交", kind="return", dashed=True),
                                            Msg("service", "router", "ConditionView", kind="return", dashed=True),
                                            Msg("router", "client", "路线点已应用，请核对后生成路线", kind="return", dashed=True),
                                        ],
                                    ),
                                ],
                            ),
                        ],
                    ),
                ],
            ),
            NoteItem("应用精选不自动确认、不生成、不保存；前端回到条件卡后再走确认/生成/保存。", tone="warning"),
        ],
    )

    community = SeqPanel(
        "场景 B · 图片净化、图文发帖、管理员 CAS 审核与受控访问",
        "图片先去元数据独立持久化；新帖/编辑均 PENDING；管理员按 expectedUpdatedAt CAS 审核",
        [
            Participant("client", "CommunityPage / CommunityFragment", "Web / Android", "android"),
            Participant("router", "communityRouter", "Server", "server"),
            Participant("media", "experience/media.ts", "Server", "server"),
            Participant("service", "experience/service.ts", "Server", "server"),
            Participant("db", "COMMUNITY_* / CONTENT_AUDIT", "SQLite + media", "data"),
            Participant("admin_router", "adminRouter", "Server", "server"),
            Participant("admin", "AdminPage", "Web", "data"),
        ],
        [
            Msg(
                "client",
                "router",
                "POST /api/community/media\n{filename,mimeType,dataBase64}",
                kind="http",
            ),
            SelfMsg("router", "requireAuth → rateLimit(30/min)\n独立 6 MiB JSON 解析"),
            Msg("router", "media", "uploadMedia(userId, input)"),
            SelfMsg("media", "Base64 校验 → sanitizeImage\nPNG/JPEG/WebP 结构/尺寸/去元数据"),
            SelfMsg("media", "账号配额 ≤100 MiB\n写 data/media + COMMUNITY_MEDIA", kind="degrade"),
            Msg("media", "db", "INSERT COMMUNITY_MEDIA\n{id,filename,mime_type,bytes}"),
            Msg("db", "media", "提交", kind="return", dashed=True),
            Msg("media", "router", "{id,url,mimeType,bytes}", kind="return", dashed=True),
            Msg("router", "client", "{code:0,data:Media}", kind="return", dashed=True),
            Msg(
                "client",
                "router",
                "POST /api/community/posts\ntitle/body/type/topic/attractionIds/mediaIds/clientRequestId",
                kind="http",
            ),
            SelfMsg("router", "requireAuth → rateLimit(20/hour)"),
            Msg("router", "service", "savePost(userId, undefined, input)"),
            SelfMsg("service", "clientRequestId 查重\n景点存在、图片属于本人且不重复"),
            Msg("service", "db", "INSERT COMMUNITY_POST(status='PENDING')\n+ COMMUNITY_POST_MEDIA(seq)"),
            Msg("db", "service", "PostDTO（作者可见审核状态）", kind="return", dashed=True),
            Msg("service", "router", "PostDTO", kind="return", dashed=True),
            Msg("router", "client", "已提交审核·其他用户不可见", kind="return", dashed=True),
            NoteItem("游客/其他用户只能读取 PUBLISHED；评论、编辑同样回 PENDING；举报只针对 PUBLISHED。"),
            Msg(
                "admin",
                "admin_router",
                "PATCH /api/admin/posts/:id\n{status,note,expectedUpdatedAt}",
                kind="http",
            ),
            SelfMsg("admin_router", "requireAuth → assertAdmin\n每请求检查角色与限制"),
            Msg("admin_router", "service", "moderate(userId,'POST',id,status,note,expectedUpdatedAt)"),
            Msg("service", "db", "SELECT 最新 COMMUNITY_POST"),
            Msg("db", "service", "当前 updated_at", kind="return", dashed=True),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "expectedUpdatedAt 不一致",
                        [
                            SelfMsg("service", "AppError 4001", kind="degrade"),
                            Msg("service", "admin_router", "{code:4001,data:null}", kind="return", dashed=True),
                            Msg("admin_router", "admin", "刷新后重新审核", kind="return", dashed=True),
                            NoteItem("事务回滚，不写状态或审计。"),
                        ],
                    ),
                    FrameBlock(
                        "CAS 通过",
                        [
                            Msg("service", "db", "UPDATE status/note/updated_at\nINSERT CONTENT_AUDIT"),
                            Msg("db", "service", "PostDTO", kind="return", dashed=True),
                            Msg("service", "admin_router", "PostDTO", kind="return", dashed=True),
                            Msg("admin_router", "admin", "审核结果", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
            NoteItem("审核发布后，其他账号才可读取、点赞、收藏、评论与举报。"),
            Msg("client", "router", "GET /api/community/media/:id\n可选认证", kind="http"),
            Msg("router", "media", "readableMedia(id, userId?)"),
            Msg("media", "db", "media JOIN POST_MEDIA JOIN POST\n检查 PUBLISHED / 作者 / 管理员"),
            Frame(
                "alt",
                [
                    FrameBlock(
                        "公开帖子图片或作者/管理员",
                        [
                            Msg("db", "media", "允许访问", kind="return", dashed=True),
                            Msg("media", "router", "sendFile(media.path)", kind="return", dashed=True),
                            Msg("router", "client", "图片字节", kind="return", dashed=True),
                            NoteItem("响应头：X-Content-Type-Options:nosniff；Cache-Control:private,no-store。"),
                        ],
                    ),
                    FrameBlock(
                        "待审/未关联图片且非作者/管理员",
                        [
                            Msg("db", "media", "不可见", kind="return", dashed=True),
                            Msg("media", "router", "404 / 403", kind="return", dashed=True),
                            Msg("router", "client", "明确不可见，不伪造图片", kind="return", dashed=True),
                        ],
                    ),
                ],
            ),
        ],
    )
    return [discover, community]


def render_all() -> None:
    figures = [
        ("fig4_1_class_auth", build_fig4_1),
        ("fig4_3_class_planning", build_fig4_3),
        ("fig4_5_class_execution", build_fig4_5),
        ("fig4_7_class_experience", build_fig4_7),
    ]
    for stem, builder in figures:
        diagram = builder()
        svg_path = OUT_DIR / f"{stem}.svg"
        png_path = OUT_DIR / f"{stem}.png"
        diagram.save(f"{stem}.svg")
        subprocess.run(
            [
                "/usr/bin/rsvg-convert",
                "-w",
                str(WIDTH),
                "-b",
                "#FFFFFF",
                "-o",
                str(png_path),
                str(svg_path),
            ],
            check=True,
        )
        print(f"{stem}.svg  {diagram.svg.width}×{diagram.svg.height}")
        print(f"{stem}.png  rendered at width {WIDTH}")

    sequences = [
        (
            "fig4_2_seq_auth",
            "图 4-2",
            "多端登录、桌面代理连接与账号限权校验序列图",
            "Android 认证/限号与会话安装，Windows 健康检查、原子切换与本地代理保护",
            build_fig4_2,
        ),
        (
            "fig4_4_seq_planning",
            "图 4-4",
            "商讨偏好、行程生成与调整/采用/撤销序列图",
            "规则优先抽取、条件确认、独立校验、预览不落库与凭证事务",
            build_fig4_4,
        ),
        (
            "fig4_6_seq_execution",
            "图 4-6",
            "行程保存、跨端读取与 Android 前台到点讲解序列图",
            "版本复核/CAS、同账号回读、Room 缓存、前台定位与音频/进度",
            build_fig4_6,
        ),
        (
            "fig4_8_seq_experience",
            "图 4-8",
            "发现精选应用、图文发帖与管理员 CAS 审核序列图",
            "应用幂等、图片净化、待审发布、管理员 CAS 与媒体受控访问",
            build_fig4_8,
        ),
    ]
    for stem, figure_no, title, subtitle, builder in sequences:
        render_sequence(figure_no, title, subtitle, builder(), stem)


if __name__ == "__main__":
    render_all()
