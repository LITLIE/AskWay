# G5 Android 地图状态文字圆角修复 / 候选010

2026-11-12，本轮只处理 `fragment_trip_detail.xml` 的应用 `tv_map_location`，没有安装 APK 或操作设备。旧009实际图 `device/screen-main-baseline-010-field-scroll-small-light-fs10/screen.png` 中首字被地图卡左上圆角裁掉；该文字是应用 TextView，非高德底图文字。真实 RED 图与修改前 XML/themes SHA 留在 `verification/rounded-map-header-before-001/source-and-real-red.json`，旧帧和009包没有覆盖。

根因：AskWay.Card 的圆角20dp、描边1dp，而卡内 LinearLayout 与最上方 TextView 都无padding，字形紧贴圆弧裁剪区。本轮仅在该TextView加入 start/end `space_16`、top `space_12`、bottom `space_8` 内边距，保留原文、BODY角色、字体、颜色、live region。Card、父容器、MapHost的match_parent/220dp、相机、地图实例、位置和业务代码没有修改。相对本轮修改前完整XML的实际diff见同目录 `android-source-diff.patch`。

验证过程：

- 修改前资源几何检查两上角都失败；7个Node测试为6通过/1失败，见 `verification/rounded-map-header-red-001/`。
- 修复后两角内容起点为16/12dp，位于20dp圆弧与1dp描边的内侧；7/7通过。这个检查接受其他安全内边距，不以固定padding值当期望来镜像实现。
- 新7项已经登记 `verify-workspace.mjs` 的 `g5-card-corners` 实际Node入口；用相同safe reporter执行，结果7通过、0失败/跳过/取消，见 `registered-node.log`。
- 12/12语义字号与161/161 XML角色检查通过，见 `resources.json`。
- 现有工作区缓存/只读工具离线assembleDebug：BUILD SUCCESSFUL in10s，42任务中10执行；merge/parse/processDebugResources及packageDebug实际执行。191完整构建输入before/after相同，随后当前逐项SHA再次核对0差异。
- `g5-snapshot.mjs` 保留现有完整pre-G5原件，并登记两个新增Node文件不存在状态；128条登记、53份原件的当前SHA再次核对全部匹配。本轮当前XML另保存在 `rounded-map-header-before-001/fragment_trip_detail.xml`，不代替整轮pre-G5恢复。

新候选归档：`dev/交付/AskWay-0.4.2-typography-polish/AskWay-0.4.2-G5-candidate-010-debug.apk`。

| 检查 | 实物结果 |
| --- | --- |
| APK字节 / SHA-256 | 47,946,022 / `11c3bcfebdf03fe60034ae0473eafda2c25542faf98360f1edf84d6531de97b4` |
| 原身份 / 版本 | com.askway.app / 0.4.2 / code7，min24 / target34 |
| 签名 | 与原debug证书一致，SHA `57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1` |
| 权限 / 内容 | 与G4权限相同；20音频、2SO，原ABI/库名匹配；无新增service |
| 构建输入 | 191份源码/资源，before/after与inspection当前读取均匹配 |
| 归档副本 | SHA与实际构建输出/inspection一致，没有覆盖009或旧包 |

完整包检查：`delivery/rounded-header-candidate-010-inspection-001/result.json`。构建绑定及日志：`verification/verification-rounded-map-header-build-010/{build-binding.json,build.log}`。

圆角检查是保守的资源内容框几何验证，**不证明Android真实字形、行数、点击区或截图已经通过**，也不手算系统sp转换。`deviceVerified`仍false。主任务需要按新010包SHA安装并复核首字，以及受高度/宽度变化影响的当前/隐藏/动态/系统压力矩阵；009图只作RED和历史。不要把本次主机GREEN当成010设备UI验收。

本轮没有修改state-002、pressure/采集工具、Web产品或重复Web验证，没有commit。所有原件、Node日志、Gradle/JVM用户目录/缓存、APK及inspection临时文件均位于工作区；现有JDK21/Gradle8.5/SDK34只读使用，未安装下载或写全局配置。
