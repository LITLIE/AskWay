# Android 12 品牌启动图与首帧：只读诊断

本次为 GPT-6.1 Sol 独立只读复核。root已确认用户恢复Goal为active，09a83实际安装哈希已核验；这些是本次可信任务条件。设备/runtime观察仍由唯一操作者执行，本审查没有ADB、窗口操作、宿主标签自动化、全局debug、构建或产品修改。仅查看工作区现有图像、资源/主题/入口源码及root转交的新09脱敏元数据；新增本报告，保留 [旧entry诊断](android-entry-diagnostic-resume-001.md)。

**结论：现有证据支持“AskWay品牌启动图仍可见”，未发现应用自己的splash/first-draw/pre-draw门控取消根Activity绘制的可操作P1/P2。** 尚不能把SDK GL Surface、APK渲染模式、窗口焦点或Room恢复任一项定为根因，更不能据此先改产品模式。

## 图像与资源的确定对应

本审查实际查看 `.agent_tmp/askway-g3/device/r09-host-observation-001/host-window.png`。大蓝色圆角图标内为白色上圆、横条和下小圆，和 `res/drawable/ic_launcher_foreground.xml` 的三条vector path及 `mipmap-anydpi-v26/ic_launcher.xml` 的brand背景/前景组合一致。它是AskWay品牌launcher图案；先前“generic device icon”的解释不成立。

该图像本身不能独立识别合成它的是system starting window还是另一个app-owned窗口；但和root的新09 WM starting/system窗口HAS_DRAWN、app窗口DRAW_PENDING的元数据相符。没有看到真实业务页面的首帧，不能称UI已可用。

图像SHA-256为 `5c2d421532dc4850c7b18fb3308fda8b9b86d53492509420768e9fff38e4a108`，25,747字节。没有对宿主窗口作任何输入或新截图。

## 主题、启动图与应用侧绘制门控

应用目标API34、min24；Manifest的MainActivity使用Theme.AskWay，主题继承 `Theme.Material3.Light.NoActionBar`，只设置普通windowBackground/颜色/控件样式。资源没有values-v31专项主题，没有windowSplashScreen属性、windowDisablePreview、自定义透明/浮动窗口覆盖。依赖为已有core/appcompat/material，未见core-splashscreen依赖。

main源码范围搜索未发现 `installSplashScreen`、`setKeepOnScreenCondition`、SplashScreen exit listener、OnPreDraw/doOnPreDraw/ViewTreeObserver、FirstDrawGate、Choreographer/reportFullyDrawn、自定义根onMeasure/onLayout或显式SurfaceView/GLSurfaceView构造。唯一应用自定义onDraw在SimpleMapView，先super/onDraw背景；没有点时仍画空状态文字再return。它不会返回一个拒绝根帧的pre-draw boolean。

Android12系统默认启动阶段可使用应用launcher/adaptive icon；即使应用没有自定义splash代码，也不能仅据应用搜索无命中排除framework、继承主题或SDK内部的pre-draw参与者。本报告没有读取或修改framework/SDK内部实现。

MainActivity先inflate/setContentView正常主布局，fresh state同步显示Planning root；Planning onResume/render会创建地图host。应用未设置NOT_FOCUSABLE、MULTIPLE_TASK或launchDisplay。root转交的当前MainRESUMED、binding存在、root可见且attached、toolbar两个child/fragment容器一个child，支持入口已经到达并创建了业务布局；并不等于该业务布局的buffer已经由WM确认绘制并替换启动窗口。

## MapLoadGate不是Activity FirstDrawGate

`MapLoadGate.kt` 的canRender仅要求地图state READY、有尺寸、前台start；pause/fail/destroy/timeout只调整这些地图状态。`AmapViewWrapper.kt:217–231` 在canRender=false时跳过地图scene/POI/location flush；`:268–279` 的size/resume只measure、启动局部12秒时限并flush。没有将该门控注册为根ViewTreeObserver监听器，也没有让它返回false取消Activity frame。

SDK MapView是host里的child，原MapView构造/onCreate/getMap/onResume同步调用；READY/FAIL由局部callback控制，失败回退SimpleMapView。未进入READY可以解释地图内容未flush；不能直接解释整个toolbar/fragment容器业务窗口仍WM DRAW_PENDING。

**源码反例：** 即使MapLoadGate为LOADING或FAILED，MainActivity的toolbar/bottom navigation及SimpleMapView的背景/空状态仍有正常绘制代码；gate没有拦截这些控件。所以“地图gate false ⇒ 根firstdraw被取消”的推论不成立。

SDK二进制可能使用GL Surface子视图；应用源码没有显式GLSurfaceView或相关根pre-draw控制。仅凭SDK存在GL子Surface，不能断定它取消根firstdraw或拖住starting window移除。需要同窗口帧/Surface/监听器元数据定位，而非更改渲染模式作预设修复。

## 当前客户端与WM状态的边界

