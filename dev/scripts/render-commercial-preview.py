"""Draw a source-aligned UI overview with illustrative data; never a device screenshot.

Uses existing Pillow/fonts read-only. Writes only under this project's docs directory.
Android measurements, keyboard, SDK maps and device behavior require device QA.
"""
from pathlib import Path
import xml.etree.ElementTree as ET
from PIL import Image, ImageDraw, ImageFont

PROJECT = Path(__file__).resolve().parents[1]
RES = PROJECT / "askway-android/app/src/main/res"
OUT = PROJECT / "docs/commercial-2026-10-16/ui-preview.png"
colors = {n.attrib["name"]: n.text for n in ET.parse(RES / "values/colors.xml").getroot() if n.tag == "color"}
for layout in ("fragment_planning", "fragment_trip_list", "fragment_account", "fragment_trip_detail"):
    ET.parse(RES / "layout" / f"{layout}.xml")
font_path = Path("C:/Windows/Fonts/msyh.ttc")
assert font_path.is_file(), "Use an existing Chinese font; no download attempted."
FONT = {size: ImageFont.truetype(str(font_path), size) for size in (12, 14, 16, 18, 20, 22, 25, 28, 34)}
W, H = 1760, 940
image = Image.new("RGB", (W, H), "#EAF0F3")
draw = ImageDraw.Draw(image)
INK, MUTED, BLUE, SOFT = (colors[k] for k in ("ink_primary", "ink_secondary", "brand", "sea_soft"))

def text(x, y, value, size=16, color=INK):
    draw.text((x, y), value, font=FONT[size], fill=color)

def wrap(x, y, value, width, size=16, color=INK, line=26):
    row = ""
    for ch in value:
        if ch == "\n" or (row and draw.textlength(row + ch, font=FONT[size]) > width):
            text(x, y, row, size, color)
            row = "" if ch == "\n" else ch
            y += line
        else:
            row += ch
    if row:
        text(x, y, row, size, color)
        y += line
    return y

def box(x, y, width, height, fill="white", radius=18):
    draw.rounded_rectangle((x, y, x + width, y + height), radius=radius, fill=fill)

def button(x, y, label, width=260, fill=BLUE, color="white"):
    box(x, y, width, 46, fill, 14)
    tw = draw.textlength(label, font=FONT[16])
    text(x + (width - tw) / 2, y + 11, label, 16, color)

def phone(index, title, tab=0, tour=False):
    x, y = 30 + index * 346, 138
    box(x, y, 316, 716, "#172A34", 32)
    box(x + 6, y + 6, 304, 704, colors["askway_bg"], 28)
    box(x + 6, y + 6, 304, 88, "white", 28)
    text(x + 20, y + 20, "9:41", 12)
    text(x + 250, y + 20, "● 100%", 12)
    text(x + 20, y + 48, ("‹  " if tour else "") + title, 22)
    if not tour:
        box(x + 6, y + 638, 304, 72, "white", 20)
        for i, label in enumerate(("问途", "行程", "我的")):
            tx = x + 26 + i * 98
            if i == tab:
                box(tx - 3, y + 650, 72, 36, SOFT, 18)
            text(tx + 16, y + 657, label, 16, BLUE if i == tab else MUTED)
    return x + 20, y + 110

