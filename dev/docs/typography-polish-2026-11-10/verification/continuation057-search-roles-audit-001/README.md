# Current012 three-role search audit 057

本审计接受限定的三轮实际 normal-UI 搜索 case：ORIGIN、WAYPOINT、DESTINATION 各完成固定G5搜索→完整 own candidate preview→仅加入本地编辑草稿→读实际选中新名称行→正常取消→完整protected条件/V7事实哈希保持。SourceRoot为封存point-search-current012-054-preparation，三个实际session为search054-origin-001、search054-waypoint-001、search054-destination-001。实际时间范围为2026-11-14 01:56:03至01:58:42 UTC。本审计不扩展到候选013，也未执行设备、HTTP、JDI、浏览器或产品操作。

程序分析与图像分析分别保存在audit-report.json和visual-review.json。程序独立核对了3/3 available/completed/exit0/normalCancel case、6个API32/display6/font1/nightyes/prefs738 guard、12次固定protected GET200记录、18个UI快照及18个原始PNG的录制SHA/IHDR。三组facts-before/facts-after逐字段与数组顺序完全一致：condition SHA均为6c0edd63816453efe09288a791ac8fec9564ae77dab6807fa02e6c6b62d970e1，V7 SHA均为591af1c6f8b7838e00a12b65e2f1e14a379fa185707d7569832ec05a25c9799e，MANUAL、原七个USER_TEXT未核验站点、五waypoints与V7 version7不变。完整protected响应在collector内存中全字段canonical后哈希；审计复核导出哈希、facts与封存代码执行边界，没有另发GET或补造原始响应。

| Actual role | Preview坐标文字 | Confirmed实际行读取 | Result |
| --- | --- | --- | --- |
| ORIGIN | 22.26,113.54 | 起点：G5受控搜索起点长中文名称，selected/未核验 | 完整case通过 |
| WAYPOINT | 22.265395929635513,113.54 | 途经1：G5受控搜索途经点长中文名称，selected/未核验 | 完整case通过 |
| DESTINATION | 22.270791859271025,113.54 | 终点：G5受控搜索终点长中文名称，selected/未核验 | 完整case通过 |

三个preview均显示正确role、POI_SEARCH和未核验，并匹配backend011既有3个受控search names及north(0/600/1200m)定义。确认后row仅证明name、role、selected、unverified与实际可见48dp边界；private coord/source字段没有读取。没有实际新save/apply，完整GET事实取消后恢复。全程为实际012 SHA3c95e6ed3235b367e0d30714dfafdfa5bd6d905c163ec3cfa4e8cf9e82e6df2d，原prefs SHA8c807c511776701011dfd5f4152fa3f9ae2ec510fddbbd16ca99c042ee8d611f。

图像目视计数为9张原件：每role的preview、confirmed-row、normal-cancel各一张。三组目标完整可读，WAYPOINT新长名称末字称换行显示完整；未接受其被遮住的邻行或整个页面。Preview底图出现北京标签，因此不把底图作为候选坐标定位/GPS证据。未测native Paint/HitRect、实际坐标私有字段、外部provider质量、整轮A1/A4/G5，所有full标志保留false。

source/snapshot归档为166文件、8,219,565bytes，低于允许149MiB。sources镜像完整封存054 producer输入及旧050/053失败/正常恢复边界；snapshots保留三个case的result/facts/永久lock及全部6组PNG/UI-safe JSON原件。所有copy与original的SHA/bytes相同，未改动旧源、旧失败锁或主文档。738-byte原prefs私密XML仅保留只读SHA引用用于证明LARGE，不复制凭据内容。

050失败仍只证明原origin行已选、尚未输入G5；当时outer因没有可见EditText失败。053失败已到preview/localconfirm/candidate clear，但当时未读到confirmed row；缺失Recycler触发失败。两个旧失败未被新054成功追溯改写。Root正常取消恢复摘要continuation053-search-normal-recovery-001与continuation054-search-cancel-recovery-001作为独立引用保存。

只读完整验证：

```powershell
$g5SearchAudit057='D:\AAA大三上\软件工程\问途立项\dev\docs\typography-polish-2026-11-10\verification\continuation057-search-roles-audit-001'
$env:TEMP=Join-Path $g5SearchAudit057 'tmp'
$env:TMP=$env:TEMP
$env:APPDATA=Join-Path $g5SearchAudit057 'home'
$env:LOCALAPPDATA=$env:APPDATA
$env:NODE_DISABLE_COMPILE_CACHE='1'
& 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' (Join-Path $g5SearchAudit057 'verify-audit.mjs')
```

审计已封存。audit057.mjs和seal057.mjs是一次性准备来源，不得重跑writer；verify-audit.mjs只读取original/source snapshot/报告封印，不触发新任务、设备或请求。
