# Root firstframe 重入 P2：独立闭环复核

本次 GPT-6.1 Sol 独立只读审查当前重入修复四路径及相关Main/Window observer/Host状态接线；未构建、运行测试、操作设备/SDK或修改产品。只新增本报告，原 [P2报告](root-firstframe-gate-closure-independent-001.md) 保留且SHA未变。当前仍是候选源码，不是已安装09包的新runtime；native根因和候选具体新APK验收不由本报告关闭。

**结论：原“初始化内同步sdkFailed却被return true覆盖为INITIALIZED”的P2已在当前源码闭环；本轮范围未发现新的可操作P1/P2。** 可以将此源码闭环作为root决定下一步构建的输入，不能据此声称首帧问题或G3已经完成。

## 重入结果提交的保护

`RootFirstFrameGate.kt:53–59` 在initialize之前捕获attemptGeneration和owner，先置INITIALIZING；返回之后只在代次未变、state仍INITIALIZING、owner同一、requested仍true时接受结果，并再检查current。

- sdkFailed在45行递增代次并保留FAILED，因此initialize内部触发失败后即使外层返回true，57行直接退出，不再覆盖状态。
- destroy递增代次并置DESTROYED/requested=false；旧返回同样拒绝，destroyed gate不接受新request。
- cancel递增代次、清request/owner并置IDLE，旧返回无法提交。
- owner变化递增代次并重开本次状态；旧初始化返回不能覆盖新owner已经提交的FAILED/INITIALIZED。current在返回后失效则cancel。

普通request不清FAILED的attempted，只有明确retry才更新代次并允许一次新尝试；root帧证据仍锁存在同Window/decor代次，所以不会为了重试重新发路线/POI请求或等额外frame。

## Host双重检查与原P2可达路径

`RouteMapHost.attachOnline:77–111` 捕获ownerScope/current闭包，并定义仍具备scope/current/consent/resumed/attached/shown/focus的条件。wrapper.init之后96行、wrapper.onResume之后102行都核对online仍为该wrapper、isAvailable和captured eligibility；最终返回也再次核对。

因此，原AmapViewWrapper.onResume同步异常→fail→Host.sdkFailed→showSchematic清online的路径现在会在102行返回false；同时Gate的旧结果因sdkFailed已改变代次而不提交。不会出现online=null却gateINITIALIZED，显式retry仍可用。若初始化时scope/视图已替换，旧wrapper的状态回调和结果不清新的owner/online；已销毁/取消状态不会被旧返回值复活。

schematic只在init、resume和eligibility均通过之后移除，失败时普通root仍有示意child。现有wrapper本身SHA未改，仍保留局部错误回退与原SDK lifecycle；本报告没有用fake callback宣称真实SDK onResume已成功。

## 三个新行为断言与原门控

已静读新增测试76–89行：

1. initialize内部sdkFailed后返回true，保持FAILED、不自动request重建，明确retry只再创建一次且成功。
2. initialize内部destroy后返回true，保持DESTROYED，后续request不新建。
3. 旧owner初始化期间重入新owner并失败，旧true返回不覆盖新FAILED，明确retry作用于最新操作。

取消/current失效分支也实际递增/检查代次，源码与同一拒旧提交规则一致；三个新测试按其实际覆盖范围记录，不称新增了每种native取消场景。

MainActivity仍在inflate之前建立RootWindowFrameObserver；Window/decor早期latch不依赖当时focus/resumed/hidden，晚host订阅同步获得已有frame。observer API29回调post后重查同decor/attached/generation；API24 callback检查同Window与有效TOTAL_DURATION；detach/close注销native监听，hostdetach/destroy解除subscription。

RENDERER_COMMIT仍不是present/WM HAS_DRAWN，WINDOW_RENDERED不是compositor commit。无hardware或公开事件不可用仍UNSUPPORTED，保留普通UI且不声称SDK通过。API29方法受版本guard，min24/依赖/SDK mode未变。新根帧逻辑没有新增定位/progress collector、timer轮询或人工dispatch/强绘。

## G2/G3能力和残留调用

PlanningFragment390行已经统一configurePlanningMap，和初始/enable入口一样捕获同repository、session/epoch及map identity；前次默认“host/current=true”调用观察已处理。TripDetail的fenced configure和明确retry入口保持前次内容。

DeferredMapRefit继续OR保留一次true，后续false不擦掉请求；POI/category只更新独立setPois，不产生fit。latest route/legs/revision、POI选择、candidate/pick、layers、map-only saved state、highlight、fresh fix和follow/recenter内存状态仍在Host等待/激活时重放，pause/clear清旧意图。没有改geometry repair、生成/保存/proof、context/意图预算、Room字段或供应商持久化。

这些接线由源码与已有主机范围证明；API24实际SDK和候选新native首帧依旧未验证。永久UNSUPPORTED/示意不能替代G3 actual SDK、多成员、导航/加入与恢复门槛。

## 实际归档结果和来源

只读重算审计文件SHA为 `5d36d21d55bd744435a98fd3e8a375e938bca1513810287d08b4b36b8be82ae0`，与root提供一致。读取重入实施报告及原run元数据：可编译旧语义red335/3fail、exit1；真实JVM green335/0fail/0skip、exit0；标准317/37 fresh suites、fail/error/skip/stale0、exit0。原15帧测试保留，新加3，总18；两Android范围重合不相加。

这里的335测试包括实际纯Gate重入行为；标准编译真实Host/Observer/Activity。没有nativeRootCauseClosed/newDevicePayloadInstalled/newApkBuilt的通过声明，旧09实际Surface等待和候选实现分别保存scope。

原件审查：四个重入phase-before文件实际SHA均匹配；16protected当前SHA匹配。authoritative原件没有被候选覆盖；Main旧4818字节原件仍对应前次独立读取的真实未改内容，不以HEAD替代G1/G2。

## 开始/收尾SHA绑定

审查开始及收尾实际重算当前审计清单9/9路径SHA和bytes均匹配，4重入变更如下；Main27f6、Observer7521和其他5路径与清单一致，未观察到本轮修改：

| 变更路径（相对dev） | bytes | SHA-256 |
| --- | ---: | --- |
| askway-android/app/src/main/java/com/askway/app/map/RootFirstFrameGate.kt | 4286 | 957d94ef7adf26a371a3c86c8ea0fde971618400c9951cee6b9010c2aef1ddfe |
| askway-android/app/src/main/java/com/askway/app/map/RouteMapHost.kt | 15252 | ab8daccb46e567c0db82195bd7fd2bd9b81a69282ef6e073960ed35cebef708b |
| askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt | 62663 | d14281f16b399f3059cb19bbed2a926847c6191f75274c0e16d807574e510ec6 |
| askway-android/app/src/test/java/com/askway/app/map/RootFirstFrameGateTest.kt | 8525 | 5313b18e7f057200f72de36fdc4f16900b409b8749931fb3c715ab3a0ae6dee4 |

原P2报告仍为 `d64e871a8446b87aa01cb84fb4ddec4d1c08f0a377103d1bb4a58d6c24830d82`。审查中只读时钟返回2026-11-07 02:12:44 UTC，不称完整起止时间。候选新包的构建/具体载荷授权和sole operator native反例验证由root继续决定；Goal不能因本源码闭环而提前完成。
