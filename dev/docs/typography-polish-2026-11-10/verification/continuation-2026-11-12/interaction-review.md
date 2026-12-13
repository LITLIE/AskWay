# G5 候选010交互边界窄审查（2026-11-12）

审查范围仅为当前冻结的010展示源码中的三个指定边界。未操作MuMu、ADB/JDWP或其他设备，未构建、未修改产品源码或pre-G5原件，未重跑AppTypography 12项、资源/角色161项或440/461回归。根任务所述191输入绑定与既有通过结果作为本次输入条件，本文不将其改写为本审查产生的新证据。

**总体 spec verdict：本次源码因果边界未发现可确认的生产阻塞缺陷；有限高度/真实IME可达验收仍OPEN，不能据本报告签核完整G5。总体 quality verdict：有条件通过窄静态审查；保留factory null回调、输入子窗口整体滚动与未attach Snackbar取消三个边界，未将它们宣称为设备已复现缺陷。**

## 1. 路线步骤行的点击与可访问语义

规范为[阶段5 Goal](D:/AAA大三上/软件工程/问途立项/dev/docs/superpowers/plans/2026-11-10-askway-goal-stage5.md:26)的“非点击装饰不伪造按钮”以及[G5计划](D:/AAA大三上/软件工程/问途立项/dev/docs/superpowers/plans/2026-11-10-askway-g5-plan.md:153)的“非点击序号图形不需伪造48dp按钮”。

[RouteLegDetailsDialog.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/trip/RouteLegDetailsDialog.kt:19)允许`onStep=null`；第38–39行无条件给每个步骤`LinearLayout`设置contentDescription和非null OnClickListener，回调内仅做`onStep?.invoke(index)`。按Android View的点击属性语义，null callback分支仍是clickable行，但点按没有动作。本文未运行TalkBack，不声称平台已播报其为“按钮”，也未测该分支实际无障碍焦点或hitRect。第33行的转向图形本身没有单独listener；不能将它等同于整个步骤行。

两个生产调用点均传非null步骤动作：

- [PlanningFragment.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/planning/PlanningFragment.kt:875)第875–876行传`planningMap.highlightStep(leg.seq,index)`；候选方案选择禁用时也保持该步骤回调。
- [TripDetailFragment.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/trip/TripDetailFragment.kt:1080)第1080–1081行传`mapContainer.highlightStep(leg.seq,index)`。第1077–1078行先守卫snapshot和当前session；规划页第866–867行也先守卫repository/session。
- [RouteMapHost.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/map/RouteMapHost.kt:184)的`highlightStep`保存pendingHighlight并转发已有online对象；第125行在既有地图恢复时回放高亮。[AmapViewWrapper.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/map/AmapViewWrapper.kt:371)第371–375行实际改变命中路线步骤的线宽。没有在线地图/可画道路路径时，不保证马上看到高亮，但该生产入口具有明确的现有语义，不能仅因helper传null认定其为无动作装饰。

[G5SurfaceProbe.java](D:/AAA大三上/软件工程/.agent_tmp/askway-g5/device/pressure-001/G5SurfaceProbe.java:27)对`create`使用`Arrays.asList(a,leg,false,empty,null,null)`，因此其合成压力窗口确实进入上述noop clickable分支。它适合测合成文字布局与关闭，不能证明生产步骤点击高亮或把合成noop算成真实用户故障。相同无条件listener已见于[完整pre-G5原件](D:/AAA大三上/软件工程/.agent_tmp/askway-g5/before/files/dev/askway-android/app/src/main/java/com/askway/app/trip/RouteLegDetailsDialog.kt:37)，不是010新增语义。

**Spec verdict：生产调用点的动作存在性PASS；factory默认/null分支WARN。Quality verdict：未确认当前真实生产noop入口，不能据此阻塞010为已复现缺陷。** 最小可选源码建议是仅当`onStep != null`时安装row listener；null分支保留文字和说明但不制造clickable动作，不给图形增加48dp假按钮。本审查未执行该变更。生产步骤的实际点击区、祖先裁剪和地图高亮仍按根任务真实操作证据判定。

