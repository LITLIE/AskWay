"""Source-aligned illustrative UI overview, not an Android/device rendering.

Reads existing Android colors/labels and existing Chinese fonts. All output
stays under dev/docs. Example travel data is deliberately labeled as such.
"""
from pathlib import Path
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont

PROJECT = Path(__file__).resolve().parents[1]
RES = PROJECT / "askway-android/app/src/main/res"
OUT = PROJECT / "docs/mobile-ui-2026-10-29/ui-preview.png"
A = "{http://schemas.android.com/apk/res/android}"
COLORS = {n.attrib["name"]: n.text for n in ET.parse(RES / "values/colors.xml").getroot() if n.tag == "color"}
LAYOUTS = {name: ET.parse(RES / "layout" / f"{name}.xml").getroot() for name in
           ("fragment_planning", "fragment_trip_list", "item_trip_card", "fragment_trip_detail")}
LABELS = {node.get(A + "id", "").removeprefix("@+id/"): node.get(A + "text", "")
          for root in LAYOUTS.values() for node in root.iter() if node.get(A + "id")}
FONT_PATH = Path("C:/Windows/Fonts/msyh.ttc")
assert FONT_PATH.is_file(), "Use existing Chinese font; no download attempted."
FONTS = {s: ImageFont.truetype(str(FONT_PATH), s) for s in (12, 14, 16, 18, 20, 22, 25, 32)}
INK, MUTED, BLUE, SOFT, BG = (COLORS[k] for k in ("ink_primary", "ink_secondary", "brand", "sea_soft", "askway_bg"))
IMG = Image.new("RGB", (1540, 1120), "#EDF0EF")
D = ImageDraw.Draw(IMG)


def text(x, y, value, size=16, color=INK):
    D.text((x, y), value, font=FONTS[size], fill=color)


def wrap(x, y, value, width, size=16, color=INK, line=26):
    row = ""
    for ch in value:
        if ch == "\n" or (row and D.textlength(row + ch, font=FONTS[size]) > width):
            text(x, y, row, size, color)
            row = "" if ch == "\n" else ch
            y += line
        else:
            row += ch
    if row:
        text(x, y, row, size, color)
        y += line
    return y


def box(x, y, w, h, fill="white", radius=18):
    D.rounded_rectangle((x, y, x + w, y + h), radius=radius, fill=fill)


def button(x, y, label, w=278, secondary=False):
    box(x, y, w, 48, SOFT if secondary else BLUE, 14)
    assert D.textlength(label, font=FONTS[16]) <= w - 16, label
    text(x + (w - D.textlength(label, font=FONTS[16])) / 2, y + 12, label, 16, BLUE if secondary else "white")


def phone(i, title, tab=0, tour=False):
    x, y = 30 + i * 380, 160
    box(x, y, 340, 840, "#18313F", 32)
    box(x + 6, y + 6, 328, 828, BG, 28)
    box(x + 6, y + 6, 328, 88, "white", 26)
    text(x + 22, y + 18, "9:41", 12)
    text(x + 259, y + 18, "● 100%", 12)
    text(x + 22, y + 48, ("‹  " if tour else "") + title, 22)
    if not tour:
        box(x + 6, y + 760, 328, 74, "white", 20)
        for j, label in enumerate(("问途", "行程", "我的")):
            tx = x + 32 + j * 103
            if j == tab:
                box(tx - 5, y + 773, 74, 36, SOFT, 18)
            text(tx + 14, y + 780, label, 16, BLUE if j == tab else MUTED)
    return x + 30, y + 112


text(30, 24, "问途 0.4.1 · 海岸风格与手机操作层级", 32)
text(30, 78, "界面示意 / 示例数据：读取当前源码色彩和部分文案绘制，非 Android 实际渲染或真机截图。", 18, MUTED)
text(30, 112, "四个局部视图展示条件分组、路线时间轴、旅行概要和固定播放器；滚动内容不在图中完整展开。", 16, MUTED)

x, y = phone(0, "问途 · 核对条件")
box(x, y, 278, 56, SOFT)
text(x + 14, y + 15, "2 · 核对条件", 20, BLUE)
text(x, y + 74, "珠海海边半日游", 22)
text(x, y + 110, "核对条件后，一起安排路线", 14, MUTED)
text(x, y + 153, "出行时间与地点", 18, BLUE)
for i, (field, value) in enumerate((("出行日期", "2026-10-31"), ("出发时间", "09:00"),
                                   ("可用时长", "240 分钟"), ("出发地点", "海滨公园"), ("结束地点", "野狸岛"))):
    top = y + 188 + i * 70
    box(x, top, 278, 62)
    D.rounded_rectangle((x, top, x + 278, top + 62), radius=14, outline=COLORS["outline_soft"], width=1)
    text(x + 14, top + 8, field, 14, BLUE)
    text(x + 14, top + 32, value, 14, MUTED)