root提供的新09元数据为：Main RESUMED，布局可见/attached且NO_NOTFOCUSABLE；HWUI initialized/enabled；client `mFirst=false`、`mAdded=true`、`mTraversalScheduled=false`、`mReportNextDraw=false`，clientFocus=false；WM system窗口HAS_DRAWN、App窗口DRAW_PENDING。本审查未重复采集这些设备字段，按root转交范围使用。

这些客户端字段和WM drawState不是同一层的完成确认。`mFirst=false`、未排队traversal、HWUI初始化完成并不保证一次app buffer已成功commit、finishDrawing已被接收或WM转为HAS_DRAWN；clientFocus=false也不是源码设置NOT_FOCUSABLE的证据。两层差异说明需要帧完成链元数据，不能单独选定某一层故障。

**证据反例：** client第一次遍历的 bookkeeping 可以已经更新，而WM仍等待draw确认；因此从mFirst=false推断“app首帧已显示、屏上图案只是宿主泛型占位”不成立。反过来，WM DRAW_PENDING也不能只凭一次快照断言存在一个永远返回false的pre-draw listener。

此前f05 ANR/39ms idle/flags实验继续保留旧包范围；本次已安装09的事实不会把旧进程采样转换为09状态。当前还没有足以确认产品P1/P2的相同窗口、相同帧时间序列。

## 下一步只读元数据：供sole operator

只在已核验09包、当前授权目标及同一启动窗口上采集。不要Root自动操作hostTab，不启用全局debug，不人工调用dispatchOnPreDraw/requestLayout/invalidate来制造帧，也不改变渲染模式。

1. **窗口关联：** starting/system和Main app窗口的task/display/owner类别、drawState、visible/hasSurface及StartingData/starting-window是否仍关联到该app；两个有限时点配对。只保留类别/计数/booleans，不输出其它app窗口标题或完整dump。
2. **根pre-draw：** 根ViewTreeObserver是否alive、pre-draw监听器数量和framework/SDK/app类别；若既有只读观察器能记录自然dispatch的cancelDraw/返回结果或取消原因则保留一次结果，不能人为调用dispatch改变流程。不记录私人locals或原监听器对象内容。
3. **帧提交与WM确认：** 观察自然draw/renderer frame是否发生、frame commit或draw-complete/finishDrawing是否到达及时间，随后WM drawState是否转换；报告“未观察到”与“明确失败”分开，不把client flag当完成通知。
4. **Surface有效性：** 根surface是否valid/非零尺寸、buffer/frame相关完成状态类别；SDK MapView下Surface child数、可见/attached/尺寸/ready类别，与app根surface分开。SDK GL child未READY只有局部含义，需证明它与根取消/提交关联才可归因。
5. **框架生命周期与调度：** 相同时点Main/Planning的onResume是否已经return、root是否layoutRequested、window visibility、自然traversal/dispatch是否继续；有限主线程采样分类配对。一次idle不覆盖之前renderer同步或所有时段。
6. **资源模式只读事实：** 当前Activity实际theme/window-background/splash属性是否采用app或继承值；HWUI/renderer相关设置仅观察，不改。若新事实显示明确app-owned listener反复取消或具体产品同步帧阻塞，再给文件/行及最小fix。

新的metadata必须注明09身份、相同app窗口与采集时间；目前只是定位清单，不声明采集已执行或问题已解决。

## 内容绑定

以下关键源码/资源实际SHA在开始/收尾核对保持一致，本审查未改它们：

| 文件（相对dev） | SHA-256 |
| --- | --- |
| askway-android/app/src/main/res/drawable/ic_launcher_foreground.xml | 1840221c44d0614bbf572a7adacb2b15e645327b1f7333b2b571cb76780f7de3 |
| askway-android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml | e06eabb9fbf829a89e3923aabc62821fbd66d29cd0dbfe143f71bce998479cf0 |
| askway-android/app/src/main/res/values/themes.xml | 55ab76525ece4a9a802cab407490bba65d33ba61a0eb8c6f71ccc2b9dc7d1f60 |
| askway-android/app/src/main/java/com/askway/app/map/MapLoadGate.kt | 6c8cb9507928269fab49d490db42792030b1cf2b62ec83191d3398f89af83de1 |
| askway-android/app/src/main/java/com/askway/app/map/AmapViewWrapper.kt | 7abc6829d21b90e023e13ba3255fff9750a36d4d49adee68dca7c5818f42d73e |
| askway-android/app/src/main/java/com/askway/app/MainActivity.kt | ea5dc0634bd3ac1c048cb6a50ac5f80799ac9ade8d24c78d3a24811e27307cf0 |
| askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt | aaee0bb38bcc177aa15d9ee33a2c98f87da22bb5eda7808a2bd0bdac3617ff24 |

只读时钟在审查中返回2026-11-07 01:03:30 UTC，不称完整起止时间。Goal已由用户恢复active，但firstdraw及剩余设备验收未被本报告标完成。
