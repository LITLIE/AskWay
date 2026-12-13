# 101 候选014独立主机与媒体安装前置审计

2026-11-14T13:01:54.029Z。281项分组文件断言/0失败。hostOnly=true，installPrerequisiteHostCheckAccepted=true；本次没有device/ADB/JDI/HTTP/安装或新产品测试，仅读取既有XML、构建与真实APK/来源记录。123份最小完整原件与248条完整字节SHA引用封存；写入仅本101目录。

候选014实际归档APK为47,809,922字节，SHA98ea52b26b0a1a345f004ba8ce57e6c753004fa45cf2933fda77bab7dff55f94；013归档同大小，SHA883e24d539a4c94d286385d3ca6eb955544a76c3eab8345ae8aeb91df3c1c10b。014当前build输出与归档逐字节相同，offline build-binding及inspection的192来源前后匹配记录绑定完整SHA。

20个MP3和两个SO共22条目，实际解压总35,948,709字节逐条完全相同：uncompressedByteMismatches=0。ZIP central/local名称、压缩法、边界、长度与实际解压CRC均核验；每条完整解压data.equals、SHA/CRC记录在media.json，不以文件名相同代替内容相同。APK原件保持，不额外复制近100MB APK或重写媒体；只读verify会重新完整读取/解压/比较。

两包AndroidManifest.xml实际完整字节相同，既有同SHA包检查记录的com.askway.app/0.4.2/code7/min24/target34/权限列表一致。直接解析两个实际APK v2/v3签名块，public certificate均57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1，signed-data签名密码学验证成立。整包另外绑定已知SHA；本工具没有重算APK content-chunk digest，也没有宣称新Android安装验证。

旧192与新192路径集合完全一致，191个输入原SHA/大小保持，唯一变化为dev/askway-android/app/src/main/java/com/askway/app/map/AmapViewWrapper.kt。旧013完整原件poi-visual-fix-091/AmapViewWrapper-current013.kt的34dce5edbcbc77a4b0530898ed4dc2aa34e9d6cbfdc8dd862f71a7a39f35a889、22,656字节与oldinspection绑定。完整LCS diff只有五段：POI anchor(.5,0)、POI visibleMinimum24dp/visualPadding4dp、optional padding默认原值、frame使用传入padding、画背景/选中描边后仅文字前景SRC_IN filter。BODY字号表达式、bitmap最小48dp、symbol字符串/typeface、group/key/member/coord/selection/camera/query/budget代码没有差异；未观察业务修改。

标准采用correct UTC fresh002：原启动2026-11-14T12:06:43.6107459Z。实际53份XML逐条重读测试/失败/错误/跳过、时间戳与原mtime，并与当前Gradle live XML完整字节一致；455项、fail/error/skip/stale全0。独立比较旧013的53 XML，原455个classname/name身份全部保持。focused41既有run/log退出0，与标准单列，不重复运行或相加为完整设备证据。

091真实原13 PNG RED保持5项/3pass/2fail/exit1，margin0与PARK实际1.5330077653:1仍是原失败证据；本次没有014实际PNG GREEN。actual014PngGreen/deviceVerified/transparentHit/fullA7/fullG5均false。主机安装前置通过只允许Root继续既有获准同签名视觉包流程，不等于安装、Room/prefs还原或整轮完成。

默认verify.mjs只读，比对完整原件/副本SHA及所有引用，重算22媒体真实解压、签名、192来源、完整diff与fresh XML断言。只输出stdout；不执行采集器或新测试。