text(x, y + 545, "向下查看预算、交通与同行偏好", 14, MUTED)
box(x - 8, y + 584, 294, 58)
box(x, y + 590, 208, 46, BG, 14)
text(x + 9, y + 604, "说说你的旅行想法", 14, MUTED)
button(x + 216, y + 590, "发送", 62)

x, y = phone(1, "问途 · 看路线")
box(x, y, 278, 56, SOFT)
text(x + 14, y + 15, "3 · 看路线，准备出发", 18, BLUE)
text(x, y + 76, "为你安排的路线", 22)
text(x, y + 112, "3 站 · 240 分钟", 16, MUTED)
wrap(x, y + 141, "已知费用 60 元 · 部分费用待核实", 278, 14, MUTED)
for i, (name, time) in enumerate((("珠海渔女", "09:20—10:00"), ("城市阳台", "10:20—11:00"), ("野狸岛", "11:30—12:20"))):
    top = y + 195 + i * 102
    if i < 2:
        D.line((x + 18, top + 26, x + 18, top + 113), fill=COLORS["outline_soft"], width=3)
    D.ellipse((x + 2, top + 10, x + 34, top + 42), fill=SOFT)
    text(x + 12, top + 16, str(i + 1), 14, BLUE)
    box(x + 46, top, 232, 86)
    text(x + 60, top + 13, name, 18)
    text(x + 60, top + 48, time, 14, MUTED)
    text(x + 227, top + 48, "调整", 12, BLUE)
button(x, y + 517, "展开出行提醒（4）", secondary=True)
button(x, y + 579, LABELS.get("btn_save") or "保存这次行程")

x, y = phone(2, "我的行程", 1)
text(x, y, "每段旅行，都有安排", 22)
wrap(x, y + 44, "本机行程已恢复，可继续游览。", 278, 14, MUTED)
box(x, y + 96, 278, 368)
box(x + 16, y + 112, 100, 28, SOFT, 14)
text(x + 29, y + 116, "正在游览", 14, BLUE)
text(x + 16, y + 158, "出行 · 2026-10-31", 22, BLUE)
text(x + 16, y + 198, "珠海海边半日游", 20)
wrap(x + 16, y + 240, "3 个景点 · 约 240 分钟\n已知费用 60 元，部分待核实\n珠海渔女 → 城市阳台 → 野狸岛", 246, 14, MUTED)
button(x + 16, y + 336, "继续游览", 246)
text(x + 28, y + 398, "历史修订与安排（2 份）", 14, BLUE)
wrap(x, y + 490, "2 份安排已保存在本机\n可恢复各修订的游览进度", 278, 16, MUTED)
button(x, y + 576, "去问途规划")

x, y = phone(3, "现场游览", tour=True)
box(x, y, 278, 188)
text(x + 16, y + 16, "珠海海边半日游", 14, MUTED)
text(x + 16, y + 52, "当前站 · 珠海渔女", 22)
text(x + 16, y + 94, "已完成 0 / 3 站", 14, MUTED)
button(x + 16, y + 126, "我已到达当前站", 246)
button(x, y + 207, "前往当前站", secondary=True)
button(x, y + 269, "查看当前站讲解", secondary=True)
box(x, y + 337, 278, 132)
text(x + 14, y + 350, "游览与定位", 18)
wrap(x + 14, y + 388, "开启精确定位后，靠近景点可自动播放讲解。", 246, 14, MUTED, 24)
text(x + 14, y + 443, "定位与手动操作   ›", 14, BLUE)
box(x - 8, y + 513, 294, 150)
text(x + 8, y + 525, "珠海渔女 · 景点讲解", 18)
text(x + 8, y + 558, "本机讲解资料", 12, MUTED)
button(x + 8, y + 590, "播放讲解", 170)
button(x + 188, y + 590, "停止", 80, True)

for i, label in enumerate(("01 条件分组与选择器", "02 时间轴与提醒层级", "03 日期、概要与修订", "04 当前站与固定播放")):
    text(38 + i * 380, 1024, label, 18)
text(30, 1072, "实际测量、换行、键盘、大字体、地图、定位、音频和操作结果以 0.4.1 真机验收为准。", 16, MUTED)
OUT.parent.mkdir(parents=True, exist_ok=True)
IMG.save(OUT)
print(OUT)
