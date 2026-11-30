"""Package the current product candidate without credentials, business data or dependencies."""
from pathlib import Path
import subprocess, zipfile, json, hashlib
DEV=Path(__file__).resolve().parent.parent
REPO=DEV.parent
DELIVERY=DEV/'交付/AskWay-0.5.0-product-experience'
ROOTS=('dev/askway-android/','dev/askway-server/','dev/askway-web/','dev/askway-desktop/','dev/scripts/')
DELIVERY.mkdir(parents=True,exist_ok=True)
def git(*args):
    return subprocess.run(['git',*args],cwd=REPO,check=True,capture_output=True).stdout
files=set()
for args in [('diff','--name-only','-z','HEAD'),('ls-files','--others','--exclude-standard','-z')]:
    files.update(p for p in git(*args).decode('utf-8').split('\0') if p)
files=sorted(p for p in files if p.startswith(ROOTS))
records=[]
with zipfile.ZipFile(DELIVERY/'AskWay-0.5.0-source-changes.zip','w',zipfile.ZIP_DEFLATED) as archive:
    archive.writestr('tracked-changes.patch',git('diff','--binary','HEAD','--',*ROOTS))
    for name in files:
        relative=Path(name)
        if relative.name in ('.env','.env.local','local.properties','keystore.properties') or relative.suffix in ('.db','.sqlite','.jks','.keystore') or any(p in relative.parts for p in ('node_modules','dist','.gradle','build')):
            raise RuntimeError('Refuse sensitive or generated source path: '+name)
        file=REPO/relative
        if file.is_file():
            content=file.read_bytes();archive.writestr('changed-files/'+name,content)
            records.append({'path':name,'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()})
    archive.writestr('source-manifest.json',json.dumps({'baseline':'92af36c8259ce2dabc4e995a6cad72b8ee97073c','files':records},ensure_ascii=False,indent=2))
    archive.writestr('README.txt','Complete changed files relative to the repository root, plus a tracked-only patch. New files are in changed-files. No credentials, databases, dependencies or historical APKs. Build from the full current workspace.\n')
with zipfile.ZipFile(DELIVERY/'AskWay-0.5.0-Web.zip','w',zipfile.ZIP_DEFLATED) as archive:
    for file in sorted((DEV/'askway-web/dist').rglob('*')):
        if file.is_file():archive.write(file,file.relative_to(DEV/'askway-web/dist').as_posix())
artifacts=[]
for file in sorted(DELIVERY.iterdir()):
    if file.is_file() and file.suffix in ('.apk','.exe','.zip'):
        content=file.read_bytes();artifacts.append({'file':file.name,'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()})
(DELIVERY/'artifacts.json').write_text(json.dumps({'version':'0.5.0','date':'2026-11-30','status':'implementation-delivered-clean-windows-acceptance-pending','artifacts':artifacts},ensure_ascii=False,indent=2),encoding='utf-8')
(DELIVERY/'SHA256SUMS.txt').write_text('\n'.join(a['sha256']+'  '+a['file'] for a in artifacts)+'\n',encoding='utf-8')
for artifact in artifacts:
    if artifact['file'].endswith('.zip'):
        with zipfile.ZipFile(DELIVERY/artifact['file']) as archive:assert archive.testzip() is None
print(json.dumps({'sourceFiles':len(records),'artifacts':artifacts},ensure_ascii=False,indent=2))
