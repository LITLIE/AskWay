# Android firstframe 候选包主机构建与审计

独立 source closure 无新 P1/P2 后，本次仅离线构建与包审计，没有修改产品源码、Node workers 或设备。nativeRootCauseClosed=false，deviceInstalled=false。候选假设与公有帧事件证据等级仍按原报告保留，不将主机构建等同于 SDK 或设备验收。

交付：AskWay-0.4.2-G3-first-frame-debug.apk；SHA-256 fd955dbe08acc5e214f26837641508591025b9add3bcf4accd94daabbbc25a69；47365338 bytes。独立说明为同目录 首次帧候选包说明.md。两条交付路径和本目录审计路径均在首次创建前 canonical existed=false 登记；旧 09/f05/全部 9 个交付文件哈希与大小不变。

构建命令：existing pwsh -NoProfile -File dev/scripts/build-android-workspace.ps1 -Task :app:assembleDebug -RerunTasks。既有 wrapper 明确 --offline --no-daemon --rerun-tasks --no-build-cache，禁止 SDK/Java 自动下载。所有 Gradle、Android user、Java user、临时及日志位置在 D:\AAA大三上\软件工程；外部既有 JDK21/SDK34/Gradle8.5 仅读。ProcessStartInfo CreateNoWindow=true，未改系统环境、配置或服务。

UTC 开始：11/07/2026 02:16:58；结束：11/07/2026 02:17:56；耗时 58.1229396 秒；实际 exit 0。assemble 不产生新增测试计数；本次源关联测试另见 335 JVM / 317 标准 37 fresh suites，保留旧编译失败、行为红和绿证据，不相加重叠范围。

实际 aapt 使用 ASCII 相对 basename，在 APK 所在工作区目录执行；apksigner 以既有 Java 直接读取既有 jar，并关闭 PerfData、指定工作区 java.io.tmpdir/user.home。未保存资源值或 DEX 内容，只保存白名单资源 ID 和候选 class 存在性；没有凭据、供应商响应或轨迹输出。

| 核验 | UTC 开始 | UTC 结束 | exit | 秒 |
| --- | --- | --- | ---: | ---: |
| new-badging | 11/07/2026 02:18:39 | 11/07/2026 02:18:39 | 0 | 0.023796 |
| 09-badging | 11/07/2026 02:18:39 | 11/07/2026 02:18:39 | 0 | 0.0199873 |
| signature | 11/07/2026 02:18:39 | 11/07/2026 02:18:40 | 0 | 0.2395452 |
| resources-new | 11/07/2026 02:18:40 | 11/07/2026 02:18:40 | 0 | 0.0738733 |
| resources-09 | 11/07/2026 02:18:40 | 11/07/2026 02:18:40 | 0 | 0.0634588 |

18/18 实际检查通过：com.askway.app、0.4.2、code7、min24、target34、原证书57cbc3ce1650a8a3f99f7e3c3f70c7d97e05bdb744d62bf6fbf19874305cbcd1、v2签名、4 G3资源 ID、arm64-v8a/armeabi-v7a、20 MP3、2 SO、所有音频/原生内容与09一致、权限与09一致、当前09 APK及metadata备份完整、旧9交付文件不变、9源构建前后不变、16protected不变、Gate/Latch/Observer/MainActivity候选class存在。具体结果与实际命令见 result.json/commands.json；18项检查不等同于18个设备行为用例。

构建前实际 app-debug.apk 为 09a83e9f96672ad6bf35e48b07148c22731e1e6fdf29d44a15aaaf565830e001、47,348,954 bytes，连同 output-metadata 原件保存在 workspace .agent_tmp/askway-g3/android-firstframe-before-build-001。authoritative pre-G3 原件不覆盖，本次新 MainActivity 原件已由先前清单合法追加，不硬编码全工程原件数量。

source-before.json / source-after.json 绑定9相关源码及16protected；原始 source audit SHA为5d36d21d55bd744435a98fd3e8a375e938bca1513810287d08b4b36b8be82ae0，独立closure SHA为6ab64fd2f418a2ead2f567ba94546744e616acd1bb08d3e7ed00cb340f4a6b0f。上一已装09的实际 DRAW_PENDING scope单独保留，本包没有设备写入授权且未安装。

本轮审计和构建命令全部 exit0，无新增失败尝试；历史失败证据仍原样保留。下一步由根代理完成独立 payload review、sourceDelta/只读preflight 与具体哈希的唯一许可申请，再由唯一设备代理验证实际根帧→SDK接入结果。主 Goal 不因包审计通过而完成。