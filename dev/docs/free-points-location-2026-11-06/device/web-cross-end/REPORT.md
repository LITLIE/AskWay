# 实际 Android V2 → Web V3 跨端验证

**6 / 6 组通过，0 失败，0 跳过，0 pageerror，退出码0。** 本验证在独立G2浏览器23组完全通过后执行，使用根任务仍运行的设备后端与Vite，没有重新搭建/停止服务，没有ADB、seed或直接条件API写入。

## 结果与 Android 消费文件

- **[Web实际保存的V3，供Android读取与缓存](run2/web-v3-for-android.json)**
- [Android V2经Web真实UI读取的对照](run2/android-v2-read-in-web.json)
- [逐组结果、时间、来源](run2/result.json)
- [实际命令/外层时间/退出码](run2/run.json)
- [标准输出](run2/command.log)
- [验证脚本](verify-device-web-cross-end.mjs)
- [Android端独立V2期望](../emulator/android-v2/selected-facts.json)

V3 versionId 为 `V-11691066-8941-46a3-b30c-c14cd334bb87`。真实Web变更只有中间两点顺序和 fixture-w1 的用户停留15→16分钟；坐标、source、stable ID 和note存在性保持。

| 字段 | Android V2 / Web读取 | Web V3 / fresh GET |
|---|---|---|
| 顺序 | fixture-o → fixture-w1 → fixture-w2 → fixture-d | fixture-o → fixture-w2 → fixture-w1 → fixture-d |
| fixture-w1 | G2_Search_Waypoint，POI_SEARCH，15min | 相同ID/名称/来源/坐标，16min |
| fixture-o | USER_TEXT | USER_TEXT |
| fixture-w2 / fixture-d | MAP_PICK / MAP_PICK | MAP_PICK / MAP_PICK |
| note | 四点均没有note字段 | 保留原缺省状态，没有补写或删改用户备注 |
| 历史 | V1为受控API准备的G1保留基线；V2为实际Android UI保存 | fresh读取证明V1和V2完整安全投影未改变 |

“其他点USER_TEXT”的早期口述与Android独立事实文件不一致，因此这里按实际文件和服务端读回值记录 MAP_PICK。没有为了迎合预期改写来源。图上/字段中的MAP_PICK是已保存的取得来源，不证明真实SDK或物理现场位置。

## 六组实际执行

| 组 | 操作与断言 | 结果 |
|---|---|---|
| 01 | 使用私有合成凭据在真实登录对话框登录；reload新文档后从历史点选V2；逐项比对Android独立期望的全部RouteStop字段、stayEvents、MANUAL、归属与空活动边界 | 通过 |
| 02 | 在任何Web修改前真实点选历史V1，保留安全投影用于修改后的不可变比较；明确V1来自受控API准备 | 通过 |
| 03 | 打开真实编辑器核对4行坐标/ID/角色/名称/备注；修改fixture-w1停留16，点击第二途经点“上移”；“应用路线点”恰好1请求，经原saveField链路提交 | 通过 |
| 04 | 实际确认条件、生成、保存为V3（处理review确认入口如需要）；返回版本号严格为3，路线事实与编辑结果一致 | 通过 |
| 05 | reload后从历史点选V3，确认16min；再点选V2和V1，与修改前的完整安全投影严格相等 | 通过 |
| 06 | 仅导出V2/V3安全TripLatestDto兼容投影和expectedRouteStops，扫描禁止raw/geometry/proof/凭据等字段 | 通过 |

所有条件写入均由真实UI产生；脚本没有使用API登录捷径。私有account/password只在进程内读取并填入实际登录表单，没有日志、报告或导出凭据/令牌。没有修改服务端代码、替换现有服务或操作真实手机。

API页面请求63次，外部页面请求0；截图2张。后台原本的提供者I/O为受控合成、本地路线估算。证据来源是**实际MuMu Android UI保存V2 → 实际Web UI登录/读取/编辑/确认/生成/保存V3 → fresh历史GET**；这不是物理GPS、真实供应商道路或真实硬件手机验收。根任务随后完成了下节设备读取/Room恢复验证，该设备证据单列，不并入本脚本6/6。

## 根任务随后完成的 Android V3 与 Room 结果

