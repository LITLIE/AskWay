"""Render the approved AskWay A geometry. Pillow only; writes to project resources/evidence."""
from pathlib import Path
from PIL import Image, ImageDraw
import json, hashlib
ROOT=Path(__file__).resolve().parents[1]
RES=ROOT/"app/src/main/res"
DOCS=ROOT.parent/"docs/product-experience-2026-11-29/android/icon-a"
DOCS.mkdir(parents=True,exist_ok=True)
def mark(im,transform=lambda x,y:(x,y),mono=False):
 d=ImageDraw.Draw(im); ratio=im.width/512
 def p(x,y):
  x,y=transform(x,y);return x*ratio,y*ratio
 scale=p(1,0)[0]-p(0,0)[0]; ink="#ffffff" if mono else "#faf9f6"
 pts=[p(125,367),p(244,115)]
 pts += [p((1-t)**2*244+2*(1-t)*t*256+t*t*269,(1-t)**2*115+2*(1-t)*t*89+t*t*115) for t in [i/64 for i in range(1,65)]]
 pts += [p(387,367)]
 d.line(pts,fill=ink,width=round(32*scale));d.line([p(177,274),p(335,274)],fill=ink,width=round(32*scale))
 for x,y in pts+[p(177,274),p(335,274)]:
  radius=16*scale;d.ellipse((x-radius,y-radius,x+radius,y+radius),fill=ink)
 for x in [125,387]:
  cx,cy=p(x,367);radius=29*scale;d.ellipse((cx-radius,cy-radius,cx+radius,cy+radius),fill="#ffffff" if mono else "#e8a33d")
def legacy(size,rounded=False):
 n=size*8;im=Image.new("RGBA",(n,n));d=ImageDraw.Draw(im)
 if rounded:d.ellipse((0,0,n-1,n-1),fill="#082d3d")
 else:d.rounded_rectangle((0,0,n-1,n-1),radius=n*116/512,fill="#082d3d")
 mark(im);return im.resize((size,size),Image.Resampling.LANCZOS)
def adaptive(size,shape="circle",mono=False):
 n=size*8;im=Image.new("RGBA",(n,n),"#e9e5df" if mono else "#082d3d");fg=Image.new("RGBA",(n,n))
 mark(fg,lambda x,y:(((x*.155+14.32)-18)/72*512,((y*.155+16.18)-18)/72*512),mono)
 if mono:
  ink=Image.new("RGBA",(n,n),"#082d3d");ink.putalpha(fg.getchannel("A"));fg=ink
 im.alpha_composite(fg);mask=Image.new("L",(n,n));d=ImageDraw.Draw(mask)
 if shape=="circle":d.ellipse((0,0,n-1,n-1),fill=255)
 else:d.rounded_rectangle((0,0,n-1,n-1),radius=n*.24,fill=255)
 im.putalpha(mask);return im.resize((size,size),Image.Resampling.LANCZOS)
records=[]
for density,size in [("mdpi",48),("hdpi",72),("xhdpi",96),("xxhdpi",144),("xxxhdpi",192)]:
 folder=RES/f"mipmap-{density}";folder.mkdir(exist_ok=True)
 for name,rounded in [("ic_launcher.png",False),("ic_launcher_round.png",True)]:
  file=folder/name;legacy(size,rounded).save(file);records.append({"file":str(file.relative_to(ROOT)).replace(chr(92),"/"),"width":size,"height":size,"sha256":hashlib.sha256(file.read_bytes()).hexdigest()})
legacy(512).save(DOCS/"icon-a-512.png")
sheet=Image.new("RGB",(900,580),"#faf9f6");d=ImageDraw.Draw(sheet)
for i,mode in enumerate(["legacy","circle","squircle","mono"]):
 def icon(size):return legacy(size) if mode=="legacy" else adaptive(size,"squircle" if mode=="squircle" else "circle",mode=="mono")
 img=icon(160);sheet.paste(img,(40+i*215,45),img);d.text((40+i*215,220),mode,fill="#082d3d")
 for j,size in enumerate([48,32,24]):
  img=icon(size);sheet.paste(img,(40+i*215,265+j*70),img)
sheet.save(DOCS/"icon-a-android-review.png")
fg=Image.new("RGBA",(864,864));mark(fg,lambda x,y:((x*.155+14.32)/108*512,(y*.155+16.18)/108*512))
violations=sum(1 for y in range(864) for x in range(864) if fg.getpixel((x,y))[3]>0 and ((x+.5)/8-54)**2+((y+.5)/8-54)**2>33**2)
assert violations==0
manifest=json.loads((DOCS/"manifest.json").read_text(encoding="utf-8"));manifest["legacy"]=records;manifest["pixelCheck"]["pixelsOutsideSafeCircle"]=violations
(DOCS/"manifest.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2),encoding="utf-8")
print("Generated 10 density PNGs and preview; central 66dp safety circle check passed.")