## 2. 手动坐标/停留备注子Dialog的有限高度与IME

规范为[阶段5 Goal](D:/AAA大三上/软件工程/问途立项/dev/docs/superpowers/plans/2026-11-10-askway-goal-stage5.md:25)的键盘adjustResize和关闭/采用入口，以及[G5计划](D:/AAA大三上/软件工程/问途立项/dev/docs/superpowers/plans/2026-11-10-askway-g5-plan.md:150)的“弹窗最大高度受可用窗口约束，内容滚动但关闭/采用/取消可达”。

[RouteStopEditorDialog.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/planning/RouteStopEditorDialog.kt:187)的`manual`第190–194行将名称、纬度、经度三个EditText加入竖排LinearLayout，并直接`.setView(box)`。第194–200行保留“预览候选”与“取消”；非法坐标在纬度上显示error，不自动关闭，成功offer后才dismiss。第202–213行的`editStay`同样直接`.setView(box)`，停留数字与备注两个输入，保留“更新草稿”与“取消”，非法事实保留错误，成功后才dismiss。第236行的共用input应用BODY和最小48dp；名称64字、备注256字的上限允许较长输入，没有外层ScrollView将多个字段作为整体滚动。

父编辑窗口第74–75行用ScrollView承载content，第135行设全屏；这只保护父窗口，不自动包住后来打开的两个独立子Dialog。两个子Dialog通过`AppTypography.show`，因此当前与后续字号都有窗口独立绑定：[AppTypography.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/ui/typography/AppTypography.kt:187)第187–206行在show后绑定，第193行订阅档位，detach第197–201行关闭绑定。

公共`dialogChrome`第245–248行让标题多行且关闭水平滚动；第260–282行纵排按钮并基于当前平台字形/可用宽度求按钮区minimumHeight。它没有把custom输入区改为ScrollView，也没有调用`Window.setSoftInputMode`或限制custom区高度。单个EditText内部可能滚动、框架可能pan/resize，均不能单凭源码证明全部字段与外部按钮完整可达。项目[AndroidManifest.xml](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/AndroidManifest.xml:47)只在MainActivity声明`adjustResize`；项目主题和适配层没有显式子Dialog softInputMode，不能将Activity声明当作子窗口已验证的resize证据。

只读核对现有工作区依赖资源也支持这个区分：[AppCompat 1.7.0布局](D:/AAA大三上/软件工程/.agent_cache/askway-gradle/caches/transforms-3/2153dd3a6ad8f657063d9d2aa76db694/transformed/appcompat-1.7.0/res/layout/abc_alert_dialog_material.xml:29)与[Material 1.12.0布局](D:/AAA大三上/软件工程/.agent_cache/askway-gradle/caches/transforms-3/fd98a75c13a9773e5a8ac0d6f42ac791/transformed/material-1.12.0/res/layout/m3_alert_dialog.xml:29)中的NestedScrollView属于message contentPanel；customPanel/custom是独立FrameLayout，未自动套入该message滚动区。这是依赖源码结构证据，未据此声称实际010窗口资源测量通过。

**Spec verdict：真实IME及有限可用高度下的整体可达OPEN。Quality verdict：存在明确的源码结构风险，实际裁剪/遮挡/操作不可达尚未复现。** 根任务已观察唯一Sogou IME实际frame高度为0，尚未完成受控有限高度复测，已向用户提出范围澄清；本文只引用该已知缺口，不制造新设备证据。最小后续是先按已授权范围取得有限高度/键盘实测；若出现不可达，再仅将两个子Dialog输入内容包进ScrollView并明确需要的子窗口resize，保留现有预览/取消/更新逻辑、输入草稿和校验，不增加产品功能。不把“找不到setSoftInputMode”单独等同于设备调整失败。

## 3. Snackbar与Canvas/Marker字号变化的业务隔离

本项由只读子审查交叉追踪并复核，结论限制为源码因果边界。

