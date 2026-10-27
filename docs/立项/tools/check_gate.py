"""Read-only checks for the AskWay course documents and editable PPTX.

Personal placeholders are allowed by the current request and reported separately.
These checks do not certify user research, permissions, legal compliance or grading.
"""
import sys
sys.dont_write_bytecode = True
from pathlib import Path
import re
import zipfile
import xml.etree.ElementTree as ET

BASE = Path(__file__).resolve().parent.parent  # docs/立项：01–04
NAMES = ['01_团队章程.md', '02_立项调查报告.md', '03_立项建议书.md', '04_问途立项报告.pptx']
problems = []
checks = 0

def require(condition, description):
    global checks
    checks += 1
    if not condition:
        print('FAIL ' + description)
        problems.append(description)

for filename in NAMES:
    require((BASE / filename).is_file(), '文件存在：' + filename)
if problems:
    raise SystemExit(1)

docs = {n: (BASE / n).read_text(encoding='utf-8') for n in NAMES[:3]}

def visible_text(markdown):
    lines = []
    for line in markdown.splitlines():
        s = line.strip()
        if re.fullmatch(r'[-| :]+', s):
            continue
        s = re.sub(r'!?\[([^\]]*)\]\([^)]*\)', r'\1', s)
        s = re.sub(r'^(?:#{1,6}\s*|>\s*|[-*]\s*|\d+\.\s*)', '', s)
        lines.append(re.sub(r'[|*`\s]', '', s))
    return ''.join(lines)

count = len(visible_text(docs[NAMES[0]]))
require(count <= 800, f'章程含分工表的可见字符数：{count} / 800')
print(f'INFO 章程含分工表可见字符数：{count} / 800')
for n,t in docs.items():
    require('\ufffd' not in t, n + '：无编码替换字符')
    require('v1.2' in t, n + '：版本为 v1.2')
    for target in re.findall(r'\]\(([^)]+)\)', t):
        if not re.match(r'https?://', target):
            target_path = (BASE / target.split('#',1)[0]).resolve()
            require(target_path.exists(), n + '：本地引用 ' + target)
    print('INFO ' + n + '：姓名占位 ' + str(t.count('[姓名待填]')))
    active = []
    for line in t.splitlines() + ['']:
        if line.startswith('|'):
            active.append(line)
        elif active:
            widths = [len(x.split('|')) for x in active]
            require(len(set(widths)) == 1, n + '：表格列数一致')
            active = []

survey = docs[NAMES[1]]
proposal = docs[NAMES[2]]
require([int(x) for x in re.findall(r'^## (\d+)\.', survey, re.M)] == list(range(7)), '调查报告包含 0—6 章')
require([int(x) for x in re.findall(r'^## (\d+)\.', proposal, re.M)] == list(range(11)), '建议书包含 A-1 的 0—10 章')
require(len(re.findall(r'^\| P0 \|', proposal, re.M)) == 5, '建议书五项 P0')
require('```mermaid' in proposal, '建议书包含架构图源')
require('50,000' in proposal and '600' in proposal and '不包含该许可' in proposal, '建议书区分验证预留和年度许可')
require('50,000' in survey and '未包含上述年度技术服务许可' in survey, '调查报告明确许可费用边界')

ns = {'p':'http://schemas.openxmlformats.org/presentationml/2006/main', 'a':'http://schemas.openxmlformats.org/drawingml/2006/main'}
with zipfile.ZipFile(BASE / NAMES[3]) as z:
    require(z.testzip() is None, 'PPTX ZIP 完整')
    pages = sorted([n for n in z.namelist() if re.fullmatch(r'ppt/slides/slide\d+\.xml', n)], key=lambda n:int(re.search(r'(\d+)\.xml',n).group(1)))
    require(len(pages)==18, 'PPT 为 18 页')
    size = ET.fromstring(z.read('ppt/presentation.xml')).find('p:sldSz', ns)
    sw,sh = int(size.get('cx')),int(size.get('cy'))
    texts = []
    for i,n in enumerate(pages,1):
        page = ET.fromstring(z.read(n))
        joined=' | '.join(x.text or '' for x in page.findall('.//a:t',ns))
        texts.append(joined)
        for xf in page.findall('.//p:sp/p:spPr/a:xfrm',ns)+page.findall('.//p:graphicFrame/p:xfrm',ns):
            off,ext = xf.find('a:off',ns),xf.find('a:ext',ns)
            if off is None or ext is None:
                continue
            x,y,cx,cy = int(off.get('x')),int(off.get('y')),int(ext.get('cx')),int(ext.get('cy'))
            require(x>=-10 and y>=-10 and x+cx<=sw+100 and y+cy<=sh+100, f'PPT 第{i}页对象在画布内')
    require(texts[1].count('[姓名待填]') in (0,5), '团队页姓名字段数量合理')
    require('五项核心功能' in texts[8], 'PPT 五项核心功能页')
    require('5 万元' in texts[14] and '不含高德年度许可' in texts[14], 'PPT 预算页可见许可门槛')
    for term in ('12 项 MVP','一套代码产出 iOS','现金成本接近零','市场空白清晰','调查确认：市场上尚不存在'):
        require(term not in '\n'.join(texts), 'PPT 已清除旧承诺：'+term)
    note_files=[n for n in z.namelist() if re.fullmatch(r'ppt/notesSlides/notesSlide\d+\.xml',n)]
    require(len(note_files)==18, 'PPT 18 页均含说明或来源备注')
    note_text='\n'.join(' '.join(x.text or '' for x in ET.fromstring(z.read(n)).findall('.//a:t',ns)) for n in note_files)
    require('https://lbs.amap.com/upgrade#price' in note_text, 'PPT 引用已核实定价页')
    require('https://www.trip.com/newsroom/how-trip-com-helps-you-navigate-any-destination/' in note_text, 'PPT 引用具体产品文章')
    tbl=ET.fromstring(z.read(pages[14])).find('.//a:tbl',ns)
    values=[]
    for row in tbl.findall('a:tr',ns)[1:]:
        cell=row.findall('a:tc',ns)[1]
        values.append(int(''.join(x.text or '' for x in cell.findall('.//a:t',ns))))
    require(sum(values[:-1])==values[-1]==600, 'PPT 预算分项合计为 600 元')

print('RESULT ' + ('PASS：文件结构与一致性检查通过；个人信息按用户要求留待补充。' if not problems else f'FAIL：{len(problems)} 项'))
print(f'CHECKS {checks}，失败 {len(problems)}')
print('INFO 未检查真实调研完成、账号资格、政策合规或教师评分；本次不要求压缩包。')
raise SystemExit(bool(problems))