def route_map(x, y, height=160):
    box(x, y, 276, height, "#E6F3F5", 16)
    draw.polygon([(x+185,y), (x+276,y), (x+276,y+height), (x+126,y+height)], fill="#BEDFE8")
    pts = [(x+55,y+height-34), (x+126,y+height//2), (x+210,y+32)]
    draw.line(pts, fill=BLUE, width=4)
    for i, (px, py) in enumerate(pts):
        draw.ellipse((px-12,py-12,px+12,py+12), fill=BLUE)
        text(px-4,py-9,str(i+1),12,"white")
    text(x+16,y+12,"景点位置示意",14,MUTED)
    text(x+12,y+height-25,"连线表示顺序 · 非道路导航",12,MUTED)

text(30, 25, "问途 0.4.0  ·  手机规划与游览", 34)
text(30, 78, "界面示意与示例数据；依据当前页面结构和色彩绘制，非真机截图。", 18, MUTED)

x, y = phone(0, "问途")
box(x, y, 276, 270, SOFT)
text(x+16,y+18,"这次，想去哪里走走？",22)
wrap(x+16,y+60,"告诉问途你的出行想法，一起核对条件、比较路线，保存后出发。",242,16,MUTED)
text(x+16,y+144,"海边半日，步行少一点",16,BLUE)
text(x+16,y+184,"带家人慢慢逛",16,BLUE)
button(x+16,y+218,"登录后开始规划",244)
text(x,y+284,"新建旅行                 已保存行程",14,BLUE)
wrap(x,y+330,"你的需求和条件会随账号恢复，未保存路线可以重新生成。",276,16,MUTED)
box(x-6,706,288,60,"white")
box(x+4,716,206,40,"#F2F6F8",12)
text(x+14,725,"说说你的旅行想法",14,MUTED)
button(x+218,716,"发送",60)

x, y = phone(1, "路线预览")
text(x,y,"珠海 · 海边一日",22)
text(x,y+38,"3 个景点 · 约 4 小时",16,MUTED)
text(x,y+67,"已知费用 60 元 · 另有待核实项",14,MUTED)
route_map(x,y+108)
for i, name in enumerate(("珠海渔女", "城市阳台", "野狸岛")):
    top=y+286+i*55
    box(x,top,276,48)
    text(x+14,top+12,f"{i+1}   {name}",16)
    text(x+201,top+15,"调整",14,BLUE)
text(x,y+448,"先比较变化，再采用或撤销",14,MUTED)
button(x,y+476,"保存这次行程",276)

x, y = phone(2, "我的行程",1)
wrap(x,y,"每段旅行，都有自己的安排",276,22,line=32)
text(x,y+75,"本机行程已恢复，可离线继续游览。",14,MUTED)
box(x,y+117,276,278)
box(x+14,y+133,248,78,SOFT)
text(x+28,y+151,"珠海海边一日",20)
text(x+28,y+181,"2026-10-17  ·  3 个景点",14,MUTED)
text(x+18,y+232,"本机资料已保存",16,BLUE)
text(x+18,y+272,"2 次修订 · 查看历史安排",14,MUTED)
button(x+14,y+330,"继续游览",248)
button(x,y+432,"去问途规划",276)

x, y = phone(3, "我的",2)
box(x,y,276,100)
box(x+18,y+18,56,56,SOFT,28)
text(x+33,y+28,"我",22,BLUE)
text(x+88,y+20,"旅行者",20)
text(x+88,y+57,"账号与出行资料",14,MUTED)
for i,(title,subtitle) in enumerate((("出行偏好","在规划摘要中核对本次偏好"),("离线资料","已下载行程可继续游览"),("设置与反馈","服务地址与试用说明"))):
    top=y+124+i*108
    box(x,top,276,91)
    text(x+16,top+16,title,18)
    wrap(x+16,top+49,subtitle,242,14,MUTED,line=22)
button(x,y+468,"管理账号",276)

x,y = phone(4,"现场游览",tour=True)
box(x,y,276,174)
text(x+16,y+16,"珠海海边一日",16,MUTED)
text(x+16,y+52,"当前站 · 珠海渔女",22)
text(x+16,y+90,"已完成 0 / 3 站",14,MUTED)
button(x+16,y+119,"我已到达当前站",244)
route_map(x,y+190,142)
button(x,y+351,"前往当前站",276)
text(x,y+421,"定位与手动操作      ›",14,BLUE)
box(x-4,695,284,132)
text(x+12,707,"珠海渔女 · 景点讲解",16)
text(x+12,735,"本机讲解资料",12,MUTED)
draw.rounded_rectangle((x+12,760,x+260,763),2,fill=SOFT)
button(x+12,773,"播放讲解",158)
button(x+182,773,"停止",78,SOFT,BLUE)

for i,label in enumerate(("01  对话入口", "02  结构化路线", "03  旅行与修订", "04  账号与设置", "05  现场游览")):
    text(44+i*346,868,label,18)
text(30,910,"真实流程、动态错误提示、小屏/大字体/键盘、定位和音频仍需在手机上验收。",16,MUTED)
OUT.parent.mkdir(parents=True,exist_ok=True)
image.save(OUT)
print(OUT)
