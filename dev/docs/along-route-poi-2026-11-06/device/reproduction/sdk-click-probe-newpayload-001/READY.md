# 09a83 observer, prepared without device execution

This is a separate helper for the exact new host APK `AskWay-0.4.2-G3-version-intent-debug.apk`, 47,348,954 bytes, SHA-256 `09a83e9f96672ad6bf35e48b07148c22731e1e6fdf29d44a15aaaf565830e001`. Installation permission is still pending at preparation time. Nothing in this folder has called ADB, attached JDI or installed that payload. Do not run this helper against f05: a shared source-line number could represent a different statement.

Old f05 probe source SHA906b401f2b45f10a2cd2091f7d0c5c175813bd64381b8090efe2677c48a70926 is preserved in prepared-f05.java; the original sdk-click-probe-001 source, classes-002, all compile/selfcheck/event records and failures remain untouched.

The initially mentioned declaration lines601/608 were not the correct executable boundaries. Exact compiled and actual host APK DEX metadata establish these source lines:

| boundary | exact class/method/signature | source line | static09a83 DEX address |
| --- | --- | --- | --- |
| group calculated callback | AmapViewWrapper.init$lambda$3, (AmapViewWrapper, Marker)Z | 79 | 76 |
| host forwarding | RouteMapHost$configure$3.invoke, (List)V | 57 | 5 |
| Planning entry | PlanningFragment.showAlongRoutePois, (List)V | 602 | 0 |
| before dialog show | same exact Planning method | 609 | 115 |
| map overlay snapshot | RouteMapHost.setAlongRoutePois, (List,String)V | 86 | 30 |
| independent selected draft capture | RouteStopEditorDialog$apply$1.invoke, ()V | 57 | 0 |

The first four boundaries belong to this Probe. The final two verify that the existing mapobserver and DraftCapture exact source lines remain available in the new host DEX. These are **static APK DEX positions, not actual device JDI resolutions or hits**. Runtime still selects valid `method.locationsOfLine(sourceLine)` from the real VM, prints its actual codeIndex, and never filters by the numeric addresses in this table or falls back to another method/line. Wait for all four actual resolved records after the exact approved package is installed and verified.

Exact new Planning source SHAaaee0bb38bcc177aa15d9ee33a2c98f87da22bb5eda7808a2bd0bdac3617ff24, compiled class SHA232c65607e94f84446761e61ff4fa37075dfb71ae4a8b17bf76de27842d4c805, and host APK SHA are recorded. Only selected DEX entries, 11,527,768 bytes total, were extracted into this workspace folder. Existing readonly build-tools34 dexdump output stayed in memory; the filter writes only five exact target methods and their source positions. The native tool's first absolute-Chinese-path failure is retained as metadata001; relative ASCII entry names with cwd still inside the workspace succeeded in002/003. The optional MapHost descriptor was corrected in003; no missing target was called a product failure. No raw dump, string constants, geometry, key or runtime value was logged.

`classes-001`, compile-001.json and selfcheck-001.json are prepared. 11 safety checks and8 synthetic JDI/Dex-location checks pass with no connection. Synthetic indices deliberately differ from the host DEX positions. Source SHA1310d073d6510f98d7d11f9d35a8129acfd1c35aed16b20d9be13cd79fdc50bf.

After the specific new payload permission, actual installation/hash verification, current PID verification and exclusive forward65072:

```powershell
& 'C:\Program Files\Eclipse Adoptium\jdk-21.0.10.7-hotspot\bin\java.exe' '-XX:-UsePerfData' '-Djava.io.tmpdir=D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\sdk-click-probe-newpayload-001' '--add-modules' 'jdk.jdi' '-cp' 'D:\AAA大三上\软件工程\.agent_tmp\askway-g3\device\sdk-click-probe-newpayload-001\classes-001' SdkClickProbe '--port' '65072' '--log' 'events-newpayload-001.jsonl'
```

stdin remains `phase <safe-label>` / `quit`. JSONL is CREATE_NEW, fields/nullness/counts/thread and exception class metadata only. No Marker SDK id, POI IDs/context/names/geometry/Camera/LocationFix or target method invocation. Unknown locals remain null. Read60ms/watchdog70ms; measure actual resume_ms after resuming. A single-member group remains a single-member proof; group size≥2 and actual first/second member UI are required for low-zoom acceptance. A Planning entry0 on a Tour screen does not prove a missing Tour callback.