根任务报告：实际Android读取V3，现场页显示重排后的四锚点和16分钟停留；force-stop后提取生产Room DB/WAL并逐字段比较。移除本任务专用reverse后，重新启动应用进入网络失败兜底，再打开V3并再次进行实际Room比较。本独立浏览器代理只读核对了以下已落盘result.json的通过状态及数值，没有执行ADB或自行扩大设备操作。

| 根任务设备证据 | 实际结果 |
|---|---|
| [断网前生产Room比较](../emulator/g2-r3-room-v3-before-offline/result.json) | passed=true，exit0；4锚点、2途经、16min；账号/版本均等于Web V3期望；缺失字段0、最大坐标误差0、禁止字段0；2个磁盘快照 |
| [断网重启后生产Room比较](../emulator/g2-r3-room-v3-after-offline/result.json) | passed=true，exit0；4锚点、2途经、16min；账号/版本均等于Web V3期望；缺失字段0、最大坐标误差0、禁止字段0；2个磁盘快照 |
| [根任务V3离线页面截图](../emulator/g2-v3-offline-screen/screen.png) | 根任务提供的实际MuMu页面证据，独立于浏览器截图 |

两份Room结果的来源字段均明确为“actual production Android Room files, copied only after app force-stop, inspected via SQLite WAL recovery; no fake DAO”。这补齐了本次**MuMu Android → Web → MuMu Android**的实际UI/持久化闭环；仍然保留受控提供者与模拟器来源标签，不扩展为真实硬件手机或现场GPS结论。浏览器23/23、此Web跨端6/6与根任务设备结果分层报告，不相加成一个测试套件。

## 时间、命令与可重复边界

外层UTC：2026-11-06 02:24:47.755–02:24:52.165，4.374秒；内层4.084秒。原设备backend/Vite保持运行。此脚本是有状态跨端验收，开始时要求账号已有且只有V1/V2，完成后真实创建V3；不要通过重跑seed或改数据库将状态重置。

```powershell
$env:PSModuleAnalysisCachePath='D:\AAA大三上\软件工程\.agent_tmp\askway-g2\device-web\ps-module-analysis.cache'
$env:NODE_DISABLE_COMPILE_CACHE='1'
$env:ASKWAY_DEVICE_WEB_EVIDENCE='docs/free-points-location-2026-11-06/device/web-cross-end/run2'
& 'D:\AAA大三上\软件工程\.agent_tmp\askway-g2\run.ps1' `
  -Label 'device-web-cross-end-run2' `
  -Executable 'C:\Users\wzc\.workbuddy\binaries\node\versions\22.22.2-6\node.exe' `
  -CommandArgs @('docs/free-points-location-2026-11-06/device/web-cross-end/verify-device-web-cross-end.mjs') `
  -WorkingDirectory 'D:\AAA大三上\软件工程\问途立项\dev' `
  -Evidence 'D:\AAA大三上\软件工程\问途立项\dev\docs\free-points-location-2026-11-06\device\web-cross-end\run2'
```

run1退出1（2.822秒），仅在未登录/trips页两个同名登录按钮的严格定位冲突处停止，未登录、未修改条件、未保存版本；保留[失败记录](run1/result.json)。将选择器限定到顶部banner后，run2完整6组成功。没有重试业务保存来掩盖失败，也没有创建V4。

## 哈希与截图

| 文件 | SHA-256 |
|---|---|
| verify-device-web-cross-end.mjs | A8212819C460F26AE38F2FAA47167EB3AB4B73BBF6AA3AAD9E9A7AE1C1A53B84 |
| android-v2-read-in-web.json | 0D83E2C71E9C072F5A9AB4831008112AF80DB49FCC49EB0C1B4366654670FA57 |
| web-v3-for-android.json | 08A796A5D95D8561D51AD5D168B8A3874419335AF38C0C27340EA0E72FAF1E8C |

- [Web实际读取Android V2](run2/android-v2-read-in-web.png)
- [Web保存后fresh读取V3](run2/web-v3-fresh-history.png)

新profile、缓存、TEMP/TMP、APPDATA/LOCALAPPDATA/USERPROFILE均在 `D:\AAA大三上\软件工程\.agent_tmp\askway-g2\device-web`，浏览器已关闭；新临时目录明确保留，收尾只读统计25,365,699 bytes。没有删除或修改此前被拒绝清理的 browser-g2 目录，也没有重试/绕过那次拒绝。