档位写入路径：[AccountFragment.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/account/AccountFragment.kt:50)第50–52行只赋值`prefs.textScale`；[AppPrefs.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/data/AppPrefs.kt:16)第16–24行只持久化text_scale并调用独立preference；[TextScalePreference.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/ui/typography/TextScalePreference.kt:11)第11–14行同档守卫后persist+StateFlow发射。会话epoch发布在AppPrefs的认证/session/server方法第54–89行，与上述setter分开。`textScaleChanges`消费者仅设置页check与AppTypography四类bind；未发现main源码的`recreate(`。

[AppTypography.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/ui/typography/AppTypography.kt:224)第225–240行对完整Snackbar root独立绑定，第230行换档更新整个root，覆盖关闭Button；第288–299行先bind再show。新绑定经[TypographyBinding.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/ui/typography/TypographyBinding.kt:8)第8–10行UNDISPATCHED StateFlow collector立即应用当前档，attach第233行再应用。detach第234–238行close job/cancel scope/remove layout observer/clear tag/remove attach listener；第295行唯一action为dismiss，没有业务callback。

上述清理明确覆盖“已attach后detach”。show前就已开始绑定，尚未attach即被取消的排队Snackbar没有显式owner/onDismiss清理；这是独立的生命周期边界，不代表已发生设备泄漏，也不影响本文对已显示提示和正常detach源码路径的结论。若根任务验收包含排队取消，应另核对清理，不扩写成已复现问题。

Canvas链路为AppTypography第114–117行命中RouteMapHost后只`updateTypography`并跳过SDK树；[RouteMapHost.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/map/RouteMapHost.kt:39)第39–42行只转发给现有online/schematic对象；[SimpleMapView.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/map/SimpleMapView.kt:83)第83–100行只更新stamp、四种Paint字号/颜色和invalidate，不赋值路线、站点或位置。

Marker链路为[AmapViewWrapper.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/map/AmapViewWrapper.kt:242)第243–257行更新stamp/scale、清图标缓存，并在render gate可用时对已保存站点、POI及路线符号marker做setIcon。异常只Log，不调用fail/scene sync或业务callback；暂停时TypographyRefreshGate保留刷新，原resume的第287行flush补做。未attach新地图、未setRoute、未增加fitRequested、未更新route/session/reminder/media或调用query。

字号导致布局尺寸变化时，第325–327行onSizeChanged仍可进入原有flush。因此准确结论是“字号刷新未增加fit请求”，不是“绝不执行scene sync”。[MapScene.kt](D:/AAA大三上/软件工程/问途立项/dev/askway-android/app/src/main/java/com/askway/app/map/MapScene.kt:24)第24–41行保留相同站点/路线的marker/path，第39行仅在尚未完成首次fit或已有refit请求时fit；AmapViewWrapper的fitRequested只由第182–187行setRoute(refit)/fitRoute写入。字体变更未制造新的refit，原地图未完成工作可能在可用布局恢复时完成。

**Spec verdict：PASS（通知到展示路径的源码隔离）。Quality verdict：PASS（本窄范围无可确认业务副作用），附未attach取消生命周期边界。** 实际同对象/相机/查询计数/提醒与播放器保持，以及提示已开/后开/销毁的设备证据仍由根任务产生，本审查没有替代它们。

## 当前源冻结标识

本报告读到的SHA256如下，供根任务绑定窄审查时点；它们不是构建、测试或设备身份结果。

| 文件 | SHA256 |
| --- | --- |
| RouteLegDetailsDialog.kt | f42e134ca5b26ba57abd09269f407ccb14b7dc689885e7de934aa938852b1b6d |
| RouteStopEditorDialog.kt | db2c7388639537a8d5f63d70c2173e8215cbf3071076bbf132492b8c136611cb |
| AppTypography.kt | 01578a22b8d1f7858c6d88c6bcb9fe1fdeb2c07b823922c3643ea4bce2f4a6c3 |
| RouteMapHost.kt | fa4cb282d139abfce74ff5dc78f5be53bdc91f58dd8c84ea489de0ff9bd942ec |

唯一写入为本文指定报告。没有额外缓存/临时文件、产品改动、设备操作或工作区外写入。
