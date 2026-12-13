> **G5已完成（2026-11-20）**：用户三批人工补验均回复“没问题”，并明确要求“直接标记G5完成即可”。按此验收范围关闭，当前验收包为019。未执行定量与设备项目保留真实状态；详见[完成记录](G5完成记录-2026-11-20.md)。

## 以下为关闭前的历史记录

> 当前检查点与包、设备、失败及未完成范围见 [current-status.md](current-status.md)。下方旧段落仅按各自时点保留，不覆盖当前状态。

# G5 字号、视觉与整轮验收契约

执行已授权的 [G5 T0–T7 指南](../superpowers/plans/2026-11-10-askway-g5-plan.md)，不增加业务或发布阶段。工作区为 `D:\AAA大三上\软件工程`，在当前 `feat/mobile-ui-0.4.1/fa29d3f` 未提交成果上修改。2026-11-12 用户明确要求多调用子智能体，独立 Android 离线审计、Web 补证和主机回归并行；同一设备及依赖其状态的操作仍由主代理串行执行。不切 main、不 reset/clean、不创建外部 worktree、不 commit/push/merge/release。

三档仅为本机 `text_scale=SMALL|STANDARD|LARGE` 枚举，缺失/损坏回到 STANDARD。正文13/14/15sp，辅助11/12/13sp，标题17/18/20sp，数字22/24/26sp；12个 XML 值是唯一数值来源。正文、按钮、输入、重要警告、路线步骤、建议理由、轻提醒均为 BODY，不降为11sp辅助。使用资源 `getDimension` 的平台 px，TextView 用 COMPLEX_UNIT_PX，Canvas 同一值；不二次乘系统缩放，不反算 scaledDensity，不 clamp 系统字体。

字号独立 StateFlow 不改变账号 sessionEpoch、业务条件、草稿、光标、比较/POI选择、版本、Room、提醒额度/已提示集合、相机、跟随、播放器或查询预算。当前、隐藏、新建、复用 View 与已开/后开 Dialog 创建或绑定时应用当前档，销毁解除绑定。应用档位变化不 recreate/replace，不更新全局 Configuration/fontScale，不刷新业务。

9布局、主题/继承样式、动态文字、Material hint/error/helper/标题/按钮、Spinner、Toolbar/底部导航、SimpleMapView 与高德应用自绘数字全部审计。DayNight surface/onSurface/onBrand 分离，合并 G4 夜间配色；普通文字≥4.5:1、大字及有意义图标≥3:1。重要长文换行/增长高度/滚动，不缩字或隐藏事实。实际启用点击区域宽高≥48dp且祖先无裁剪，不能用图标尺寸替代测量。

应用地图文字变更按字形扩容，缓存随档位/系统配置/主题失效并刷新现有 marker；不重建地图、不清路线/自动fit/重查POI。分类符号与箭头为有理由的图形，编号/聚合数/站名属于文字。高德底图文字不属于应用可控范围，站名仍在列表完整呈现。

首次加载静态骨架和可访问提示，已载数据刷新保留；空/失败/超时分明，生成/保存/采用继续禁重复。应用控制过渡≤200ms并遵循减少动效。Web沿用MUI浅色主题，仅精修G1–G4新流程，验证320/390px、桌面、真实200%浏览器缩放及键盘焦点；不添加Web三档或主题系统。

新基线/最终回归地板为431服务端、72规则、335Web、414Android标准/45fresh suites、432独立JVM；两Android组重叠分别计数。原browser13/19/23/8/17/17共97，G4独立37及新G5组分别记录。新增行为先红后绿，注册实际Node/Web/Gradle/JVM入口。XML/stub不证明实际Android布局，未执行instrumentation保持not-run。

A7按指南完整矩阵记录新包SHA、API/主题/真实fontScale/档位/窗口和合成内容来源，实际textSize、行数/ellipsis、hitRect、溢出/重叠与对比，逐图目视。主页面三档×浅深1.0、动态弹窗各三档且极值浅深、大档叠加真实2.0，复杂规划/现场1.3；2.0是输入而非上限。综合A1–A8在新包串行复验用户事实、保存/跨端/冷启动离线/定位POI/提醒/字号连续性。G3历史真实七站16点保留，新包同七站受控≥8、6请求/实际3在途，样式不刷新供应商配额。G4同点一次/六条/十分钟后不重复/关闭零触发/返回不补额度保留。

设备许可已于2026-11-10取得，原话和具体目标见device/permission-plan.md及acceptance.md：批准当前候选及后续同签名同身份、仅G5视觉修复包（每包先归档SHA和重测）；明确批准MuMu替代所列G5及整轮原真机项目，并保留列明限制。仅操作本台MuMuPlayerGlobal-12.0-1，包含本次font_scale/ui_mode及独立ADB/API/JDWP端口范围；不沿用G4 e34b授权扩大范围。物理GPS/物理触屏/API34+非线性/instrumentation未执行如实记录。其他设备、宿主默认profile或未列外部路径仍需具体许可。

所有主机写入、缓存、日志、临时DB/profile、证据、构建与完整原件只在工作区；既有Node22/JDK/SDK/依赖只读，不安装下载。DB_PATH先于import/getDb，独立测试库，不在原业务库造数、不输出凭据/完整URL/真实轨迹。所有pre-G5原件在工作区 `.agent_tmp/askway-g5/before/`，只读恢复演练，不使用pre-G4原件撤G5，不删除旧拒删目录。

最终交付G5 debug APK保持com.askway.app/0.4.2/code7/原签名权限/20音频/2SO，新包在 `dev/交付/AskWay-0.4.2-typography-polish/`。T0–T7、G5-01–14、原要求或用户明确修改范围的A1–A8全部满足才标Goal及fullUpgrade完成；只有实现或主机通过不完成。
