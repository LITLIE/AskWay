#!/usr/bin/env python3
"""问途 AskWay 0.5.0 项目报告正文、数据字典、追踪矩阵与截图映射。

本模块只保存报告内容与结构化数据，不依赖旧版报告或旧 Word 骨架。
Word 样式、PRS 解析、图版分节、截图裁切和两遍目录回填均由 build_report.py 完成。
"""

from __future__ import annotations


REPORT_META = {
    "title": "问途 AskWay 0.5.0 结项项目报告",
    "short_title": "问途 AskWay 0.5.0 项目报告",
    "project": "问途 AskWay——商讨式 AI 导游",
    "version": "0.5.0",
    "date": "2026-12-14",
    "date_cn": "2026 年 12 月 14 日",
    "team": "问途开发小组",
    "members": ["张育华", "王子畅", "张晓斌", "马乐泉", "滕鸿"],
    "subtitle": "从需求规格到四端实现、实测证据与未验收边界",
}


COVER_FACTS = [
    ("项目", "问途 AskWay——商讨式 AI 导游"),
    ("版本", "0.5.0（课程结项交付版）"),
    ("团队", "问途开发小组（张育华、王子畅、张晓斌、马乐泉、滕鸿）"),
    ("日期", "2026 年 12 月 14 日 · Asia/Shanghai"),
    ("证据基准", "PR #12 CI · 2026-12-12 发布加固 · 2026-11-29/30 产品体验基线"),
    ("事实口径", "CONFIRMED 表示用户选定安排，不表示现场事实全部核验"),
]


def _table(
    caption: str,
    headers: list[str],
    rows: list[list[str]],
    *,
    widths: list[float] | None = None,
    font_size: float | None = None,
    keep_together: bool = False,
):
    return (
        "table",
        {
            "caption": caption,
            "headers": headers,
            "rows": rows,
            "widths": widths,
            "font_size": font_size,
            "keep_together": keep_together,
        },
    )


def _callout(kind: str, label: str, paragraphs: list[str]):
    return ("callout", {"kind": kind, "label": label, "paragraphs": paragraphs})


def _bullets(items: list[str]):
    return ("bullets", list(items))


def _numbers(items: list[str]):
    return ("numbers", list(items))


# ---------------------------------------------------------------------------
# 前置页：摘要与事实口径声明
# ---------------------------------------------------------------------------

SUMMARY_BLOCKS = [
    _callout(
        "gold",
        "核心结论",
        [
            "问途 AskWay 0.5.0 已形成可运行的课程验收版本：Node 22 服务端、React Web、Windows Electron 客户端与 Android 应用共同覆盖商讨规划、硬约束校验、版本保存与跨端读取、现场导览、发现精选、社区互动和管理员内容治理。",
            "截至 2026-12-14，软件链路由三套独立证据支撑：PR #12 CI（Server 477/477、Web 380/380、Desktop 6/6、Android 45 XML + Gradle）、2026-12-12 发布加固（Server 469/469、Caddy 8/8、Web 128/128、Chromium 119/119、Electron 14×3、Windows 当前安装器 11 流程、Android 524 JVM + 7 迁移合同 + MuMu 0.4.2→0.5.0 升级保留）以及 2026-11-29/30 产品体验基线（Android 504 标准单测、旧 Windows 包 SHA-256 前缀 `4be2c5`）。三套口径分列，不跨口径相加。",
            "仍未验收的边界保持明示：MuMu/Sogou 软键盘 IME 高度 0、ARM release 未上真机、物理 GPS 与室外讲解未测、干净 Windows 首次安装未测、Windows OS 级 DPI 未测、Windows 安装器未签名、公网 Caddy TLS/DNS 未测。",
        ],
    ),
    (
        "p",
        "项目面向珠海片区单日自由行，目标是把“商量行程—确认约束—保存版本—手机执行—到点讲解”接到同一份可核对的数据上。模型负责理解表达、追问和解释；程序独立检查时间、预算、步行、交通、必去/不去、开放与携宠等约束；高德地图几何和供应商字段不落库，跨端保存的是自有资料与本地估算重建的快照。",
    ),
    (
        "p",
        "0.5.0 在 PRS V1.2 的 16 项功能需求与 10 条业务规则上继续扩展：新增 Windows 客户端、2–7 个路线点与 0–1440 分钟停留、多旅行与逐修订进度、比较/采用/撤销与保存复核、三篇珠海编辑精选、社区图文/问答、媒体净化、审核治理和账号限制。原有 `CONFIRMED` 语义保持不变：它表示用户选定安排，不表示开放、票价、入口或路况已经现场核验。",
    ),
    (
        "p",
        "验证方法强调边界隔离：服务端用签名凭证、幂等回执和乐观锁防止旧页面覆盖；Android Room 用服务和账号生成的 `scopeKey` 隔离本地数据；Windows 按服务 URL 建立独立 Electron partition，只做本地代理，不建业务数据库；测试证据按 CI、发布加固复验和产品体验基线分别记录。",
    ),
    (
        "p",
        "阅读建议：第 2 章完整合入 PRS V1.2 并补充 0.5.0 演进；第 3 章说明 11 个服务端模块、24 张 SQLite 表、3 张 Room 表和部署边界；第 4 章给出详细设计、14 张实测截图和测试证据；第 5 章给出 FR/AC/NFR 达成矩阵、团队分工与复现入口；附录 A–C 提供追踪表、证据索引、术语与命令。",
    ),
    _bullets(
        [
            "**规模口径**：服务端 11 个业务模块、24 张 SQLite 表；Android Room v3 共 3 张表；PRS 16 条 FR + 0.5.0 8 条扩展 UC，共 24 条追踪用例与 24 条 AC。",
            "**实证范围**：Windows CI、当前 Windows 用户配置安装、headless Chromium、真实 Electron 窗口、MuMu Android 12/API 32 x86_64 与本机 Caddy v2.11.9 HTTP 反代。",
            "**未验范围**：软键盘绘制、ARM release 实机、物理 GPS/室外讲解、干净 Windows、OS DPI、代码签名、公网 Caddy TLS/DNS，以及真实高德路况与景点现场事实。",
            "**复现原则**：只使用仓库现有依赖与清单；报告由 `Document()` 全程序化生成，不读取任何旧版报告骨架。",
        ]
    ),
]


FACT_STATEMENT_BLOCKS = [
    _callout(
        "deep",
        "口径声明",
        [
            "本报告以 2026-12-14 的工作区代码、文档和可复核记录为准。`CONFIRMED` 表示用户选定条件或行程安排，不表示开放、票价、入口、携宠或路况已经现场核验；未知事实保留 `UNVERIFIED` 或待核实，不能按免费、可用或已满足处理。",
            "三套测试口径分别对应不同执行范围：PR #12 CI 是 2026-12-13 的 Windows GitHub Actions；2026-12-12 发布加固包含本机 Windows、真实 Electron、Chromium、MuMu 与当前候选包；2026-11-29/30 是产品体验基线及其旧候选包。数字不合并、不相加，旧包结果不归给新包。",
        ],
    ),
    _table(
        "三套测试与验收口径对照",
        ["口径", "时点/标识", "精确结果", "适用范围", "不可外推"],
        [
            [
                "PR #12 CI",
                "2026-12-13\nrun `49116595700`\n合并提交 `68e5615`\n3 个 job",
                "Server 477/477；Web 14 个文件 380/380；Desktop 6/6；Android 45 XML + Gradle `BUILD SUCCESSFUL`（CI 不打印逐测试数）",
                "Windows GitHub Actions、Node 22.22.2、隔离 SQLite/HTTP",
                "不含真机、APK 打包或安装；不能替代设备与现场验收",
            ],
            [
                "2026-12-12 发布加固复验",
                "2026-12-11—12\n本机与当前候选包",
                "Server 469/469；Caddy 8/8；Web 128/128；Chromium 119/119、0 页面错误；Electron 14×3（100%/125%/150%）；当前 Windows 安装器 11 流程；Android 45 XML、524 JVM、7 迁移合同、MuMu 0.4.2→0.5.0 升级保留",
                "本机 Windows、真实 Electron、headless Chromium、MuMu Android 12/API 32 x86_64、当前安装器（SHA-256 前缀 `cb062c7d…`，121,755,950 bytes）",
                "524 JVM 与 504 标准单测有重叠，不能相加；MuMu 不等于物理 GPS；本机 Caddy 不等于公网 TLS",
            ],
            [
                "0.5.0 产品体验基线",
                "2026-11-29/30\n004/005 与旧 Windows 包",
                "后端 456/456；Web 380/380；Chromium 32 项；Android 504/60 suites、0 失败/错误/跳过；独立 JVM 524（重叠）；Electron 13 项；旧 Windows 包（SHA-256 前缀 `4be2c5`，121,754,127 bytes）安装/5 项检查/卸载",
                "当时候选与应用记录；对应旧包与旧源码快照",
                "旧 Windows 包（SHA-256 前缀 `4be2c5`）与当前包（SHA-256 前缀 `cb062c7d…`）字节不同；旧包结果不能归给新包；504 与 524 不能相加",
            ],
        ],
        widths=[2.2, 2.7, 5.2, 3.2, 2.9],
        font_size=8.2,
    ),
    _callout(
        "rust",
        "未验收边界（2026-12-14）",
        [
            "以下事项没有形成通过证据，本报告不将其写成已完成：",
            "1. **MuMu/Sogou 软键盘**：输入框获得焦点、Sogou 报告显示请求成功，但窗口 IME Insets 高度为 0，画面未见软键盘，软键盘遮挡验收未通过。",
            "2. **ARM release 实机**：release APK 已构建、签名与元数据核验通过，但未在物理 ARM 手机安装。",
            "3. **物理 GPS 与室外讲解**：MuMu 模拟器与纯 JVM 测试不代表物理手机定位、室外导航或真实到点触发。",
            "4. **干净 Windows 首次安装**：当前 Windows 安装器只在已有用户配置的工作区目录完成安装/同版覆盖/卸载，干净系统未测。",
            "5. **Windows OS 级 DPI**：Electron 14 项检查覆盖 100%/125%/150% 渲染设备比例模拟，未修改或实测 Windows 系统显示设置。",
            "6. **代码签名**：Windows 安装器与应用的 Authenticode 为 `NotSigned`；Android release 签名已验证，但不能替代 Windows 代码签名。",
            "7. **公网 Caddy TLS/DNS**：Caddy v2.11.9 仅完成本机真实 HTTP 多客户端反代 8/8；公网 DNS、TLS、独立云主机与外部客户端未测。",
            "8. **现场事实与性能**：开放、票价、入口、携宠和真实高德路况仍未核验；NFR04/05 的 P95 性能与正式首次使用任务走查未见独立实测记录。",
        ],
    ),
]


# ---------------------------------------------------------------------------
# 14 张设计图与 14 张实测截图映射
# ---------------------------------------------------------------------------

DIAGRAM_SPECS = [
    {"key": "fig2_1_use_case", "num": "图 2-1", "title": "问途 AskWay 0.5.0 总体用例图", "kind": "plate"},
    {"key": "fig2_2_activity", "num": "图 2-2", "title": "商讨规划、跨端保存与现场执行活动图", "kind": "wide"},
    {"key": "fig3_1_modules", "num": "图 3-1", "title": "服务端 11 个业务模块划分与依赖边界图", "kind": "plate"},
    {"key": "fig3_2_architecture", "num": "图 3-2", "title": "四端运行形态、技术架构与降级部署图", "kind": "plate"},
    {"key": "fig3_3_er_core", "num": "图 3-3", "title": "核心规划与行程域数据库 E-R 图（13 表）", "kind": "plate"},
    {"key": "fig3_4_er_experience", "num": "图 3-4", "title": "发现、社区与内容治理域数据库 E-R 图（11 表）", "kind": "plate"},
    {"key": "fig4_1_class_auth", "num": "图 4-1", "title": "账号认证、权限控制与多端连接模块类图", "kind": "plate"},
    {"key": "fig4_2_seq_auth", "num": "图 4-2", "title": "Android 登录与桌面端服务连接/切换序列图", "kind": "plate"},
    {"key": "fig4_3_class_planning", "num": "图 4-3", "title": "自然语言商讨、条件确认与硬约束规划类图", "kind": "plate"},
    {"key": "fig4_4_seq_planning", "num": "图 4-4", "title": "对话抽取、方案生成与比较采用/撤销序列图", "kind": "plate"},
    {"key": "fig4_5_class_execution", "num": "图 4-5", "title": "行程版本保存、离线缓存与现场讲解模块类图", "kind": "plate"},
    {"key": "fig4_6_seq_execution", "num": "图 4-6", "title": "版本保存复核、跨端同步与到点讲解序列图", "kind": "plate"},
    {"key": "fig4_7_class_experience", "num": "图 4-7", "title": "发现精选、社区互动与内容治理模块类图", "kind": "plate"},
    {"key": "fig4_8_seq_experience", "num": "图 4-8", "title": "精选结构化应用与社区审核治理序列图", "kind": "plate"},
]


SCREENSHOTS = [
    {
        "id": "s4_1",
        "number": "截图 4-1",
        "path": "dev/docs/product-experience-2026-11-29/desktop/connection-window.png",
        "caption": "截图 4-1　Windows 客户端“连接服务电脑”窗口（无报错；2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_2",
        "number": "截图 4-2",
        "path": "dev/docs/release-hardening-2026-12-10/windows-current/upgraded-preferences.png",
        "caption": "截图 4-2　当前 0.5.0 安装版“我的旅行空间”与深色/大字偏好（2026-12-12）",
        "date": "2026-12-12",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_3",
        "number": "截图 4-3",
        "path": "dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/desktop-plan.png",
        "caption": "截图 4-3　Web 1366px 规划工作台（局部首屏；条件、地图与时间轴；2026-12-12）",
        "date": "2026-12-12",
        "crop_height": 1400,
        "partial": True,
    },
    {
        "id": "s4_4",
        "number": "截图 4-4",
        "path": "dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/mobile-dark-large.png",
        "caption": "截图 4-4　Web 窄屏深色大字号规划页（局部首屏；2026-12-12）",
        "date": "2026-12-12",
        "crop_height": None,
        "partial": True,
    },
    {
        "id": "s4_5",
        "number": "截图 4-5",
        "path": "dev/docs/product-experience-2026-11-29/device/screenshots/002-preview-reordered.png",
        "caption": "截图 4-5　Android 路线点预览与排序编辑（停留 0–1440 分钟；2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_6",
        "number": "截图 4-6",
        "path": "dev/docs/product-experience-2026-11-29/cross-end/web-app-v3-count-fixed.png",
        "caption": "截图 4-6　Web 读取 App 保存的 V3 版本（局部；本地自绘/离线估算，非高德在线；2026-11-29）",
        "date": "2026-11-29",
        "crop_height": 1400,
        "partial": True,
    },
    {
        "id": "s4_7",
        "number": "截图 4-7",
        "path": "dev/docs/product-experience-2026-11-29/device/screenshots/003-v2-active.png",
        "caption": "截图 4-7　Android 我的行程：正在游览·修订 2，62 分钟与 2 份本机安排（2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_8",
        "number": "截图 4-8",
        "path": "dev/docs/product-experience-2026-11-29/device/stage-b/screenshots/004-per-version-counts.png",
        "caption": "截图 4-8　Android 历史修订：V1/V2 各 1 项活动、V3 为 3 个路线点，进度按修订保留（2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_9",
        "number": "截图 4-9",
        "path": "dev/docs/product-experience-2026-11-29/device/screenshots/002-asset-audio-playing.png",
        "caption": "截图 4-9　Android 预置音频 ZS-002 正在讲解与播放控制（2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_10",
        "number": "截图 4-10",
        "path": "dev/docs/product-experience-2026-11-29/device/stage-b/screenshots/004-route-points-detail.png",
        "caption": "截图 4-10　Android 现场游览：3 个路线点及 20/40/30 分钟停留（2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_11",
        "number": "截图 4-11",
        "path": "dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/desktop-discover.png",
        "caption": "截图 4-11　Web 发现首页：三篇珠海编辑精选与未核验提示（局部首屏；2026-12-12）",
        "date": "2026-12-12",
        "crop_height": 1200,
        "partial": True,
    },
    {
        "id": "s4_12",
        "number": "截图 4-12",
        "path": "dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/admin-editorial.png",
        "caption": "截图 4-12　Web 内容管理：待审计数、精选标签与版本（局部首屏；2026-12-12）",
        "date": "2026-12-12",
        "crop_height": 860,
        "partial": True,
    },
    {
        "id": "s4_13",
        "number": "截图 4-13",
        "path": "dev/docs/product-experience-2026-11-29/device/stage-b/screenshots/003-explicit-apply.png",
        "caption": "截图 4-13　Android 发现精选“应用到当前规划草稿”确认（保留条件，不自动生成/保存；2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
    {
        "id": "s4_14",
        "number": "截图 4-14",
        "path": "dev/docs/product-experience-2026-11-29/device/stage-b/screenshots/003-userb-public-image.png",
        "caption": "截图 4-14　Android 跨账号公开图片验收（合成测试内容；2026-11-29）",
        "date": "2026-11-29",
        "crop_height": None,
        "partial": False,
    },
]


SCREENSHOT_GROUPS = {
    "4.1": [
        {"layout": "pair_width", "ids": ["s4_1", "s4_2"], "width_cm": 7.85},
    ],
    "4.2": [
        {"layout": "single", "id": "s4_3", "width_cm": 15.4},
        {"layout": "pair_height", "ids": ["s4_4", "s4_5"], "height_cm": 13.4},
    ],
    "4.3": [
        {"layout": "single", "id": "s4_6", "width_cm": 15.2},
        {"layout": "grid", "ids": ["s4_7", "s4_8", "s4_9", "s4_10"], "cols": 2, "height_cm": 10.4},
    ],
    "4.4": [
        {"layout": "single", "id": "s4_11", "width_cm": 15.2},
        {"layout": "single", "id": "s4_12", "width_cm": 15.2},
        {"layout": "pair_height", "ids": ["s4_13", "s4_14"], "height_cm": 13.4},
    ],
}


# ---------------------------------------------------------------------------
# 第 1 章 项目概述
# ---------------------------------------------------------------------------

CHAPTER_1 = {
    "h1": "第 1 章 项目概述",
    "intro": "问途 AskWay 0.5.0 是面向珠海单日自由行的商讨式 AI 导游课程项目。它把自然语言商讨、硬约束校验、版本化行程、跨端读取和 Android 现场导览接到同一条链路上，并以 2026-12-14 可复核代码、测试与设备记录作为结项依据。",
    "blocks": [
        ("h2", "1.1 立项背景、问题起点与版本演进"),
        (
            "p",
            "项目于 2026 年 10 月由 5 人团队立项。立项建议书把首版收敛为五项 P0：商讨偏好、可行行程、地图与调整、保存与手机读取、到点讲解，计划周期约 16 周，初始现金预留假设为 600 元。PRS V1.2 随后把需求细化为 10 条业务规则、16 条功能需求和 12 条质量需求，并把建议现金上限收紧为 300 元；正式验收未调用收费地图接口。",
        ),
        (
            "p",
            "需要解决的核心问题有四个：用户条件分散在对话和表单中，修改后容易丢失未涉及约束；模型输出不能替代时间、预算、步行、开放与交通可行性检查；规划结果跨 Web 与手机传递时容易把未保存修改、在线路况和已保存基准混在一起；现场定位和音频需要明确的前台、权限与防误触边界。",
        ),
        _callout(
            "gold",
            "版本演进",
            [
                "V1.2 的基线是 Web 规划、Android 执行与电脑本地后端；0.5.0 保留 FR01–FR16，同时扩展到 Node 服务端、React Web、Windows Electron 和 Android 四端，并新增多旅行、路线点、比较采用撤销、发现精选、社区和内容治理。",
            ],
        ),
        (
            "p",
            "产品收益仍按课程原型验证处理。现有材料没有足以量化市场规模、付费意愿或用户留存的数据；本报告只陈述功能实现、测试结果和限制，不把公开产品宣传或设计预期写成团队实测结论。",
        ),
        ("h2", "1.2 产品定位、语义与边界"),
        (
            "p",
            "问途面向珠海片区单日游，不覆盖全国、多日联程、支付预订、后台持续定位或多人实时协作。路线由起点、活动与终点组成，交通方式在用户允许集合内选择；外部高德服务与模型 API 都是可替换能力，缺省时进入明确标记的本地估算与规则引擎。",
        ),
        _bullets(
            [
                "**事实语义**：`CONFIRMED` 只表示用户选定的条件或安排，不表示开放、票价、入口、携宠或路况已经现场核验。",
                "**未知处理**：未知开放、费用、携宠和入口信息保留待核实或 `UNVERIFIED`，不能按免费、可用或已满足处理。",
                "**地图数据**：高德路线几何与供应商字段不落库；后端保存的是自有资料与本地估算重建的快照，并记录用户选择。",
                "**模型边界**：模型负责理解表达、追问和解释；硬约束由 `validator` 独立重算，模型输出不能直接写入版本。",
                "**端侧能力**：Android 只在用户开启并授权的前台场景定位；系统 TTS 与自绘地图作为本地降级路径。",
            ]
        ),
        _callout(
            "rust",
            "课程验收边界",
            [
                "截至 2026-12-14，以下边界不能写成已通过：MuMu/Sogou 软键盘 IME 高度仍为 0；ARM release 未安装到物理设备；物理 GPS 与室外讲解未测；干净 Windows 首次安装未测；Windows OS 级 DPI 未测；Windows 安装器未签名；公网 Caddy DNS/TLS 未测。详细证据与影响见 4.5。",
            ],
        ),
        ("h2", "1.3 0.5.0 范围与四端运行环境"),
        _table(
            "0.5.0 四端运行环境与数据边界",
            ["端", "技术栈与入口", "默认位置与端口", "主要职责", "数据与隔离边界"],
            [
                [
                    "服务端",
                    "Node 22 + Express 4\nbetter-sqlite3 + TypeScript\n入口 `dev/askway-server/src/app.ts`",
                    "`PORT=3000`\n开发 `HOST=0.0.0.0`\n生产默认 `127.0.0.1`\n健康检查 `/api/health`",
                    "账号、条件、对话、规划校验、行程版本、地图适配、发现、社区、管理；统一响应与日志",
                    "SQLite `dev/askway-server/data/askway.db`（WAL、`foreign_keys=ON`、`user_version=4`）；媒体 `data/media`；密钥仅在服务端",
                ],
                [
                    "Web",
                    "React 18 + Vite 5 + MUI 5 + TypeScript\n入口 `dev/askway-web/src/main.tsx`",
                    "Vite `5173`\n`/api` 代理到 `http://localhost:3000`",
                    "五入口：发现、社区、问途、行程、我的；规划、比较采用、保存、社区与受保护管理页",
                    "Token `localStorage['askway.token']`；主题/字号 localStorage；草稿 sessionStorage；不存 SQLite",
                ],
                [
                    "Windows Desktop",
                    "Electron 45 + NSIS\n打包 Web 静态产物",
                    "本地回环代理随机端口（`127.0.0.1`，`listen(0)`）；上游默认可为 `http://<服务电脑>:3000`",
                    "连接服务电脑、健康检查、切服、产品窗口；不复制业务后端",
                    "`%APPDATA%/AskWayDesktop/connection.json`；按服务 URL 建 Electron partition；无独立业务数据库",
                ],
                [
                    "Android",
                    "Kotlin + Views/ViewBinding\nRetrofit/OkHttp + Room + 高德 SDK\nminSdk 24 / targetSdk 34",
                    "默认 `http://10.0.2.2:3000/`；应用内可改局域网地址",
                    "五入口；离线缓存、行程执行、路线地图、前台定位、到点与手动讲解",
                    "Room `askway_progress.db` v3（3 表）与 SharedPreferences `askway_prefs`；按 `scopeKey`（服务+账号）隔离",
                ],
            ],
            widths=[2.2, 3.7, 3.6, 3.5, 3.2],
            font_size=8.3,
        ),
        (
            "p",
            "四端共享同一 Node 服务与同一账号体系。Web、Desktop 与 Android 不是三套业务后端；CORS 默认允许 `http://localhost:5173`，Web 请求超时 120 s，Android OkHttp connect 10 s、read/write 20 s 且禁止重定向，Desktop 健康检查 7 s、代理上游 135 s。",
        ),
        ("h2", "1.4 协作机制与三套证据口径"),
        (
            "p",
            "团队按章程执行每周例会、任务认领、交叉评审与重大变更投票。实际交付把职责按 PRS B.4 的签认内容落到 5 人，测试与文档由项目经理汇总、全员按模块分担；姓名、学号和分工见 5.4。",
        ),
        _table(
            "三套证据口径的适用与禁用边界",
            ["口径", "时点/标识", "精确结果", "适用范围", "不可外推"],
            [
                [
                    "PR #12 CI",
                    "2026-12-13\nrun `49116595700`\n合并提交 `68e5615`\n3 个 job",
                    "Server 477/477；Web 14 个文件 380/380；Desktop 6/6；Android 45 XML + Gradle `BUILD SUCCESSFUL`（CI 不打印逐测试数）",
                    "Windows GitHub Actions、Node 22.22.2、隔离 SQLite/HTTP",
                    "不含真机、APK 打包或安装；不能替代设备与现场验收",
                ],
                [
                    "2026-12-12 发布加固",
                    "2026-12-11—12\n本机与当前候选包",
                    "Server 469/469；Caddy 8/8；Web 128/128；Chromium 119/119、0 页面错误；Electron 14×3；当前 Windows 安装器 11 流程；Android 45 XML、524 JVM、7 迁移合同、MuMu 0.4.2→0.5.0 升级保留",
                    "本机 Windows、真实 Electron、headless Chromium、MuMu Android 12/API 32 x86_64、当前安装器（SHA-256 前缀 `cb062c7d…`，121,755,950 bytes）",
                    "524 JVM 与 504 标准单测有重叠，不能相加；MuMu 不等于物理 GPS；本机 Caddy 不等于公网 TLS",
                ],
                [
                    "0.5.0 产品体验基线",
                    "2026-11-29/30\n004/005 与旧 Windows 包",
                    "后端 456/456；Web 380/380；Chromium 32 项；Android 504/60 suites；独立 JVM 524（重叠）；Electron 13 项；旧 Windows 包（SHA-256 前缀 `4be2c5`，121,754,127 bytes）安装/5 项检查/卸载",
                    "当时候选与应用记录；对应旧包与旧源码快照",
                    "旧 Windows 包（SHA-256 前缀 `4be2c5`）与当前包（SHA-256 前缀 `cb062c7d…`）字节不同；旧包结果不能归给新包；504 与 524 不能相加",
                ],
            ],
            widths=[2.2, 2.7, 5.2, 3.2, 2.9],
            font_size=8.2,
        ),
        _callout(
            "deep",
            "口径规则",
            [
                "Server 477、469、456 是三次不同范围的执行结果，不混写、不相加。",
                "Android 524 独立 JVM 与 504 标准单测有重叠，不能相加；Android CI 只跑 45 XML 静态检查和 Gradle，未打印逐测试数。",
                "Windows 旧包（SHA-256 前缀 `4be2c5`）与当前 12-12 包（SHA-256 前缀 `cb062c7d…`）分别记录；Electron 100%/125%/150% 是渲染设备比例模拟，不等于 Windows OS DPI 会话。",
            ],
        ),
        ("h2", "1.5 主要成果与阅读说明"),
        ("p", "0.5.0 的交付结果与本报告阅读路径按五条主线展开："),
        _bullets(
            [
                "**规划主线**：对话/条件卡抽取，DRAFT/CONFIRMED 状态机，独立 `validator`，5 s 有界求解，3001/3002/3003 业务码，调整预览不落库。",
                "**版本主线**：保存凭证、幂等回执、乐观锁、`REVIEW_REQUIRED` 复核、按旅行归组、`TRIP_VERSION` 不可变快照与 `onlineJourney` 分离。",
                "**跨端主线**：Web、Windows Desktop、Android 共用同一局域网服务；Android Room v3 按服务和账号隔离，逐修订保留进度；Desktop 只做本地代理与会话分区。",
                "**内容与治理主线**：发现精选、社区图文/问答、媒体净化、举报、管理员 CAS 审核、账号限制与审计。",
                "**现场主线**：前台定位 30 s/50 m 质量门、300 m/连续 3 次/10 分钟冷却、预置 MP3 双哈希与系统 TTS 兜底、自绘地图降级。",
            ]
        ),
    ],
}


# ---------------------------------------------------------------------------
# 第 2.6 节：0.5.0 演进与 UC17–UC24 / AC17–AC24
# ---------------------------------------------------------------------------

CHAPTER_2_INTRO = "本章以 PRS V1.2 为需求基线：2.1–2.5 与 2.7 完整合入 PRS 核心资产，2.6 说明 0.5.0 相对 V1.2 的范围演进，并以 UC17–UC24 / AC17–AC24 成对追踪新增能力。PRS 的 10 条业务规则、16 条功能需求（每条 9 个原字段）、UI/ENV/NFR/IF/DATA 约束与附录 A/B 均不删减。"

CHAPTER_2_EVOLUTION_BLOCKS = [
    ("h2", "2.6 0.5.0 相对 V1.2 的演进与 UC17–UC24 / AC17–AC24"),
    (
        "p",
        "0.5.0 在 V1.2 的 16 项 P0 与 10 条业务规则上做增量扩展，没有删除原有 FR/BR/UI/ENV/NFR/IF/DATA 约束。扩展集中在四端形态、路线点与多旅行、比较采用撤销、发现社区和管理员治理。",
    ),
    _callout(
        "deep",
        "演进原则",
        [
            "V1.2 的 FR01–FR16 继续作为基线；V1.2 中“本期排除社交”的范围在 0.5.0 更新为受控社区与内容治理，但仍排除支付预订、多人实时协作、后台持续定位与商业化分发。`CONFIRMED` 仍只表示用户选定安排，不代表现场事实全部核验。",
        ],
    ),
    ("h3", "2.6.1 范围演进对照"),
    _table(
        "V1.2 基线与 0.5.0 实际落地的范围演进",
        ["领域", "V1.2 基线", "0.5.0 实际落地", "保留边界"],
        [
            [
                "端与入口",
                "Web 规划 + Android 执行 + 电脑本地后端",
                "新增 Windows Electron 客户端与受保护管理页；Web/Android 统一发现、社区、问途、行程、我的五入口",
                "仍共用一个局域网 Node 服务，不引入三套后端",
            ],
            [
                "规划范围",
                "单次规划、一个出游日；FR01–FR16",
                "新增新建旅行 CAS、2–7 个路线点、0–1440 分钟停留、MANUAL/AUTO/MIXED 途经、比较/采用/撤销、`REVIEW_REQUIRED`",
                "仍为珠海单日；不做多人实时协作",
            ],
            [
                "路线与交通",
                "起终点 + 活动；WALK/BIKE/BUS",
                "扩展为 2–7 个锚点与最多 5 个途经点，0 分钟仅经过；支持 WALK/BIKE/BUS/DRIVE/TAXI；本地公交一日票按 20 元/人估算并标不确定",
                "高德真实路况与票价未验；未知不能当免费",
            ],
            [
                "行程与跨端",
                "保存版本供手机读取；Android 进度本地保存",
                "旅行分组、逐修订进度、同内容幂等、复核凭证、在线参考与保存基准分离；MuMu 完成 V2/V3 双向回读",
                "不承诺实时双向编辑或跨设备进度同步",
            ],
            [
                "发现与社区",
                "V1.2 排除社交与公开 UGC",
                "三篇珠海编辑精选、来源/核验、收藏与结构化应用；社区图文/问答、评论回复、赞收藏、举报与本人编辑删除",
                "精选开放/票价/入口仍 `UNVERIFIED`；不含支付、私信与商业分发",
            ],
            [
                "内容治理",
                "V1.2 无后台内容治理",
                "管理员文章编辑、帖子/评论 CAS 审核、举报处置、账号限制与 `CONTENT_AUDIT`",
                "管理员逐请求鉴权；不设默认管理员口令",
            ],
            [
                "媒体与隐私",
                "V1.2 无社区媒体",
                "最多 6 图×4 MiB、单账号 100 MiB；JPEG/PNG/WebP 结构校验、去元数据、受控访问",
                "业务媒体不提交仓库；待审图片仅作者/管理员可见",
            ],
            [
                "外观与降级",
                "基础可用性与降级",
                "浅/深/系统主题、三档字号、5 宽度矩阵；定位/地图/音频明确降级",
                "API 33+ 单色图标、物理机与 OS DPI 边界未验",
            ],
        ],
        widths=[2.2, 3.6, 6.6, 3.8],
        font_size=8.3,
    ),
    ("h3", "2.6.2 成对扩展用例与验收准则（UC17–UC24 / AC17–AC24）"),
    _table(
        "0.5.0 扩展用例与验收准则成对表",
        ["用例", "用例名称与主流程", "对应 AC", "验收准则与 0.5.0 证据"],
        [
            [
                "`UC17`",
                "管理多旅行与路线点编辑：新建旅行用 `expectedPrefId` CAS 切换；路线点 2–7 个，停留 0–1440 分钟；编辑顺序/途经模式后重算。",
                "`AC17`",
                "切换不覆盖历史；0 分钟仅经过；越界/空值拒绝；取消不改草稿。证据：后端/Web 回归、MuMu 3 份行程、截图 4-5、4-8、4-13。",
            ],
            [
                "`UC18`",
                "比较、采用、撤销与保存复核：`recompute` 返回 before/after 与票据；`adopt`/`undo` 写 `PLAN_ADOPTION`/`PLAN_UNDO`；保存走 `planReceipt`/`reviewToken`。",
                "`AC18`",
                "预览不改条件；采用/撤销幂等防重放；交通变化先 `REVIEW_REQUIRED` 再保存；旧页面/旧凭证不能覆盖新条件。证据：Server 477/469、Web 128/380。",
            ],
            [
                "`UC19`",
                "浏览并明确应用发现精选：文章、来源、筛选、收藏；编辑 2–7 个点后提交应用，不自动生成或保存。",
                "`AC19`",
                "非 `PUBLISHED` 不公开；应用前显示替换范围；保留未涉及条件；重复请求哈希冲突拒绝。证据：Chromium 119、截图 4-11、4-13。",
            ],
            [
                "`UC20`",
                "发布与互动社区内容：图文/问答、评论回复、赞/收藏、本人改删、举报；图片先净化再受控访问。",
                "`AC20`",
                "新发/编辑回 `PENDING`；最多 6 图×4 MiB；非公开仅作者/管理员；其他账号只读公开内容。证据：后端社区回归、MuMu 跨账号图片验收、截图 4-14。",
            ],
            [
                "`UC21`",
                "举报与内容治理：管理员每请求 `assertAdmin`，审核用 `expectedUpdatedAt` CAS，文章用 `expectedVersion` CAS，写 `CONTENT_AUDIT`；限制账号不能针对自己或管理员。",
                "`AC21`",
                "仅管理员可审核；未读修改不会误发布；旧 token 在账号限制后立即拒绝；审计可追溯。证据：后端 CAS/限号回归、截图 4-12。",
            ],
            [
                "`UC22`",
                "Windows 客户端连接与隔离：地址规范化、`/api/health` 检查、本地代理秘密 cookie、按服务 partition、原子写配置。",
                "`AC22`",
                "拒绝非法 origin；代理剥离 hop headers；不建独立业务库；写盘失败保留旧窗口。证据：Desktop 6/6、Electron 14×3、当前安装器 11 流程。",
            ],
            [
                "`UC23`",
                "跨端同步与版本刷新决策：同服务同账号读取同一版本；在线刷新只返回 `onlineJourney`；Android Room 按作用域和修订保留进度。",
                "`AC23`",
                "同账号一致、异账号隔离；在线刷新不改执行基准；断网/重启恢复旧执行版；版本切换需明确选择。证据：MuMu V2/V3、7/7 迁移合同、0.4.2→0.5.0 数据逐表保留。",
            ],
            [
                "`UC24`",
                "外观偏好、受控端侧能力与降级：主题/三档字号；高德在线同意默认关闭；前台定位、防误触与音频兜底。",
                "`AC24`",
                "5 宽度×深浅×标准/大字号 119 项、0 页面错误；地图/定位/音频失败保留手动路径；后台停止自动讲解。证据：Chromium 119、Android 524 JVM（与 504 重叠）、截图 4-7、4-9、4-10；软键盘 IME 高度 0 未通过。",
            ],
        ],
        widths=[1.4, 5.2, 1.4, 8.2],
        font_size=8.2,
    ),
    ("h3", "2.6.3 与 V1.2 基线的衔接"),
    _bullets(
        [
            "FR01–FR16 与 AC01–AC16 保持原编号；0.5.0 的 UC17–UC24 为其增量扩展，不替换原有追踪关系。",
            "V1.2 的 FR07/FR12 中“保存/读取”语义在 0.5.0 增加旅行归组、在线参考与执行基准分离，仍沿用原 AC07/AC12 的跨端一致与版本选择要求。",
            "V1.2 的 BR03 允许 WALK/BIKE/BUS，0.5.0 扩展到 DRIVE/TAXI，但必须由用户显式选择；禁止扩大允许集合的约束不变。",
            "V1.2 排除社交和公开 UGC 的条款在 0.5.0 变更为“受控发现 + 先审后发社区 + 管理治理”，支付预订、实时多人协作和后台持续定位仍排除。",
            "开放、票价、入口、携宠与真实路况仍未因功能扩展而自动变为已核验；页面与数据继续保留待核实标记。",
        ]
    ),
]


# ---------------------------------------------------------------------------
# 第 3 章数据：SQLite 24 表、Room 3 表与本地键
# ---------------------------------------------------------------------------


def _db_table(
    name: str,
    domain: str,
    purpose: str,
    relations: str,
    fields: list[tuple[str, str, str, str]],
    indexes: str = "",
):
    return {
        "name": name,
        "domain": domain,
        "purpose": purpose,
        "relations": relations,
        "fields": fields,
        "indexes": indexes,
    }


SQLITE_CORE_TABLES = [
    _db_table(
        "USER",
        "核心",
        "注册账号主表；口令只存 scrypt 哈希和随机盐。",
        "被多数业务表引用",
        [
            ("user_id", "TEXT", "PRIMARY KEY", "用户 ID，注册时 `U-<uuid>`"),
            ("account", "TEXT", "NOT NULL, UNIQUE", "登录账号，唯一"),
            ("pwd_hash", "TEXT", "NOT NULL", "scrypt 64 字节派生结果的 hex"),
            ("pwd_salt", "TEXT", "NOT NULL", "16 字节随机盐的 hex"),
            ("nickname", "TEXT", "NOT NULL", "展示昵称"),
            ("created_at", "TEXT", "NOT NULL", "ISO8601 UTC 创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "ISO8601 UTC 更新时间"),
        ],
    ),
    _db_table(
        "PREFERENCE",
        "核心",
        "保存商讨条件；`field_states` 管字段状态，`status` 管整体 DRAFT/CONFIRMED，当前条件由 `PLANNING_DRAFT -> JOURNEY_GROUP.pref_id` 选中。",
        "`user_id -> USER`；`JOURNEY_GROUP.pref_id`",
        [
            ("pref_id", "TEXT", "PRIMARY KEY", "条件集 ID，`P-<uuid>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "所属账号"),
            ("trip_date", "TEXT", "可空", "出行日期，`YYYY-MM-DD`"),
            ("depart_time", "TEXT", "可空", "出发时刻，`HH:mm`"),
            ("duration_limit", "INTEGER", "可空", "可用总时长（分钟）"),
            ("origin", "TEXT", "可空", "兼容旧端点的起点名；路线点模式下与首锚点一致"),
            ("destination", "TEXT", "可空", "兼容旧端点的终点名；路线点模式下与末锚点一致"),
            ("route_stops", "TEXT", "可空", "JSON `RouteStop[]`：2–7 个有序锚点；NULL 表示旧端点语义"),
            ("waypoint_mode", "TEXT", "NOT NULL, DEFAULT `'MANUAL'`", "`MANUAL/AUTO/MIXED` 途经模式"),
            ("budget_scope", "TEXT", "可空", "`PER_PERSON` 或 `PER_GROUP`"),
            ("budget_amount", "INTEGER", "可空", "预算金额（元）"),
            ("party_size", "INTEGER", "可空", "同行人数"),
            ("walk_limit", "INTEGER", "可空", "步行上限（米）"),
            ("must_visit", "TEXT", "NOT NULL, DEFAULT `'[]'`", "JSON 字符串数组，必去景点 ID 或不可解析原文由业务处理"),
            ("avoid_visit", "TEXT", "NOT NULL, DEFAULT `'[]'`", "JSON 字符串数组，不去景点"),
            ("pet_need", "INTEGER", "NOT NULL, DEFAULT `0`", "0/1，是否携宠"),
            ("allowed_modes", "TEXT", "NOT NULL, DEFAULT `'[\"WALK\",\"BIKE\",\"BUS\"]'`", "JSON 允许交通方式，可含 WALK/BIKE/BUS/DRIVE/TAXI"),
            ("field_notes", "TEXT", "NOT NULL, DEFAULT `'{}'`", "JSON 字段说明/待确认提示"),
            ("unresolved_places", "TEXT", "NOT NULL, DEFAULT `'{\"mustVisit\":[],\"avoidVisit\":[]}'`", "JSON 未能匹配景点库的原始提及"),
            ("field_states", "TEXT", "NOT NULL, DEFAULT `'{}'`", "JSON `{field: MISSING/PENDING/CONFIRMED/CONFLICT}`"),
            ("status", "TEXT", "NOT NULL, DEFAULT `'DRAFT'`", "`DRAFT/CONFIRMED`"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "每次条件变更单调递增的修订时间"),
        ],
        "`idx_preference_user(user_id)`",
    ),
    _db_table(
        "JOURNEY_GROUP",
        "核心",
        "把一次旅行、其当前条件集和后续版本归组；标题由日期/起终点自动更新。",
        "`user_id -> USER`；`pref_id -> PREFERENCE`",
        [
            ("journey_id", "TEXT", "PRIMARY KEY", "旅行分组 ID，`J-<uuid>`；迁移历史组为 `J-history-<userId>`/`J-initial-<userId>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "所属账号"),
            ("pref_id", "TEXT", "UNIQUE, FK `PREFERENCE(pref_id) ON DELETE SET NULL`", "当前条件集；可为空"),
            ("title", "TEXT", "NOT NULL", "旅行标题，如 `2026-12-02 珠海渔女至城市阳台旅行`"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "更新时间"),
        ],
        "`idx_journey_group_user(user_id)`",
    ),
    _db_table(
        "PLANNING_DRAFT",
        "核心",
        "每个用户只有一条当前草稿指向；新旅行通过更新该指针切换，不删除历史。",
        "`user_id -> USER`；`journey_id -> JOURNEY_GROUP`",
        [
            ("user_id", "TEXT", "PRIMARY KEY, FK `USER(user_id) ON DELETE CASCADE`", "账号；也保证一个账号仅一个当前草稿"),
            ("journey_id", "TEXT", "NOT NULL, UNIQUE, FK `JOURNEY_GROUP(journey_id) ON DELETE CASCADE`", "当前旅行分组"),
        ],
    ),
    _db_table(
        "PLANNING_MESSAGE",
        "核心",
        "保存当前草稿的对话文本；在线方案、供应商 payload 和签名票据不落该表。",
        "`user_id`/`journey_id`/`pref_id` 三 FK",
        [
            ("message_order", "INTEGER", "PRIMARY KEY AUTOINCREMENT", "自增消息顺序"),
            ("message_id", "TEXT", "NOT NULL, UNIQUE", "公开消息 ID，`M-<uuid>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "消息所属账号"),
            ("journey_id", "TEXT", "NOT NULL, FK `JOURNEY_GROUP(journey_id) ON DELETE CASCADE`", "消息所属旅行"),
            ("pref_id", "TEXT", "NOT NULL, FK `PREFERENCE(pref_id) ON DELETE CASCADE`", "消息捕获的条件修订"),
            ("role", "TEXT", "NOT NULL, CHECK `IN ('user','assistant')`", "说话角色"),
            ("text", "TEXT", "NOT NULL", "消息文本"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
        ],
        "`idx_planning_message_draft(user_id,journey_id,message_order)`",
    ),
    _db_table(
        "ATTRACTION",
        "核心",
        "自有景点事实目录；是规划候选、讲解、校验和公开参考坐标的唯一目录来源。",
        "被 `GUIDE_CONTENT`、`TRIP_ACTIVITY` 引用",
        [
            ("attraction_id", "TEXT", "PRIMARY KEY", "景点 ID，如 `ZS-001`"),
            ("name", "TEXT", "NOT NULL", "景点名"),
            ("type", "TEXT", "可空", "类型标签"),
            ("lat", "REAL", "NOT NULL", "纬度，系统统一 GCJ-02"),
            ("lng", "REAL", "NOT NULL", "经度，系统统一 GCJ-02"),
            ("coord_system", "TEXT", "NOT NULL, DEFAULT `'GCJ02'`", "坐标系统标识"),
            ("stay_duration_min", "INTEGER", "NOT NULL", "默认建议停留（分钟），校验时与服务端事实比对"),
            ("open_info", "TEXT", "NOT NULL, DEFAULT `'{}'`", "JSON 开放信息：`state/text/windows/closedDates`"),
            ("fee_info", "TEXT", "NOT NULL, DEFAULT `'{}'`", "JSON 费用：`state/amount/text/scope`；未知不能当免费"),
            ("coastline_side", "TEXT", "可空", "海岸侧别等自有提示"),
            ("shade_nearby", "INTEGER", "NOT NULL, DEFAULT `0`", "0/1 附近遮阴"),
            ("safety_note", "TEXT", "NOT NULL, DEFAULT `''`", "安全提示"),
            ("bus_reachable", "INTEGER", "NOT NULL, DEFAULT `0`", "0/1 巴士可达"),
            ("bus_schedule", "TEXT", "NOT NULL, DEFAULT `'{}'`", "JSON `{known,text}` 班次信息"),
            ("verify_status", "TEXT", "NOT NULL, DEFAULT `'UNVERIFIED'`", "`UNVERIFIED/VERIFIED`"),
            ("pet_policy", "TEXT", "NOT NULL, DEFAULT `'UNKNOWN'`", "`ALLOWED/FORBIDDEN/UNKNOWN`"),
            ("source_refs", "TEXT", "NOT NULL, DEFAULT `'[]'`", "JSON 来源字符串数组；公开参考坐标附许可/实体 URL"),
        ],
        "`idx_attraction_name(name)`",
    ),
    _db_table(
        "GUIDE_CONTENT",
        "核心",
        "到点讲解内容；一个景点可有多条，单数读取取第一条。",
        "`attraction_id -> ATTRACTION`",
        [
            ("content_id", "TEXT", "PRIMARY KEY", "讲解内容 ID"),
            ("attraction_id", "TEXT", "NOT NULL, FK `ATTRACTION(attraction_id) ON DELETE CASCADE`", "所属景点"),
            ("text", "TEXT", "NOT NULL", "讲解正文，可作 TTS 兜底"),
            ("audio_url", "TEXT", "NOT NULL, DEFAULT `''`", "音频 URL，如 `/audio/ZS-002.mp3`"),
            ("trigger_radius", "INTEGER", "NOT NULL, DEFAULT `300`", "到点触发半径（米）"),
            ("source_refs", "TEXT", "NOT NULL, DEFAULT `'[]'`", "JSON 来源数组"),
        ],
        "`idx_guide_attraction(attraction_id)`",
    ),
    _db_table(
        "TRIP_VERSION",
        "核心",
        "保存不可变旅行修订；保存时新建，不原地更新条件快照；实际保存插入 `status='CONFIRMED'`。",
        "`user_id -> USER`；`journey_id -> JOURNEY_GROUP`",
        [
            ("version_id", "TEXT", "PRIMARY KEY", "版本 ID，`V-<uuid>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "所属账号"),
            ("journey_id", "TEXT", "可空, FK `JOURNEY_GROUP(journey_id)`（默认删除行为）", "旅行分组；迁移前历史版本可空"),
            ("version_no", "INTEGER", "NOT NULL", "账号全局递增版本号 V1、V2…"),
            ("status", "TEXT", "NOT NULL, DEFAULT `'DRAFT'`", "`DRAFT/CONFIRMED/READ`；当前保存写 CONFIRMED"),
            ("summary", "TEXT", "NOT NULL, DEFAULT `'{}'`", "JSON 汇总（时长、费用、步行、点数、快照种类等）"),
            ("confirmed_pref_snapshot", "TEXT", "NOT NULL, DEFAULT `'{}'`", "保存时的条件 JSON 快照"),
            ("journey_snapshot", "TEXT", "NOT NULL, DEFAULT `'{}'`", "自有数据估算/用户选择/校验/警告 JSON；不存供应商路线几何"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "更新时间"),
        ],
        "`idx_tripversion_user(user_id,version_no)`；`idx_tripversion_journey(user_id,journey_id,version_no)`",
    ),
    _db_table(
        "TRIP_ACTIVITY",
        "核心",
        "版本的规范化活动序列；读详情时与 `ATTRACTION` 左连接补充名称/坐标。",
        "`version_id -> TRIP_VERSION`；`attraction_id -> ATTRACTION`",
        [
            ("activity_id", "TEXT", "PRIMARY KEY", "活动 ID，`A-<uuid>`"),
            ("version_id", "TEXT", "NOT NULL, FK `TRIP_VERSION(version_id) ON DELETE CASCADE`", "所属版本"),
            ("seq", "INTEGER", "NOT NULL", "从 1 开始的连续序号"),
            ("attraction_id", "TEXT", "NOT NULL, FK `ATTRACTION(attraction_id)`", "目录景点"),
            ("planned_arrive", "TEXT", "可空", "计划到达 ISO8601"),
            ("planned_leave", "TEXT", "可空", "计划离开 ISO8601"),
            ("stay_duration_min", "INTEGER", "NOT NULL", "停留分钟"),
            ("est_fee", "INTEGER", "NOT NULL, DEFAULT `0`", "预估费用（元）"),
            ("leg_route_time", "INTEGER", "NOT NULL, DEFAULT `0`", "上一站到本站耗时（秒）"),
            ("leg_mode", "TEXT", "NOT NULL, DEFAULT `'WALK'`", "`WALK/BIKE/BUS/DRIVE/TAXI`"),
            ("reason", "TEXT", "NOT NULL, DEFAULT `''`", "入选/取舍理由"),
        ],
        "`idx_activity_version(version_id,seq)`",
    ),
    _db_table(
        "PLAN_ADOPTION",
        "核心",
        "把“采用调整”的签名凭证哈希化重放；只保存本账号前后条件快照，不存方案接收凭证、供应商线路、指标、指令或几何。",
        "`user_id -> USER`",
        [
            ("token_id", "TEXT", "PRIMARY KEY", "采用 token 的 SHA-256"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "所属账号"),
            ("before_pref", "TEXT", "NOT NULL", "采用前条件 JSON"),
            ("after_pref", "TEXT", "NOT NULL", "采用后条件 JSON"),
            ("issued_at", "INTEGER", "NOT NULL", "毫秒时间戳"),
            ("expires_at", "INTEGER", "NOT NULL", "毫秒过期时间；当前 15 min"),
        ],
        "`idx_adoption_expiry(expires_at)`",
    ),
    _db_table(
        "PLAN_UNDO",
        "核心",
        "撤销重放身份；与采用表同构，单独记录撤销生命周期。",
        "`user_id -> USER`",
        [
            ("token_id", "TEXT", "PRIMARY KEY", "撤销 token 与基准凭证组合后的 SHA-256"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "所属账号"),
            ("before_pref", "TEXT", "NOT NULL", "撤销前条件 JSON"),
            ("after_pref", "TEXT", "NOT NULL", "撤销后条件 JSON"),
            ("issued_at", "INTEGER", "NOT NULL", "毫秒时间戳"),
            ("expires_at", "INTEGER", "NOT NULL", "毫秒过期时间；当前 15 min"),
        ],
        "`idx_undo_expiry(expires_at)`",
    ),
    _db_table(
        "TRIP_SAVE_RECEIPT",
        "核心",
        "已提交保存的幂等回执；不保存完整方案。",
        "`user_id -> USER`；`version_id -> TRIP_VERSION`",
        [
            ("token_id", "TEXT", "PRIMARY KEY", "保存方案/复核 token 的 SHA-256"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "所属账号"),
            ("version_id", "TEXT", "NOT NULL, FK `TRIP_VERSION(version_id) ON DELETE CASCADE`", "已提交版本"),
            ("condition_key", "TEXT", "NOT NULL", "条件规范化哈希，防跨条件重放"),
            ("issued_at", "INTEGER", "NOT NULL", "毫秒时间戳"),
            ("expires_at", "INTEGER", "NOT NULL", "毫秒过期时间；当前 15 min"),
        ],
        "`idx_save_receipt_expiry(expires_at)`",
    ),
    _db_table(
        "DATA_MIGRATION",
        "核心",
        "迁移幂等登记。",
        "无业务 FK",
        [
            ("migration_id", "TEXT", "PRIMARY KEY", "迁移稳定标识"),
            ("applied_at", "TEXT", "NOT NULL", "ISO8601 UTC 执行时间"),
        ],
    ),
]


SQLITE_EXPERIENCE_TABLES = [
    _db_table(
        "ACCOUNT_ACCESS",
        "体验",
        "角色与限制覆盖层；无记录等价于普通、未限制用户。",
        "`user_id -> USER`（1:1）",
        [
            ("user_id", "TEXT", "PRIMARY KEY, FK `USER(user_id) ON DELETE CASCADE`", "账号（1:1）"),
            ("role", "TEXT", "NOT NULL, DEFAULT `'USER'`, CHECK `IN ('USER','ADMIN')`", "角色"),
            ("restricted", "INTEGER", "NOT NULL, DEFAULT `0`, CHECK `IN (0,1)`", "是否限制账号"),
            ("restriction_reason", "TEXT", "NOT NULL, DEFAULT `''`", "限制原因"),
            ("updated_at", "TEXT", "NOT NULL", "更新时间"),
        ],
    ),
    _db_table(
        "DISCOVER_ARTICLE",
        "体验",
        "编辑精选文章与结构化路线灵感；`stops` 是 JSON，非独立关联表。",
        "`stops` JSON 逻辑引用 `ATTRACTION`",
        [
            ("id", "TEXT", "PRIMARY KEY", "文章 ID"),
            ("title", "TEXT", "NOT NULL", "标题"),
            ("summary", "TEXT", "NOT NULL", "摘要"),
            ("body", "TEXT", "NOT NULL", "正文"),
            ("city", "TEXT", "NOT NULL", "城市，当前种入“珠海”"),
            ("theme", "TEXT", "NOT NULL", "主题"),
            ("tags", "TEXT", "NOT NULL", "JSON 字符串数组，最多 8 个"),
            ("cover_key", "TEXT", "NOT NULL", "封面键，枚举 `bay/island/city`"),
            ("source_refs", "TEXT", "NOT NULL", "JSON `{label,url}[]`，至少 1 条 HTTP(S) 来源"),
            ("stops", "TEXT", "NOT NULL", "JSON `{attractionId,stayMinutes}[]`，2–7 点，0–1440 分钟"),
            ("status", "TEXT", "NOT NULL, CHECK `IN ('DRAFT','PUBLISHED','HIDDEN')`", "文章状态"),
            ("version", "INTEGER", "NOT NULL, DEFAULT `1`", "管理编辑乐观锁版本"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "更新时间"),
        ],
    ),
    _db_table(
        "CONTENT_FAVORITE",
        "体验",
        "文章/帖子收藏；无目标 FK，删除目标后可由业务清理或保留。",
        "`user_id -> USER`；目标逻辑关联",
        [
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id) ON DELETE CASCADE`", "收藏账号"),
            ("target_type", "TEXT", "NOT NULL, CHECK `IN ('ARTICLE','POST')`", "目标类型"),
            ("target_id", "TEXT", "NOT NULL", "目标 ID（逻辑关联）"),
            ("created_at", "TEXT", "NOT NULL", "收藏时间"),
        ],
        "复合主键 `(user_id,target_type,target_id)`",
    ),
    _db_table(
        "COMMUNITY_POST",
        "体验",
        "社区图文游记/问答；新建和编辑都回 `PENDING`，审核后公开。",
        "`user_id -> USER`",
        [
            ("id", "TEXT", "PRIMARY KEY", "帖子 ID，`POST-<uuid>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "作者"),
            ("type", "TEXT", "NOT NULL, CHECK `IN ('STORY','QUESTION')`", "图文游记/问答"),
            ("title", "TEXT", "NOT NULL", "标题"),
            ("body", "TEXT", "NOT NULL", "正文"),
            ("topic", "TEXT", "NOT NULL", "主题"),
            ("attraction_ids", "TEXT", "NOT NULL", "JSON 关联景点 ID 数组，最多 7"),
            ("status", "TEXT", "NOT NULL, CHECK `IN ('PENDING','PUBLISHED','REJECTED','HIDDEN','DELETED')`", "审核/生命周期"),
            ("moderation_note", "TEXT", "NOT NULL, DEFAULT `''`", "审核说明"),
            ("client_request_id", "TEXT", "可空", "客户端幂等号"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "修订时间"),
        ],
        "`UNIQUE(user_id,client_request_id)`；`idx_community_post_status(status,created_at)`；`idx_community_post_owner(user_id,created_at)`",
    ),
    _db_table(
        "COMMUNITY_COMMENT",
        "体验",
        "评论/单层回复（`parent_id` 自引用）；同样先审后公开。",
        "`post_id -> POST`；`user_id -> USER`；`parent_id -> 自身`",
        [
            ("id", "TEXT", "PRIMARY KEY", "评论 ID，`COMMENT-<uuid>`"),
            ("post_id", "TEXT", "NOT NULL, FK `COMMUNITY_POST(id)`", "所属帖子"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "作者"),
            ("parent_id", "TEXT", "可空, FK `COMMUNITY_COMMENT(id)`", "回复目标"),
            ("body", "TEXT", "NOT NULL", "评论正文"),
            ("status", "TEXT", "NOT NULL, CHECK `IN ('PENDING','PUBLISHED','REJECTED','HIDDEN','DELETED')`", "审核/生命周期"),
            ("moderation_note", "TEXT", "NOT NULL, DEFAULT `''`", "审核说明"),
            ("created_at", "TEXT", "NOT NULL", "创建时间"),
            ("updated_at", "TEXT", "NOT NULL", "修订时间"),
        ],
        "`idx_comment_post(post_id,created_at)`",
    ),
    _db_table(
        "COMMUNITY_LIKE",
        "体验",
        "帖子点赞唯一性。",
        "`user_id -> USER`；`post_id -> POST`",
        [
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "点赞账号"),
            ("post_id", "TEXT", "NOT NULL, FK `COMMUNITY_POST(id)`", "被点赞帖子"),
            ("created_at", "TEXT", "NOT NULL", "点赞时间"),
        ],
        "复合主键 `(user_id,post_id)`",
    ),
    _db_table(
        "COMMUNITY_MEDIA",
        "体验",
        "净化后图片的元数据；实际文件在 `MEDIA_PATH` 独立目录，文件名由服务端 ID 生成。",
        "`user_id -> USER`",
        [
            ("id", "TEXT", "PRIMARY KEY", "图片 ID，`MEDIA-<uuid>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "上传者"),
            ("filename", "TEXT", "NOT NULL", "磁盘文件名 `<id>.<jpg 或 png 或 webp>`"),
            ("mime_type", "TEXT", "NOT NULL", "`image/jpeg/image/png/image/webp`"),
            ("bytes", "INTEGER", "NOT NULL", "净化后字节数；单图 ≤4 MiB，单账号累计 ≤100 MiB"),
            ("created_at", "TEXT", "NOT NULL", "上传时间"),
        ],
    ),
    _db_table(
        "COMMUNITY_POST_MEDIA",
        "体验",
        "帖子图片多对多与顺序。",
        "`post_id -> POST`；`media_id -> MEDIA`",
        [
            ("post_id", "TEXT", "NOT NULL, FK `COMMUNITY_POST(id)`", "帖子"),
            ("media_id", "TEXT", "NOT NULL, FK `COMMUNITY_MEDIA(id)`", "图片"),
            ("seq", "INTEGER", "NOT NULL", "展示顺序，保存时按数组下标 0 起"),
        ],
        "复合主键 `(post_id,media_id)`",
    ),
    _db_table(
        "COMMUNITY_REPORT",
        "体验",
        "举报与处置；同一用户对同一目标同时仅保留一条 OPEN 由业务保证。",
        "`user_id -> USER`；目标逻辑关联",
        [
            ("id", "TEXT", "PRIMARY KEY", "举报 ID，`REPORT-<uuid>`"),
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "举报人"),
            ("target_type", "TEXT", "NOT NULL, CHECK `IN ('POST','COMMENT')`", "举报目标类型"),
            ("target_id", "TEXT", "NOT NULL", "目标 ID（逻辑关联）"),
            ("reason", "TEXT", "NOT NULL", "原因"),
            ("status", "TEXT", "NOT NULL, DEFAULT `'OPEN'`, CHECK `IN ('OPEN','RESOLVED')`", "处置状态"),
            ("resolution", "TEXT", "NOT NULL, DEFAULT `''`", "处置说明"),
            ("created_at", "TEXT", "NOT NULL", "举报时间"),
            ("updated_at", "TEXT", "NOT NULL", "更新时间"),
        ],
        "`idx_report_status(status,created_at)`",
    ),
    _db_table(
        "CONTENT_AUDIT",
        "体验",
        "管理员操作审计流。",
        "`actor_id -> USER`",
        [
            ("id", "TEXT", "PRIMARY KEY", "审计 ID，`AUDIT-<uuid>`"),
            ("actor_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "操作管理员"),
            ("action", "TEXT", "NOT NULL", "动作，如 `ARTICLE_SAVE`、`POST_MODERATE`、`REPORT_RESOLVE`、`ACCOUNT_RESTRICT`"),
            ("target_id", "TEXT", "NOT NULL", "目标 ID"),
            ("detail", "TEXT", "NOT NULL", "动作详情 JSON"),
            ("created_at", "TEXT", "NOT NULL", "记录时间"),
        ],
    ),
    _db_table(
        "DISCOVER_APPLICATION",
        "体验",
        "精选路线应用幂等：同一客户端请求号只对应同一请求哈希和保存结果。",
        "`user_id -> USER`",
        [
            ("user_id", "TEXT", "NOT NULL, FK `USER(user_id)`", "应用账号"),
            ("request_id", "TEXT", "NOT NULL", "客户端请求号"),
            ("request_hash", "TEXT", "NOT NULL", "文章/条件/点的 SHA-256"),
            ("result", "TEXT", "NOT NULL", "成功返回的 `ConditionView` JSON"),
            ("created_at", "TEXT", "NOT NULL", "应用时间"),
        ],
        "复合主键 `(user_id,request_id)`",
    ),
]


SQLITE_TABLES = SQLITE_CORE_TABLES + SQLITE_EXPERIENCE_TABLES


ROOM_TABLES = [
    {
        "name": "exec_progress",
        "entity": "ProgressEntity",
        "purpose": "按服务器、账号、版本和活动保存到达、播放、冷却与完成进度。",
        "primary_key": "复合主键 `(scopeKey, versionId, activityId)`",
        "fields": [
            ("scopeKey", "String", "联合主键", "SHA-256(origin + `\\0` + userId) 的 hex；服务器+账号隔离"),
            ("versionId", "String", "联合主键", "后端 `V-*` 版本"),
            ("activityId", "String", "联合主键", "后端 `A-*` 活动"),
            ("arrived", "Boolean", "默认 `false`", "是否已到达"),
            ("played", "Boolean", "默认 `false`", "是否已播放讲解"),
            ("playedAt", "Long", "默认 `0L`", "播放毫秒时间"),
            ("cooldownUntil", "Long", "默认 `0L`", "该活动冷却截止"),
            ("updatedAt", "Long", "默认 `0L`", "更新时间"),
            ("completed", "Boolean", "`@ColumnInfo(defaultValue=\"0\")`，默认 false", "是否完成"),
        ],
        "indexes": "DAO：`getByVersion`、`insertIfAbsent`、`setArrived`、`setPlayed`、`setCompleted`、`markArrived`、`markPlayed`、`markCompleted`（后三者为事务）",
    },
    {
        "name": "owned_snapshots",
        "entity": "OwnedSnapshotEntity",
        "purpose": "缓存自有行程快照，支持离线恢复；不保存在线供应商几何或上下文。",
        "primary_key": "复合主键 `(scopeKey, versionId)`",
        "fields": [
            ("scopeKey", "String", "联合主键", "账号+服务器作用域"),
            ("versionId", "String", "联合主键", "版本"),
            ("payload", "String", "NOT NULL", "`OwnedSnapshotCodec` schema 1–4 的白名单 JSON，不含在线供应商几何/上下文"),
        ],
        "indexes": "",
    },
    {
        "name": "trip_state",
        "entity": "TripStateEntity",
        "purpose": "记录当前执行版本与最新缓存指向；版本切换必须由用户明确选择。",
        "primary_key": "主键 `scopeKey`",
        "fields": [
            ("scopeKey", "String", "PRIMARY KEY", "账号+服务器作用域"),
            ("executionVersionId", "String?", "可空", "当前正在执行的版本"),
            ("latestVersionId", "String?", "可空", "当前列表/最新缓存指向"),
        ],
        "indexes": "",
    },
]


SHARED_PREF_KEYS = [
    ("base_url", "String", "服务根地址，经过 `SessionScope.normalizeOrigin`"),
    ("user_id", "String", "当前账号 ID"),
    ("jwt_token", "String", "当前 JWT"),
    ("account", "String", "当前账号显示名"),
    ("session_origin", "String", "签发 token 的服务来源；必须等于当前 `base_url` 才复用"),
    ("theme_mode", "String", "`SYSTEM/LIGHT/DARK`，默认 SYSTEM"),
    ("text_scale", "String", "`SMALL/STANDARD/LARGE`"),
    ("along_route_reminders_enabled", "Boolean", "默认 true"),
    ("online_map_consent", "Boolean", "默认 false，控制高德在线地图 SDK 加载"),
    ("last_read_version_no`、`last_read_version_id", "历史兼容键", "登录安装新会话时移除"),
]


def _sqlite_table_blocks(tables: list[dict]):
    blocks = []
    for table in tables:
        blocks.append(("h4", f"`{table['name']}`　{table['purpose']}"))
        rows = [
            [f"`{field}`", f"`{dtype}`", constraint, meaning]
            for field, dtype, constraint, meaning in table["fields"]
        ]
        blocks.append(
            _table(
                f"`{table['name']}` 字段定义",
                ["字段", "类型", "约束", "业务含义"],
                rows,
                widths=[3.1, 1.7, 5.3, 6.1],
                font_size=8.4,
            )
        )
        if table.get("indexes"):
            blocks.append(("p", f"索引/约束：{table['indexes']}。"))
    return blocks


def _build_chapter_3_blocks():
    core_blocks = _sqlite_table_blocks(SQLITE_CORE_TABLES)
    exp_blocks = _sqlite_table_blocks(SQLITE_EXPERIENCE_TABLES)
    room_blocks = []
    for table in ROOM_TABLES:
        room_blocks.append(("h4", f"`{table['name']}`（{table['entity']}）"))
        room_blocks.append(("p", f"{table['purpose']} {table['primary_key']}。"))
        rows = [
            [f"`{field}`", f"`{dtype}`", constraint, meaning]
            for field, dtype, constraint, meaning in table["fields"]
        ]
        room_blocks.append(
            _table(
                f"Room `{table['name']}` 字段定义",
                ["字段", "Kotlin 类型", "约束/默认", "含义"],
                rows,
                widths=[3.2, 2.0, 4.5, 6.5],
                font_size=8.4,
            )
        )
        if table["indexes"]:
            room_blocks.append(("p", f"DAO 与约束：{table['indexes']}。"))

    overview_rows = [
        [
            str(index),
            table["domain"],
            f"`{table['name']}`",
            table["purpose"],
            table["relations"],
        ]
        for index, table in enumerate(SQLITE_TABLES, start=1)
    ]

    return [
        ("h2", "3.1 设计原则与关键取舍"),
        (
            "p",
            "0.5.0 采用模块化单体后端、共享账号作用域和显式降级路径。设计目标不是覆盖生产平台能力，而是在课程验收与局域网试用范围内，让规划、版本、内容和现场执行的状态可解释、可校验、可恢复。",
        ),
        _bullets(
            [
                "**单一业务真相**：Web、Windows Desktop 与 Android 都连接同一 Node 服务，不复制三套业务后端；消息、条件、版本和媒体归属均以 `user_id` 校验。",
                "**理解与校验分离**：模型和规则引擎只生成条件补丁与解释；`validator` 独立重算完整行程，不信任 planner 中间指标。",
                "**自有快照优先**：高德几何与供应商字段不落库；保存版本只存自有估算、用户选择、校验与警告，在线刷新结果单独返回。",
                "**不确定操作可重放**：采用、撤销、保存和精选应用均使用短期签名票据与幂等回执，网断重试不重复写入。",
                "**作用域与代次隔离**：Android 使用 `scopeKey`，Web/Android 使用请求代次防止迟到响应覆盖新账号或新编辑；Desktop 按服务 URL 分区。",
                "**失败可见、降级明确**：模型失败回规则引擎，地图失败回本地估算/自绘，音频失败回系统 TTS，定位失败保留手动到达与播放。",
            ]
        ),
        ("h2", "3.2 服务端 11 个业务模块与真实依赖边界"),
        (
            "p",
            "服务端是一个 Express 进程内的 11 个业务模块，不是 11 个微服务。`model` 与 `validator` 是内部叶模块，不单独挂载 HTTP 路由；其余模块在 `app.ts` 装配。",
        ),
        _table(
            "服务端 11 个业务模块的职责、入口与依赖边界",
            ["模块", "核心文件", "对外入口", "职责", "依赖与边界"],
            [
                [
                    "`auth`",
                    "`auth/service.ts`\n`middleware.ts`\n`routes.ts`",
                    "`/api/auth`",
                    "scrypt 口令哈希、JWT HS256 签发/校验、注册/登录/当前用户、\n`requireAuth`\n`optionalAuth`\n归属校验",
                    "依赖 `USER`、\n`ACCOUNT_ACCESS`/\n`requireActiveAccount`\n每次请求复核账号存在且未被限制",
                ],
                [
                    "`condition`",
                    "`condition/service.ts`\n`conflict.ts`\n`routes.ts`",
                    "`/api/condition`",
                    "条件集 DRAFT/CONFIRMED 状态机、字段级合并、硬冲突、缺失字段、确认门禁、当前草稿归组",
                    "依赖 `content` 景点目录、\n`planning/store`；\n`conflict.ts` 仅依赖共享类型",
                ],
                [
                    "`content`",
                    "`content/service.ts`\n`routes.ts`",
                    "`/api/attractions`\n`/api/guides`",
                    "景点目录、讲解文本/音频 URL、公开参考坐标标注",
                    "只读 `ATTRACTION`、\n`GUIDE_CONTENT`；\n不调用地图供应商",
                ],
                [
                    "`dialog`",
                    "`dialog/service.ts`\n`extractor.ts`\n`rules-engine.ts`\n`intent-edits.ts`\n`slot-filling.ts`\n`routes.ts`",
                    "`/api/dialog`",
                    "自然语言条件抽取、模型/规则融合、地点增删语义、冲突/缺失追问、消息落库",
                    "依赖 `content`、`condition`、\n`model`、`planning`；\n认证 + 30/min + 单账号单并发",
                ],
                [
                    "`experience`",
                    "`experience/service.ts`\n`access.ts`\n`media.ts`\n`routes.ts`",
                    "`/api/discover`\n`/api/community`\n`/api/admin`",
                    "发现精选、收藏、结构化应用；社区帖子/评论/赞/举报；图片净化与受控访问；管理员审核/限号/审计",
                    "依赖 `auth` 中间件、`content`、\n`condition`、`USER` 与 11 张体验表；\n管理每请求 `assertAdmin`",
                ],
                [
                    "`map`",
                    "`provider.ts`\n`index.ts`\n`local.ts`\n`amap.ts`\n`route-query.ts`\n`poi-geometry.ts`\n`along-route-service.ts`\n`routes.ts`",
                    "`/api/map`",
                    "`MapProvider` 抽象、路线/地理编码/POI/沿途 POI、在线高德与本地估算双路、降级原因、短期候选缓存",
                    "上层只依赖 `MapProvider`；`LocalMapProvider` 读自有 `ATTRACTION`；`AmapMapProvider` 失败回退；不反向依赖 planner",
                ],
                [
                    "`model`",
                    "`adapter.ts`\n`status.ts`",
                    "无独立路由\n状态经 `/api/health`",
                    "OpenAI 兼容 `/chat/completions`、模型降级链、进程内熔断、JSON 条件抽取、可用性诊断",
                    "叶子模块；只依赖配置、共享校验/类型与日志",
                ],
                [
                    "`planner`",
                    "`service.ts`\n`candidate.ts`\n`order.ts`\n`explain.ts`\n`receipt.ts`\n`route-selection.ts`\n`waypoint-*.ts`\n`deadline.ts`\n`routes.ts`",
                    "`/api/plan`",
                    "生成、有界候选排序/回溯、独立校验、解释/汇总/调整建议、重算预览、采用/撤销、签名凭证、沿途建议",
                    "依赖 `condition`/`content`/\n`map`/`validator`/\n`planning` 与凭证表；\n`no-store`、认证、20/min、单并发",
                ],
                [
                    "`planning`",
                    "`service.ts`\n`store.ts`\n`routes.ts`",
                    "`/api/planning`\n`/api/journeys`",
                    "当前旅行/草稿、旅行分组、当前条件指针、新旅行 CAS 切换、消息追加、已保存旅行列表",
                    "依赖 `condition` 与\n`tripplan` 列表读取；\n`planning -> tripplan` 存在读取依赖",
                ],
                [
                    "`tripplan`",
                    "`service.ts`\n`routes.ts`",
                    "`/api/trips`",
                    "保存/读取/列表、保存前独立校验、内容哈希幂等、乐观锁、旅行归组、在线路线刷新、选择与离线快照",
                    "依赖 `condition`、`content`、\n`map`、`planner`、\n`validator`、`auth`、\n`planning`；读取 `no-store`",
                ],
                [
                    "`validator`",
                    "`service.ts`",
                    "无独立路由\n被 planner/tripplan 调用",
                    "对完整行程重算硬约束与不确定性，输出 violations/uncertainties/verdict/metrics",
                    "叶子模块；只依赖共享类型与\n`route-stops`，不依赖 planner/map",
                ],
            ],
            widths=[2.1, 4.0, 2.9, 3.9, 3.3],
            font_size=7.8,
        ),
        _callout(
            "deep",
            "真实双向边界",
            [
                "`auth` 与 `experience` 在访问控制上互相引用模块文件：`auth/service.ts`、`middleware.ts` 调 `experience/access.ts`，`experience/routes.ts` 用 `auth/middleware.ts`；这不是完全单向无环结构。",
                "`planning/routes.ts` 为 `/api/journeys` 调 `tripplan/listJourneys`，而 `tripplan` 依赖 `planning/store`，形成局部双向边界。`planner -> validator` 为单向，`validator` 不反向依赖 planner；`map` 不认识 planner。",
            ],
        ),
        ("h2", "3.3 总体架构与四端运行形态"),
        (
            "p",
            "四端围绕同一份账号与行程数据协作：服务端掌握条件、版本、发现和社区；Web 主导商与保存；Windows 只负责连接、代理和产品窗口；Android 负责读取、缓存、现场执行和讲解。任一端的网络或外部能力失败，都不能伪造另一端的已保存状态。",
        ),
        _table(
            "四端部署形态、连接方式与降级边界",
            ["端/部署单元", "技术栈", "连接方式", "持久化/状态", "降级与边界"],
            [
                [
                    "服务端",
                    "Node 22 + Express 4 + better-sqlite3",
                    "端口 3000；开发默认 `0.0.0.0`，生产默认 `127.0.0.1`",
                    "SQLite 24 表、媒体目录、进程内短期缓存",
                    "模型失败回规则引擎；地图失败回本地估算；非法 `MAP_PROVIDER` 启动即失败",
                ],
                [
                    "Web",
                    "React 18 + Vite 5 + MUI 5",
                    "浏览器经 `/api` 访问服务；Vite 代理到 3000",
                    "`localStorage` token/主题/字号；`sessionStorage` 草稿",
                    "网络失败保留已保存版本；不存业务 SQLite；不静默重发不确定写入",
                ],
                [
                    "Windows Desktop",
                    "Electron 45 + NSIS",
                    "本地回环代理（随机端口）转发到上游服务",
                    "`connection.json` + 按服务 URL 分区的 Electron session",
                    "上游失败返回统一 503；写盘失败保留旧窗口；无独立业务数据库",
                ],
                [
                    "Android",
                    "Kotlin + Room + Retrofit/OkHttp + 高德 SDK",
                    "局域网根地址直连；Bearer token；禁止重定向",
                    "Room v3 三表 + `askway_prefs`",
                    "高德/定位/音频失败分别降级；只对已缓存且核验过的资料承诺部分离线",
                ],
            ],
            widths=[2.2, 3.3, 3.7, 3.5, 3.5],
            font_size=8.2,
        ),
        ("figure_band", ["fig3_1_modules", "fig3_2_architecture"]),
        ("h2", "3.4 数据持久化：24 张 SQLite 表、3 张 Room 表与地图几何边界"),
        (
            "p",
            "服务端 SQLite 固定 24 张表：`schema.sql` 13 张核心规划/行程表，`experience-migration.ts` 11 张发现/社区/治理表。Android Room v3 固定 3 张表，只保存执行快照、执行版本选择和逐修订进度。高德路线几何与供应商字段不写入任何一端的业务库。",
        ),
        ("h3", "3.4.1 24 张 SQLite 表总览"),
        _table(
            "SQLite 24 张表清单",
            ["#", "域", "表名", "作用", "主要外键/关联"],
            overview_rows,
            widths=[0.8, 1.1, 3.2, 6.3, 4.8],
            font_size=8.1,
        ),
        ("h3", "3.4.2 核心规划与行程域 13 表字段字典"),
        (
            "p",
            "核心域覆盖账号、条件、旅行分组、对话、景点与讲解、不可变版本、调整凭证、保存回执和迁移登记。SQLite 仅做类型亲和性校验；未写 `NOT NULL` 的字段允许 `NULL`，JSON 字段结构由 TypeScript/Zod 业务层校验。",
        ),
        *core_blocks,
        ("h3", "3.4.3 发现、社区与治理域 11 表字段字典"),
        (
            "p",
            "体验域覆盖账号角色与限制、编辑精选、收藏、帖子、评论、点赞、媒体、举报、审计和应用幂等。文章 `stops`、收藏 `target_id` 与举报 `target_id` 属于逻辑关联，不建物理外键。",
        ),
        *exp_blocks,
        ("h3", "3.4.4 Android Room v3、SharedPreferences 与本地作用域"),
        (
            "p",
            "Room `askway_progress.db` 固定版本 3，只保存执行进度、自有快照和版本选择。迁移链为：v1→v2 把无可靠归属的旧进度迁入不可达作用域 `legacy-unscoped` 并新建 `owned_snapshots`/`trip_state`；v2→v3 给 `exec_progress` 增加 `completed INTEGER NOT NULL DEFAULT 0`。",
        ),
        *room_blocks,
        _table(
            "SharedPreferences `askway_prefs` 键与作用",
            ["键", "类型", "事实"],
            [[f"`{key}`", dtype, fact] for key, dtype, fact in SHARED_PREF_KEYS],
            widths=[5.3, 2.0, 8.9],
            font_size=8.5,
        ),
        _bullets(
            [
                "**会话切换**：`AppPrefs.setServer`、`beginAuthentication`、`installSession`、`clearSession` 会推进 `RequestGeneration.epoch`；旧请求晚到也不能写入新账号作用域。",
                "**Web 本地键**：`localStorage['askway.token']`、`askway.appearance`、`askway.font-size`；`sessionStorage['askway.planning.input.<userId>']` 与 `askway.community.draft.<userId>` 按用户隔离草稿。",
                "**Desktop 本地键**：`%APPDATA%/AskWayDesktop/connection.json` 保存 `{serviceUrl,port}`；`sessions/` 存分区会话，日志、崩溃和临时文件分目录；没有业务表。",
            ]
        ),
        ("h3", "3.4.5 高德几何不落库与自有快照规则"),
        _callout(
            "rust",
            "数据边界",
            [
                "高德路线几何、POI 载荷、供应商实时路线与派生字段只在内存、当次响应或短期缓存中使用，不写入 SQLite、Media 目录或 Room。",
                "`TRIP_VERSION.journey_snapshot` 只保存自有资料估算、用户选择、校验结果和警告；`owned_snapshots.payload` 只接受白名单 schema 1–4，不包含供应商几何或上下文。",
                "在线刷新 `/api/trips/:id?refreshRoute=true` 只返回 `onlineJourney` 与 `onlineStatus`，不修改已保存版本；失败时保留保存基准，不伪造路线。",
                "库外起终点只允许在线预览；跨端保存要求映射到自有景点库。未知开放、费用、携宠或坐标参考状态必须保留为不确定性，不能变为“免费”或“已核验”。",
            ],
        ),
        ("figure_band", ["fig3_3_er_core", "fig3_4_er_experience"]),
        ("h2", "3.5 部署拓扑、Electron 本地代理与 Caddy + HOST"),
        (
            "p",
            "0.5.0 保持单机与局域网可直接运行，同时补齐受控反代入口。开发环境服务端默认监听 `0.0.0.0:3000`；生产环境默认只监听 `127.0.0.1`，由同机 Caddy 对外提供入口。Windows 客户端只在本地回环启动代理，不复制业务后端。",
        ),
        _table(
            "运行拓扑与代理边界",
            ["场景", "监听/入口", "代理与安全边界", "已验证", "未验证"],
            [
                [
                    "本机开发",
                    "`HOST=0.0.0.0`、`PORT=3000`；Web Vite 5173",
                    "CORS 默认 `http://localhost:5173`；`TRUSTED_PROXY_IPS` 默认为空",
                    "Server 477/477、469/469；Web 构建与回归",
                    "真实公网暴露",
                ],
                [
                    "局域网试用",
                    "服务电脑局域网 IPv4:3000；Android/Desktop 填写同一地址",
                    "Bearer token + 归属校验；HTTP 仅限可信局域网课程试用",
                    "MuMu 跨端 V2/V3、离线缓存、音频与审核链路",
                    "物理手机与现场网络",
                ],
                [
                    "Windows 本地代理",
                    "`127.0.0.1` 随机端口（`listen(0)`）→ 上游服务",
                    "秘密 cookie、HttpOnly + SameSite=Strict；剥离请求 cookie/origin/referer 与响应 hop headers；按服务 URL 分区",
                    "Desktop 6/6、Electron 14×3、写盘失败原子切换",
                    "干净 Windows 与 OS DPI 会话",
                ],
                [
                    "生产反向代理",
                    "Caddy v2.11.9 → `127.0.0.1:3000`；`HOST=127.0.0.1`",
                    "只信任明确 `TRUSTED_PROXY_IPS`；禁止通配符/特殊网段；限流身份使用真实客户端源",
                    "本机真实 HTTP 多客户端 8/8；非回环直连不可达",
                    "公网 DNS/TLS、独立云主机、多进程共享限流",
                ],
            ],
            widths=[2.2, 3.4, 4.9, 3.2, 2.5],
            font_size=8.2,
        ),
        _bullets(
            [
                "**Electron 地址校验**：`normalizeServiceUrl` 只接受 `http/https` 的 origin，拒绝账号信息、路径、查询、片段、`0.0.0.0`、`[::]` 与末尾点。",
                "**Electron 切服原子性**：确认切换后先写 `connection.json.next` 再重命名；写盘失败保留旧服务和旧窗口。切换时销毁旧产品窗口、更新代理目标、再打开新窗口。",
                "**Electron 安全基线**：所有窗口 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`；禁止 webview 附加；外链仅 HTTP(S) 且需确认。",
                "**Caddy 限流防伪**：8 项本机验收验证多客户端额度隔离、伪造 `X-Forwarded-For`/`X-Real-IP`/`Forwarded` 仍被限、429 含正数 `Retry-After`、`/auth/me` 独立额度，以及非可信源直连无法改变限流身份。",
                "**HOST 生产默认值**：生产缺省绑定 `127.0.0.1`，开发继续 `0.0.0.0`；部署样例显式写 `HOST=127.0.0.1`，本机 5 个非回环 IPv4 地址均不可直连后端。",
            ]
        ),
        ("h2", "3.6 统一响应、鉴权、限流、单并发与错误码"),
        (
            "p",
            "所有 HTTP 接口返回统一包裹 `{code, data, message}`，并带 `X-Request-Id`。成功 `code=0`；规划业务码 3001/3002/3003 以 HTTP 200 返回同一行程载荷与调整建议，不伪装为 5xx。错误堆栈只写服务端日志，不回传客户端。",
        ),
        _table(
            "统一业务错误码与默认 HTTP 状态",
            ["业务码", "HTTP 默认", "含义", "处理约定"],
            [
                ["`0`", "200", "成功", "`code/message/data`"],
                ["`1001`", "400", "参数校验失败", "返回具体字段或请求体错误"],
                ["`1002`", "401", "未登录/会话失效", "客户端重新登录"],
                ["`1003`", "403", "越权访问/账号受限", "拒绝访问，不泄露资源内容"],
                ["`1004`", "404", "资源不存在", "统一 404 兜底"],
                ["`1005`", "429", "限流", "携带 `Retry-After`"],
                ["`2001`", "200", "条件缺失", "返回 `ConditionView` 缺项"],
                ["`2002`", "200", "条件冲突", "返回冲突字段与原因"],
                ["`3001`", "200", "无可行行程", "返回解释与至少一条调整建议"],
                ["`3002`", "200", "求解超时且无候选", "允许重试或调整"],
                ["`3003`", "200", "求解超时但有候选", "标注未找到更优解并返回候选"],
                ["`4001`", "409", "版本冲突/凭证失效", "`data.reason` 标明需刷新或重新生成"],
                ["`5000`", "500/503", "服务器内部错误或上游代理不可用", "不返回堆栈；桌面代理断线返回 503"],
                ["`5001`", "200/降级", "高德接口失败", "保留业务内容，标明降级来源"],
                ["`5002`", "200/降级", "模型不可用", "回退规则引擎并标注来源"],
            ],
            widths=[1.6, 1.8, 4.2, 8.6],
            font_size=8.6,
        ),
        _table(
            "鉴权、限流与单账号单并发约束",
            ["范围", "限流/并发", "关键实现"],
            [
                ["注册/登录", "`AUTH_RATE_MAX` 默认 30/min", "scrypt 16 字节盐 + 64 字节哈希；恒定时间比较；限额键优先 `userId` 否则 IP"],
                ["`/api/auth/me`", "`AUTH_ME_RATE_MAX` 默认 120/min", "独立认证预算；无效 token 也计数"],
                ["对话/字段编辑", "30/min + 单账号单并发", "`withOperationLimit(userId)`；条件 CAS 防覆盖"],
                ["规划生成/重算/建议/采用/撤销", "20/min + 单账号单并发；`no-store`", "计划/建议票据 15 min；采用/撤销幂等回放"],
                ["行程保存", "单账号单并发；`no-store`", "保存/复核票据；`TRIP_SAVE_RECEIPT`；乐观锁"],
                ["行程读取", "30/min；`no-store`", "归属校验；`refreshRoute=true` 只读在线参考"],
                ["地图查询", "60/min；geocode/poi 单并发", "路线查询单账号最多 3 段并发；短期缓存遵循授权"],
                ["精选应用", "单账号单并发", "`DISCOVER_APPLICATION` 请求哈希幂等"],
                ["社区发帖/评论/举报", "20/h、60/h、30/h", "发帖/评论先审后发；举报对 PUBLISHED 目标"],
                ["媒体上传", "30/h；独立 6 MiB JSON 解析", "单图 ≤4 MiB、单账号 ≤100 MiB；服务端实际结构校验"],
                ["管理接口", "每请求 `assertAdmin`", "文章 `expectedVersion`；帖子/评论 `expectedUpdatedAt` CAS；写 `CONTENT_AUDIT`"],
            ],
            widths=[3.8, 4.2, 8.2],
            font_size=8.3,
        ),
        _bullets(
            [
                "**JWT 与密钥**：HS256，默认 7 天；生产环境若 `JWT_SECRET` 仍为开发默认值或少于 32 字节，配置加载直接失败。模型与高德 Key 只在服务端环境变量，不下发客户端。",
                "**管理员边界**：`ACCOUNT_ACCESS` 不随注册自动写入；管理员由运维脚本 `set-admin.mjs` 设置；前端隐藏管理按钮不等于授权，后端每请求 `assertAdmin`。",
                "**代理信任**：`TRUSTED_PROXY_IPS` 只接受明确 IP/CIDR，拒绝 `*`、特殊网段别名和 `/0`；为空时忽略 `X-Forwarded-For`，避免客户端自选限流身份。",
            ]
        ),
    ]


CHAPTER_3 = {
    "h1": "第 3 章 概要设计",
    "intro": "第 3 章说明 0.5.0 的模块边界、数据字典、部署拓扑和安全约束。核心结论是：服务端保持模块化单体，SQLite 固定 24 表，Android Room 固定 3 表，地图几何不落库，换来的代价是跨端必须显式处理版本、凭证和作用域。",
    "blocks": _build_chapter_3_blocks(),
}


# ---------------------------------------------------------------------------
# 第 4 章 详细设计与验证
# ---------------------------------------------------------------------------

CHAPTER_4 = {
    "h1": "第 4 章 详细设计与验证",
    "intro": "第 4 章按账号连接、商讨规划、版本执行、发现社区四条主线说明实现细节，并以 14 张实测截图和分层证据矩阵核对边界。所有结论都以代码行为或可复核记录为依据，不用界面截图替代真机、现场或安全验收。",
    "blocks": [
        ("h2", "4.1 账号认证、权限控制与多端连接"),
        (
            "p",
            "账号与连接边界以“服务 origin + 用户 ID”为唯一作用域。服务端每次请求复核账号状态，Android 用 `scopeKey` 隔离本地库，Windows 按服务 URL 建立独立 Electron partition。不同服务或账号之间不共享登录态、草稿和本地行程。",
        ),
        ("h3", "4.1.1 服务端认证、会话与归属校验"),
        _bullets(
            [
                "**口令与会话**：注册时生成 `U-<uuid>`、16 字节随机盐与 scrypt 64 字节哈希；登录使用恒定时间比较；JWT 为 HS256，默认有效期 604800 s（7 天）。",
                "**生产密钥门禁**：生产环境若 `JWT_SECRET` 仍为开发默认值或少于 32 字节，配置加载直接失败，避免可伪造共享密钥。",
                "**逐请求复核**：`requireAuth` 验签后调用 `requireActiveAccount`，账号不存在或受限时分别返回 1002/1003；内容浏览用 `optionalAuth`，无 token 不阻断。",
                "**归属与管理员**：`ensureOwnership` 校验资源 `userId`；管理接口每请求 `assertAdmin`，管理员只能由 `set-admin.mjs` 设置。",
                "**Android 会话连续性**：`AppPrefs.session()` 要求 `session_origin == base_url`；同服务同账号非注册可续登录，否则清旧会话并推进代次。",
            ]
        ),
        ("h3", "4.1.2 Windows 连接、本地代理与切服"),
        (
            "p",
            "Windows 客户端不创建独立业务数据库，也不把 Node 后端打包进客户端。它把连接设置、健康检查、本地回环代理和服务分区会话组合成受控外壳：用户输入服务地址后，主进程先规范化并请求 `/api/health`，成功后原子写入 `connection.json`，再由本地代理转发 `/api/*` 到远端服务。",
        ),
        _bullets(
            [
                "**地址规范化**：`normalizeServiceUrl` 只保留 `http/https` 的 origin，拒绝账号信息、路径、查询、片段、`0.0.0.0`、`[::]` 和末尾点。",
                "**本地代理保护**：代理监听 `127.0.0.1` 随机端口（`listen(0)`）；产品页设置 32 字节十六进制 `askway-desktop` 秘密 cookie（HttpOnly、SameSite=Strict）；所有 `/api` 请求必须携带该 cookie，转发时剥离 cookie、origin、referer 等 hop headers。",
                "**服务分区**：`servicePartition` 使用 `persist:service-` + 服务 URL SHA-256 前 32 位，不同服务电脑的登录缓存和 localStorage 不互通。",
                "**切服原子性**：确认切换后先写 `connection.json.next` 再重命名；写盘失败保留旧服务与旧窗口；成功后销毁旧窗口、更新代理目标、再打开产品窗口。",
                "**渲染器隔离**：所有 BrowserWindow 设置 `contextIsolation=true`、`nodeIntegration=false`、`sandbox=true`，并通过 `contextBridge` 暴露最小 IPC API。",
            ]
        ),
        ("h3", "4.1.3 Android 账号切换与迟到响应隔离"),
        (
            "p",
            "Android 用 `SessionScope.of(origin, userId)` 生成 `scopeKey = SHA-256(origin + \"\\0\" + userId)`，并把 token、账号、服务地址和会话来源写入 `askway_prefs`。切换服务或账号时，`beginAuthentication`/`setServer`/`clearSession` 推进 `RequestGeneration.epoch`，清空旧 token、阅读指针、`TripSession` 和沿途提醒会话；旧请求即使晚到也不能写入新作用域。",
        ),
        ("h3", "4.1.4 界面实测"),
        (
            "p",
            "图 4-1 与图 4-2 给出认证与连接类图/序列图。截图 4-1 验证 Windows 连接页的地址输入、检查连接和局域网说明；截图 4-2 验证当前 0.5.0 安装版在同版本覆盖后仍保留深色/大字偏好、账号身份和连接说明。",
        ),
        ("screenshots", "4.1"),
        ("figure_band", ["fig4_1_class_auth", "fig4_2_seq_auth"]),
        ("h2", "4.2 商讨规划、路线编辑与硬约束校验"),
        (
            "p",
            "规划主线把“理解”和“校验”分开：模型与规则把自然语言转为条件；服务端独立 `validator` 重算硬约束；重算预览只给差异，只有采用或保存才改写条件与版本。这样模型误解、旧页面提交或网络重试都不会直接变成已保存行程。",
        ),
        ("h3", "4.2.1 对话、条件状态与路线点编辑"),
        _bullets(
            [
                "**抽取与融合**：`dialog/extractor.ts` 先用规则引擎解析日期、时间、时长、人数、预算、步行上限、交通方式和地点，再在模型可用时调用 `ModelService.extractWithMeta`；规则覆盖同名字段，模型失败或无 Key 时只用规则。",
                "**地点意图**：`intent-edits.ts` 按子句顺序处理必去、不去、取消、清空、替换；无法匹配的原文进入 `unresolvedPlaces` 并触发追问，不臆造景点。",
                "**状态机**：条件集 `status` 只有 `DRAFT/CONFIRMED`，字段状态为 `MISSING/PENDING/CONFIRMED/CONFLICT`；`confirmPreference` 在缺失/冲突时分别返回 2001/2002，修改已确认条件后恢复待确认并让旧候选失效。",
                "**路线点**：`routeStops` 允许 2–7 个有序锚点（起点、最多 5 个途经点、终点）；`stayMinutes` 为 0–1440 整数，0 表示仅经过；`LIBRARY` 点必须携带有效 `attractionId` 且坐标与目录一致，库外点不得携带 `attractionId`。",
                "**途经模式**：`MANUAL/AUTO/MIXED` 三种模式；自动建议只作为只读侧路，经预览、比较后才由用户采用，不自动改方案。",
            ]
        ),
        ("h3", "4.2.2 候选、排序与独立校验"),
        (
            "p",
            "`filterCandidates` 排除不去与不符合目录条件的景点；`order` 在 5 s 共同截止时间内做有界候选排序与回溯，经 `MapProvider` 查询路段；`validator.validate` 独立重算时长、费用、步行、必去/不去、允许方式、路线连贯性和景点事实，不信任中间指标。",
        ),
        _bullets(
            [
                "**硬失败**：路线不完整/断连/端点或途经顺序错误、必去缺失、不去命中、超时、超预算、超步行、跨日、交通方式不允许、巴士不可达、景点事实不一致、闭馆/开放窗口外、禁宠等均进入 `violations`。",
                "**不确定性**：开放未知、费用未知、公交票价未知、路线估算、景点未核验、携宠未知、坐标仅参考进入 `uncertainties`，不能当免费或已核验。",
                "**判定与业务码**：有硬失败为 `INFEASIBLE`（3001）；无硬失败但有不确定性为 `ESTIMATED`；否则 `FEASIBLE`。超时无候选 3002，超时有候选 3003，均以 HTTP 200 返回可读载荷。",
                "**费用口径**：本地估算巴士段按 20 元/人一日票计一次并标注不确定；高德实际票价未知时不计入且提示“不代表免费”。",
            ]
        ),
        ("h3", "4.2.3 比较、采用、撤销与保存复核"),
        (
            "p",
            "生成成功后签 15 分钟 `planReceipt`；`recompute` 读取凭证，规范化 add/remove/replace 或 route selection，只返回 before/after 预览与 `proposalToken`，不写当前条件。`adoptItinerary` 校验 token、条件键与建议选择，事务提交条件并写 `PLAN_ADOPTION`，返回 `undoToken`；`undoRecomputeItinerary` 写 `PLAN_UNDO` 恢复。重复采用/撤销按 token 哈希重放，防丢响应导致重复变更。",
        ),
        _bullets(
            [
                "**条件变更保护**：生成、重算、采用、撤销和保存都会重新比对条件键/方案键；期间条件变化返回 4001，要求刷新后重新生成。",
                "**保存复核**：若在线路线、时间或费用与展示方案不一致，保存返回 `REVIEW_REQUIRED`，附刷新方案、变化项和 5 分钟 `reviewToken`；只有确认复核后才写版本。",
                "**前端状态**：Web `AppContext` 使用请求代次与取消信号，避免迟到响应覆盖新编辑；规划入口 `Cache-Control: no-store`，不缓存签名票据与方案。",
            ]
        ),
        ("h3", "4.2.4 界面实测"),
        (
            "p",
            "截图 4-3 展示 Web 1366px 规划工作台的条件、本地地图与时间轴；截图 4-4 展示窄屏深色大字号下的条件卡与底部导航；截图 4-5 展示 Android 路线点预览、顺序调整与 0–1440 分钟停留编辑。地图与提示均按本地估算/待核实状态展示，不伪装为真实高德在线结果。",
        ),
        ("screenshots", "4.2"),
        ("figure_band", ["fig4_3_class_planning", "fig4_4_seq_planning"]),
        ("h2", "4.3 行程版本保存、跨端同步与现场导览"),
        (
            "p",
            "保存版本与在线查询是两个对象：`TRIP_VERSION` 只保存用户确认的选择、自有估算与核验状态；在线刷新以 `onlineJourney` 单独返回，失败时保留执行基准。Android 执行进度按服务和账号作用域、按修订分别保存，不用新版本静默覆盖旧进度。",
        ),
        ("h3", "4.3.1 保存凭证、幂等与复核流程"),
        _numbers(
            [
                "读取当前已确认条件并校验 `planReceipt` 或 `reviewToken`；校验客户端活动顺序、景点、路段方式和终点段方式与凭证一致。",
                "对 token 做 SHA-256 查询 `TRIP_SAVE_RECEIPT`；已提交且仍为最新版本时直接返回同一版本，`created=false`，不重复创建。",
                "用自有目录重建起点、终点、完整活动与路段；在线查询有界 5 s；`validator` 完整校验；若与展示方案有差异或校验失败，返回 `REVIEW_REQUIRED`，不写版本。",
                "复核通过后在事务内确认当前旅行，按“序号+景点+路段方式+终点方式+已确认条件”计算内容哈希；同内容幂等返回既有版本，`expectedVersionNo` 不匹配返回 4001。",
                "新版本号按账号全局递增，插入 `TRIP_VERSION`（`status='CONFIRMED'`）与 `TRIP_ACTIVITY`，并写 `TRIP_SAVE_RECEIPT`；摘要记录时长、费用、步行、点数、交通方式、时区与快照类型。",
            ]
        ),
        (
            "p",
            "`journey_snapshot` 只保存自有估算、用户选择、校验与警告；在线路段存在时另存一份自有估算轨，在线失败则标记 `ownedSelectionOnly`，保留选择与顺序、交通信息待查询，不伪造路线。写入失败保留旧版本；未知结果依赖保存回执与幂等重试确认。",
        ),
        ("h3", "4.3.2 跨端读取、在线刷新与逐修订进度"),
        _bullets(
            [
                "**同源读取**：Web、Desktop 与 Android 登录同服务同账号后读取同一 `TRIP_VERSION`；`GET /api/trips/latest` 与 `/api/trips/:id` 均校验归属并返回 `no-store`。",
                "**在线参考分离**：`refreshRoute=true` 以保存的不可变选择重新查询并返回 `onlineJourney`、`onlineStatus` 与差异，不修改已保存版本；失败时只标 `unavailable`。",
                "**Android 快照合并**：`TripRepository` 把版本/活动与本地景点、讲解资料合并为 `TripSnapshot`，资料读取失败时保留已下载旧资料并给出 `contentWarnings`。",
                "**Room v3 三表**：`exec_progress` 以 `(scopeKey, versionId, activityId)` 为主键，逐修订保存到达/播放/冷却/完成；`owned_snapshots` 存白名单自有快照；`trip_state` 存执行版本与最新缓存指向。",
                "**版本选择**：查询到新版本时只提示，由用户选择继续旧执行版或切换新版；`TripCacheRepository` 校验 `snapshot.userId == scope.userId`，拒绝混用和迟到覆盖。",
            ]
        ),
        ("h3", "4.3.3 前台定位、到点讲解与音频"),
        _bullets(
            [
                "**前台定位门**：`ForegroundLocationController` 仅在行程页可见时定位；`fresh()` 默认要求 30 s 内位置，精确定点要求授权且精度 ≤50 m；页面进入后台即停止自动定位与自动讲解。",
                "**触发规则**：`TriggerEngine` 优先使用景点 `triggerRadius`，缺省 300 m；同一最近景点需连续 3 次有效命中，10 分钟冷却，过滤已播项，相邻景点切换重置计数。",
                "**手动兜底**：定位权限拒绝、位置粗略/陈旧或地图初始化失败时，仍可手动标记到达、选择讲解和播放；不伪造定位结果。",
                "**预置音频**：`AudioPlayer` 优先读取 `assets/audio/<attractionId>.mp3` 及其 `.sha256`，同时校验讲解文本哈希与音频哈希；缺失或校验失败时尝试 Android 中文 TTS。",
                "**播放状态**：`PlaybackSequence` 用 generation 忽略暂停/切站后的迟到回调；只有实际开始播放才写 `played/playedAt/cooldownUntil`，失败或取消保持可重试。",
                "**地图降级**：`RouteMapHost` 默认不加载高德在线 SDK（`online_map_consent=false`）；初始化失败、无 Key 或无网时切 `SimpleMapView` 自绘示意；外部导航由高德实时查询，不改变保存基准。",
            ]
        ),
        ("h3", "4.3.4 界面实测"),
        (
            "p",
            "截图 4-6 展示 Web 读取 App 保存的 V3：三点顺序、20/40/30 分钟停留与“3 个路线点 / 0 项额外游览”计数一致；该图地图为本地自绘/离线估算，不是高德在线。截图 4-7 至 4-10 展示 Android 的当前修订、历史修订计数、预置音频播放与 3 个路线点现场游览。",
        ),
        ("screenshots", "4.3"),
        ("figure_band", ["fig4_5_class_execution", "fig4_6_seq_execution"]),
        ("h2", "4.4 发现精选、社区互动与内容治理"),
        (
            "p",
            "发现、社区与管理共享一套内容治理边界：发现文章只读公开 `PUBLISHED`，社区内容先审后发，媒体在写入磁盘前完成真实结构校验与去元数据，管理员操作逐请求鉴权并用时间戳/版本乐观锁防并发覆盖。",
        ),
        ("h3", "4.4.1 发现精选与结构化应用"),
        _bullets(
            [
                "**内容与来源**：服务端在相关景点存在时种入三篇 `PUBLISHED` 珠海精选（`INSERT OR IGNORE` 不覆盖人工编辑）；文章带 `source_refs`（至少 1 条 HTTP(S)）、主题、封面键和 2–7 个结构化地点，DTO 始终返回 `verificationStatus='UNVERIFIED'`。",
                "**浏览与收藏**：发现列表支持关键词、主题、收藏筛选；匿名可读，收藏与“我的”需登录。",
                "**明确应用**：`POST /api/discover/:id/apply` 先校验文章可见性，事务内读取当前条件并用 `expectedPrefId/expectedUpdatedAt` CAS，校验 2–7 点和 0–1440 停留后只更新 `routeStops`、`mustVisit=[]`、`waypointMode='MANUAL'`，**不自动生成或保存**。",
                "**幂等**：带 `clientRequestId` 时写 `DISCOVER_APPLICATION`；同一请求号对应不同请求哈希返回 4001，重复请求返回既有结果。",
            ]
        ),
        ("h3", "4.4.2 社区内容、互动与草稿恢复"),
        _bullets(
            [
                "**帖子与审核**：支持 `STORY` 图文游记与 `QUESTION` 问答；新建和编辑都回 `PENDING`；`clientRequestId` 唯一约束提供发布幂等；作者可查看自己的待审/驳回内容，其他用户只见 `PUBLISHED`。",
                "**评论与互动**：评论/单层回复同样先审后发；编辑评论回 `PENDING`，删除为软删 `DELETED`；仅 `PUBLISHED` 帖子可点赞/收藏/举报；本人可编辑、删除自己的内容。",
                "**举报去重**：同一用户对同一目标已有 `OPEN` 举报时复用，不重复插入；管理员处置写入 `resolution`。",
                "**草稿与分享**：Android `ContentDraftSession` 按 owner 保存草稿并经 `SavedStateHandle` 恢复，提交结果不确定时不自动重发；Web/Android 分享先由用户选择公开字段，默认不包含私有起终点、日期、预算、同行、轨迹或 token。",
            ]
        ),
        ("h3", "4.4.3 媒体净化、受控访问与审核治理"),
        _bullets(
            [
                "**媒体限制**：每帖最多 6 张、单图 ≤4 MiB、单账号累计 ≤100 MiB；仅接受 JPEG/PNG/WebP，且 MIME 必须与实际结构一致。",
                "**结构校验与去元数据**：PNG 校验 CRC/IHDR/IEND 并拒绝动画；JPEG 重建时仅保留方向 EXIF；WebP 校验 RIFF/VP8X/VP8/VP8L 并去 EXIF（保留方向）；数据库只存服务端生成的 `<id>.<ext>` 元数据，文件落 `MEDIA_PATH`。",
                "**受控读取**：公开帖子图片可匿名读取；待审/未关联图片仅作者或管理员可读；路径必须位于 `mediaRoot`；响应设置 `nosniff` 与 `private, no-store`。",
                "**审核边界**：管理接口每请求 `assertAdmin`；文章保存用 `expectedVersion` CAS；帖子/评论审核用 `expectedUpdatedAt` CAS；举报处置和账号限制写 `CONTENT_AUDIT`；管理员不能限制自己或其他管理员。",
                "**账号限制即时生效**：`requireActiveAccount` 每次请求读取 `ACCOUNT_ACCESS`，受限账号的既有 token 下一次请求即返回 1003。",
            ]
        ),
        ("h3", "4.4.4 界面实测"),
        (
            "p",
            "截图 4-11 展示 Web 发现首页的三篇珠海编辑精选、原创封面与“开放/收费/入口仍需核验”提示；截图 4-12 展示深色管理页的总览计数、分类标签和版本列表；截图 4-13 展示 Android 应用精选前的替换范围确认；截图 4-14 是跨账号公开图片验收，账号 B 能看到账号 A 发布后的公开内容，图片与正文均为合成测试资料。",
        ),
        ("screenshots", "4.4"),
        ("figure_band", ["fig4_7_class_experience", "fig4_8_seq_experience"]),
        ("h2", "4.5 分层测试、验收证据矩阵与未验收边界"),
        (
            "p",
            "截至 2026-12-14，可引用的验证结果来自三套独立口径：PR #12 CI、2026-12-12 发布加固复验和 2026-11-29/30 产品体验基线。它们覆盖的执行环境、代码快照和候选包不同，以下逐层列出精确结果与不可外推边界。",
        ),
        ("h3", "4.5.1 分层验证结果"),
        _table(
            "分层测试与验收证据（2026-12-14）",
            ["层级/范围", "执行环境/证据", "精确结果", "结论边界"],
            [
                [
                    "PR #12 CI · Server",
                    "Windows GitHub Actions；Node 22.22.2；run `49116595700`；提交 `68e5615`",
                    "`npm ci` → `npm run build` → `npm test -- --test-concurrency=2`；**477/477 通过，0 失败**",
                    "隔离 SQLite/HTTP；不代表真实收费 API 或真机",
                ],
                [
                    "PR #12 CI · Web/Desktop",
                    "同一 CI run；`Web and desktop` job",
                    "Web 14 个测试文件 **380/380**，构建成功；Desktop `connection.test.cjs` **6/6**",
                    "Desktop 6 项只覆盖连接/代理，不等于 Electron 窗口或系统安装",
                ],
                [
                    "PR #12 CI · Android",
                    "同一 CI run；JDK 21、Python 3.12、SDK 34",
                    "静态 **45 个 XML** 通过；Gradle `BUILD SUCCESSFUL`；CI 日志不打印逐测试数；项目 004/005 证据为 **504 tests / 60 suites**",
                    "CI 不打包 APK、不跑真机；504 与独立 JVM 524 有重叠",
                ],
                [
                    "发布加固 · Server",
                    "2026-12-11/12 本机；现有依赖；含 `HOST` 监听默认值回归",
                    "**469/469 通过**；新增结构化条件提示注入与媒体删除事务失败回归",
                    "与 477、456 执行范围不同，不能相加或混写",
                ],
                [
                    "发布加固 · Web + Chromium",
                    "2026-12-12；TypeScript/构建通过；headless Chromium",
                    "Web 状态 52 + UI 36 + 社区 33 + 排版 7 = **128/128**；Chromium **119/119 通过，0 页面错误**（5 宽度 × 深浅主题 × 标准/大字号 × 5 主页面）",
                    "浏览器模拟不等同于物理设备与现场网络",
                ],
                [
                    "发布加固 · Electron",
                    "2026-12-12；可见 Electron 窗口；1450×900 / 980×700 / 860×620",
                    "**14 项 × 100%/125%/150% 设备比例均通过**；无横向溢出；切服会话隔离与断线提示通过",
                    "比例由 Electron 参数模拟，未修改 Windows 系统 DPI",
                ],
                [
                    "发布加固 · Windows 安装器",
                    "当前候选 `AskWay-0.5.0-Windows-x64-Setup.exe`：121,755,950 bytes；SHA-256 前缀 `cb062c7d…`；Authenticode `NotSigned`",
                    "当前用户真实安装、同版覆盖升级（退出码 0）、**11 项流程/0 页面错误**、正常卸载；默认 `%APPDATA%` 137 文件哈希保持不变",
                    "已有 Windows 用户配置；干净 Windows、OS DPI、代码签名未验",
                ],
                [
                    "发布加固 · Caddy",
                    "2026-12-12；Caddy v2.11.9 Windows amd64；生产入口 `HOST=127.0.0.1`；`TRUSTED_PROXY_IPS=127.0.0.1`",
                    "本机真实 HTTP 反代 **8/8**：多客户端限流隔离、伪造转发头无效、429 `Retry-After`、`/auth/me` 独立额度、非可信直连不可改限流身份",
                    "仅本机 HTTP；公网 DNS/TLS、独立云主机、多进程共享限流未验",
                ],
                [
                    "发布加固 · Android",
                    "2026-12-12；45 XML、纯 JVM、SQLite 合同、MuMu Android 12/API 32 x86_64",
                    "45 XML 通过；**524/524 JVM**；**7/7 迁移合同**；0.4.2→0.5.0 debug 覆盖升级保留 5 张表（Room 3 张业务表 `exec_progress`/`owned_snapshots`/`trip_state` 及 `room_master_table`/`android_metadata` 两张系统表）与账号偏好，3 份行程可见；Room v3 identity hash 一致；外接横屏 5 页面完成",
                    "软键盘 IME 高度 0 未通过；ARM release 未上真机；物理 GPS/室外未验",
                ],
                [
                    "产品体验基线 · 后端",
                    "2026-11-30；隔离 SQLite/HTTP",
                    "**456/456**（431 既有 + 20 内容 + 5 health）",
                    "历史候选证据，不能替代当前 CI 477 或加固 469",
                ],
                [
                    "产品体验基线 · Web",
                    "2026-11-30；14 组 380/380",
                    "最终功能 **380/380**；之后只删除一个重复 Accordion id，并用唯一区域专项与构建检查，**未重跑 380**",
                    "不能把后续构建检查写成 380 重跑",
                ],
                [
                    "产品体验基线 · Chromium",
                    "2026-11-29/30；隔离后端、真实 Chromium",
                    "**32 项检查、0 pageError**；覆盖注册、精选收藏/应用、生成保存、媒体审核、管理、主动分享与输入恢复",
                    "不等同于发布加固的 119 项矩阵",
                ],
                [
                    "产品体验基线 · Android",
                    "2026-11-29/30；004 实际执行，005 继承；独立 JVM",
                    "标准 **504 tests / 60 suites / 0 失败/错误/跳过**；独立 JVM **524 项**（与标准有重叠）",
                    "524 与 504 不能相加；005 只改预览布局，未重跑全部逻辑测试",
                ],
                [
                    "产品体验基线 · Electron/Windows",
                    "旧候选与旧 Windows 包（SHA-256 前缀 `4be2c5`，121,754,127 bytes）",
                    "Electron 13 项窗口检查 + 6 代理 + 2 写盘失败原子切换；旧包真实安装、五项 UI 检查、同版覆盖与正常卸载",
                    "旧包 SHA-256 前缀 `4be2c5` 与当前 SHA-256 前缀 `cb062c7d…` 不同，结果不能归给当前包",
                ],
                [
                    "交付一致性",
                    "2026-11-30 交付目录；最终校验",
                    "5 个产物 SHA、8 项 Web 文件、146 项源码文件、平台清单一致；`git diff --check` 通过",
                    "对应 11-30 产物；当前 Android 候选与发布加固另行记录",
                ],
            ],
            widths=[2.4, 3.7, 6.4, 3.7],
            font_size=8.0,
        ),
        ("h3", "4.5.2 三套口径的不可合并规则"),
        _callout(
            "deep",
            "口径规则",
            [
                "**Server**：PR #12 CI 477/477、发布加固 469/469、0.5.0 基线 456/456 分属不同范围和时点，不混写、不相加。",
                "**Android**：504 标准单测与 524 独立 JVM 有重叠，不能相加；Android CI 只跑 45 XML 与 Gradle，不打印逐测试数。",
                "**Windows**：旧包（SHA-256 前缀 `4be2c5`，121,754,127 bytes）与当前包（SHA-256 前缀 `cb062c7d…`，121,755,950 bytes）不是同一文件，安装/覆盖/卸载结果按包分别归属。",
                "**环境**：CI、Electron 可见窗口、Chromium、MuMu 模拟器、物理手机、干净 Windows、公网 Caddy 分别属于不同证据层，不能相互替代。",
            ],
        ),
        ("h3", "4.5.3 未验收边界（2026-12-14）"),
        _callout(
            "rust",
            "验收边界",
            [
                "以下边界在 2026-12-14 仍未有通过证据，不能写成已通过或已覆盖：",
            ],
        ),
        _table(
            "2026-12-14 未验收边界、影响与后续验收条件",
            ["边界", "当前事实", "不能得出的结论", "后续验收条件"],
            [
                [
                    "MuMu/Sogou 软键盘",
                    "输入框获得焦点、Sogou 报告 `mInputShown=true`，但 IME Insets 高度为 0，截图未见键盘",
                    "不能宣称键盘遮挡/主操作可达已通过",
                    "恢复 0.5.0 用户环境与可用输入法后复测软键盘绘制和底部操作可达性",
                ],
                [
                    "ARM release 实机",
                    "release APK 已构建、验签，含 arm64-v8a/armeabi-v7a；未在物理 ARM 手机安装",
                    "不能宣称物理机安装、升级或运行通过",
                    "在 ARM 真机安装 release 包并核验签名、启动与核心流程",
                ],
                [
                    "物理 GPS 与室外讲解",
                    "MuMu 与纯 JVM 只验证逻辑、缓存和音频链路；无物理手机室外轨迹",
                    "不能宣称真实定位精度、室外导航或到点触发通过",
                    "至少 2 部物理 Android 真机进行前台定位、防误触、音频与断网恢复验收",
                ],
                [
                    "干净 Windows 首次安装",
                    "当前安装器只在已有 Windows 用户配置的工作区目录完成安装/同版覆盖/卸载",
                    "不能宣称干净系统安装或首次启动通过",
                    "在干净 Windows 虚拟机或物理机执行安装、启动、连接、保存与卸载",
                ],
                [
                    "Windows OS 级 DPI",
                    "Electron 14 项 × 100%/125%/150% 为渲染设备比例模拟",
                    "不能宣称 Windows 系统 100%/125%/150% DPI 会话通过",
                    "在 Windows 显示设置切换 100%/125%/150% 并重验最小窗口与溢出",
                ],
                [
                    "代码签名",
                    "Windows 安装器/应用 Authenticode 为 `NotSigned`；Android release 签名已验证",
                    "不能宣称 Windows 信任提示已消除或正式分发可用",
                    "使用受保护证书签名 Windows 安装器与程序并做时间戳校验",
                ],
                [
                    "公网 Caddy TLS/DNS",
                    "仅在本机用 Caddy v2.11.9 完成 HTTP 反代 8/8；未部署公网域名",
                    "不能宣称公网 HTTPS、DNS、防火墙或外部客户端通过",
                    "在独立或授权云主机配置 DNS/TLS、防火墙与外部客户端复验",
                ],
                [
                    "真实高德与景点事实",
                    "测试与截图使用本地估算/自绘地图；开放、票价、入口、携宠仍 `UNVERIFIED`",
                    "不能宣称真实高德路况、收费接口或现场开放/免费状态已核验",
                    "授权真实高德 Key 做专项验证；现场核对景点开放、票价、入口与携宠规则",
                ],
                [
                    "P95 性能与正式用户走查",
                    "NFR04/05 的 P95 压测、NFR06 首次使用任务走查与 10 份固定行程全量对照未见独立记录",
                    "不能宣称性能指标、易用性或完整 10 份跨端样本已达标",
                    "执行 10 并发×100 请求保存/读取、≥20 次规划 P95、首次使用走查与 10 份固定样本对照",
                ],
            ],
            widths=[2.8, 4.6, 4.2, 4.6],
            font_size=8.1,
        ),
        ("h3", "4.5.4 审计结论"),
        (
            "p",
            "可以确认的范围是：核心软件链路已实现，主要状态机、校验、凭证、幂等、作用域隔离、媒体净化、审核 CAS 和 Windows/Android 安装与升级路径有直接测试或设备证据；当前 Windows 安装器与旧包（SHA-256 前缀 `4be2c5`）的差异已单独记录。不能确认的范围是：软键盘绘制、ARM release 实机、物理 GPS/室外讲解、干净 Windows、OS DPI、代码签名、公网 Caddy TLS/DNS、真实高德路况与景点现场事实，以及 NFR04/05/06 的 P95 与正式用户走查。报告第 5 章据此给出达成矩阵和后续验收条件。",
        ),
    ],
}


# ---------------------------------------------------------------------------
# 第 5 章 总结与分工
# ---------------------------------------------------------------------------

FR_AC_MATRIX = [
    ["`FR01`", "`AC01`", "设置出游偏好", "`condition`/`dialog`/Web 条件卡；Server 477/477、469/469；Web 380/380、128/128", "已验证（自动化与 Web）；无正式用户研究"],
    ["`FR02`", "`AC02`", "生成初始行程", "`planner` + `validator`；5 s 有界求解；本地估算；后端与 Chromium", "已验证（本地估算）；真实高德路况未验"],
    ["`FR03`", "`AC03`", "商讨调整行程", "`dialog` + `recompute`；条件保留与旧请求保护；后端/Web 回归", "已验证（自动化/Web）"],
    ["`FR04`", "`AC04`", "替换景点", "`planner` add/remove/replace；受影响路段重算；取消保留原景点", "已验证（自动化）"],
    ["`FR05`", "`AC05`", "查看景点详情", "`content` + Web/Android 资料入口；未知/未核验提示", "已实现并可浏览；开放/票价/入口待现场核验"],
    ["`FR06`", "`AC06`", "查看地图路线", "`MapProvider` 本地/高德 + 自绘降级；MuMu 截图 4-6/4-10", "已验证本地与降级；真实高德在线未验"],
    ["`FR07`", "`AC07`", "保存行程", "`tripplan/saveTrip` 凭证、幂等、乐观锁；后端回归 + MuMu 跨端", "已验证（自动化 + MuMu）"],
    ["`FR08`", "`AC08`", "账号登录与后端连接", "`auth` + Desktop 代理分区 + Android `scopeKey`；CI/MuMu/Electron", "已验证（Windows/MuMu）"],
    ["`FR09`", "`AC09`", "检索真实地点", "`map` geocode/POI + 规则地点匹配；未匹配进入追问", "已验证规则/本地；收费 POI 未验"],
    ["`FR10`", "`AC10`", "查询景点间路线", "`route-query` + `LocalMapProvider`；3001/3002/3003 业务码", "已验证本地估算；真实高德路况未验"],
    ["`FR11`", "`AC11`", "读取行程", "`GET /api/trips/latest`；Android `TripRepository`；MuMu V2/V3", "已验证（MuMu/后端）"],
    ["`FR12`", "`AC12`", "查看移动端行程", "Android 五入口、Room v3、逐修订进度；截图 4-7/4-8/4-10", "已验证（MuMu）；物理机未验"],
    ["`FR13`", "`AC13`", "查看文字讲解", "`GUIDE_CONTENT` + Android/Web 资料；来源与待核实说明", "已验证数据/界面；现场事实待核验"],
    ["`FR14`", "`AC14`", "播放语音讲解", "`AudioPlayer` 20 份预置 + TTS 兜底；MuMu AudioFlinger 活动输出", "已验证模拟器；物理扬声器/室外未验"],
    ["`FR15`", "`AC15`", "前台到点讲解", "`TriggerEngine` 300 m/连续 3 次/10 min 冷却；JVM 逻辑验证", "逻辑已验证；物理 GPS/室外未验"],
    ["`FR16`", "`AC16`", "取得讲解语音", "预置 MP3 双哈希 + Android TTS 降级；JVM/设备音频证据", "已验证逻辑/模拟器；多设备 TTS 未验"],
]


NFR_MATRIX = [
    [
        "`NFR01`",
        "10 份固定测试行程跨端字段一致",
        "后端 V2/V3 回读、计数修复、Room 逐修订进度与 MuMu 跨端验证",
        "部分达成：代表性跨端样本已验；10 份固定样本全量字段对照未见独立记录",
    ],
    [
        "`NFR02`",
        "错误、断网、冲突、降级与权限失败可恢复",
        "Server 477/469 异常回归；Chromium 119；Electron 断线；MuMu 离线/音频/社区失败提示",
        "已验证主要异常；物理手机定位与音频异常未验",
    ],
    [
        "`NFR03`",
        "保存事务原子、幂等、防覆盖",
        "`TRIP_SAVE_RECEIPT`、内容哈希、`expectedVersionNo`、WAL 与事务；Desktop 配置原子写",
        "已验证逻辑与单测；高并发与断电恢复未做",
    ],
    [
        "`NFR04`",
        "10 并发、100 次保存/读取 P95 ≤3 s",
        "客户端超时与限流已实现（Web 120 s、单并发、429 提示）",
        "**未实测**：未见 10 并发 ×100 次保存/读取 P95 基准",
    ],
    [
        "`NFR05`",
        "≥20 次规划请求 P95 ≤30 s，超时可降级",
        "规划共同截止 5 s；模型单次 30 s、3 次失败冷却 5 min；规则引擎降级",
        "**未实测**：未见 20 次 P95 与超时率统计",
    ],
    [
        "`NFR06`",
        "首次使用者可完成任务并理解状态",
        "界面区分预算口径、估算来源、保存与执行版本；发现/规划/行程提示完整",
        "部分达成：界面提示实现；无正式首次使用任务走查记录",
    ],
    [
        "`NFR07`",
        "鉴权、归属、密钥、限流与日志保护",
        "scrypt/JWT、每请求账号复核、`assertAdmin`、限流与 Caddy 伪造头测试、媒体净化、日志不含堆栈",
        "已验证主要边界；公网 TLS、独立云主机与证书未验",
    ],
    [
        "`NFR08`",
        "模型、地图、TTS 可替换且配置可校验",
        "`MapProvider`、`ModelService`、`MAP_PROVIDER` 启动校验、5 种交通方式与本地降级",
        "已实现并验证配置边界；未接多供应商实际运行",
    ],
    [
        "`NFR09`",
        "浏览器与至少 2 部 Android 真机端到端兼容",
        "Windows/Chromium 119、Electron 14×3、MuMu Android 12/API 32 x86_64",
        "部分达成：2 部物理 Android 真机与 ARM release 安装未验",
    ],
    [
        "`NFR10`",
        "另一台电脑可按说明部署并读取样例行程",
        "异机操作说明与便携后端包、本机全新解压校验",
        "部分达成：另一台干净电脑的实际部署与局域网验收未记录",
    ],
    [
        "`NFR11`",
        "SQLite 备份与 APP 断网/重启恢复",
        "SQLite 备份说明、Room 离线快照、MuMu 0.4.2→0.5.0 数据逐表保留",
        "部分达成：服务器自动备份/RPO/RTO 未实现；恢复演练仅限本地与 MuMu",
    ],
    [
        "`NFR12`",
        "请求标识、结构日志、追踪与错误脱敏",
        "`X-Request-Id` 串联、结构化日志、错误不回传堆栈、需求/测试/证据路径可追踪",
        "已实现并有代码/测试证据；长期维护效果未验证",
    ],
]


CHAPTER_5 = {
    "h1": "第 5 章 总结与分工",
    "intro": "0.5.0 已把规划、版本、跨端、内容和现场执行做成可运行的课程交付版本，但“实现完成”“自动化通过”“设备验证”“现场验收”是四件不同的事。本章用矩阵列出每一项的直接证据和缺口，再给出团队分工与复现入口。",
    "blocks": [
        ("h2", "5.1 FR/AC/NFR 达成矩阵"),
        (
            "p",
            "FR01–FR16 均有对应实现与自动化或设备证据；NFR 中安全、隔离、幂等和主要异常恢复证据较完整，而 P95 性能、正式用户走查、2 部物理真机与公网部署仍未完成。下表按“已完成”“部分达成”“未实测”三种口径记录，避免用局部结果替代全部验收。",
        ),
        ("h3", "5.1.1 FR01–FR16 与 AC01–AC16 达成矩阵"),
        _table(
            "FR01–FR16 与 AC01–AC16 达成矩阵",
            ["需求", "验收", "名称", "实现与直接证据", "达成口径"],
            FR_AC_MATRIX,
            widths=[1.2, 1.2, 2.4, 6.8, 4.6],
            font_size=8.1,
        ),
        ("h3", "5.1.2 NFR01–NFR12 达成矩阵"),
        _table(
            "NFR01–NFR12 达成矩阵",
            ["NFR", "要求", "实现与已验证证据", "达成边界"],
            NFR_MATRIX,
            widths=[1.4, 3.5, 6.3, 5.0],
            font_size=8.1,
        ),
        _callout(
            "gold",
            "达成判断",
            [
                "16 条 FR 均已落地实现，其中规划、版本、账号隔离、内容治理和 Windows 安装主链有直接自动化或设备证据；FR05/FR13 的现场事实、FR06/FR09/FR10 的真实高德路况、FR14–FR16 的物理设备能力仍受外部条件限制。",
                "NFR 不能用一个“通过率”概括：NFR04/05 未做 P95 压测，NFR06 无正式首次使用走查，NFR09/10 缺 2 部物理真机与异机实测，NFR11 的服务器自动备份未实现。上述项目保持待办，不写成达成。",
            ],
        ),
        ("h2", "5.2 工程复盘"),
        (
            "p",
            "这次交付最有效的决定，是先把状态边界写进代码，再扩展界面和内容：把模型输出与硬校验分开，把保存基准与在线刷新分开，把服务/账号作用域写进本地存储主键，把不确定写入放进签名票据和幂等回执。它们让 0.5.0 在功能扩展后仍能解释“哪一端改了什么、为什么没覆盖”。",
        ),
        _bullets(
            [
                "**有效做法**：`validator` 独立重算、`PLAN_ADOPTION`/`PLAN_UNDO` 防重放、`TRIP_SAVE_RECEIPT` 幂等、Android `scopeKey`、Desktop 服务分区、媒体净化与审核 CAS，都在真实问题出现前划清了职责。",
                "**被验证的部署问题**：发布加固发现原 `app.listen(port)` 并未像文档所述只监听回环，补入 `HOST` 默认值并用真实 Caddy TCP 客户端验证；这说明部署结论必须来自真实进程，而不是配置文本。",
                "**证据管理的代价**：0.5.0 范围从双端扩到四端，测试计数分布在 CI、发布加固和旧基线三套口径，候选包又发生字节变化。最终靠“按包、按环境、按时间”分列，才避免把旧结果误归给新包。",
                "**踩过的坑**：停留上限前后端曾不一致（720 与 1440）；路线点纯锚点曾被比较页误计为 0 景点；管理分类切换曾短暂用旧 item 渲染新类型；MuMu/Sogou 软键盘与 ADB 环境造成多轮诊断。相关修复均落在边界校验和状态清理上。",
                "**后续纪律**：新增外部能力前先确认数据留存与授权；新增可见状态必须同时支持文本与颜色；新增跨端字段必须同时更新数据库、API、Room 和截图证据；任何候选包变化后重新核对 SHA 与适用结果。",
            ]
        ),
        ("h2", "5.3 局限与后续工作"),
        (
            "p",
            "当前版本适合课程验收、局域网试用和受控演示，不适合直接作为公网生产平台或现场无核验内容的导览工具。后续工作按“先补齐真机与部署门槛，再补内容事实与性能数据”的顺序推进。",
        ),
        _table(
            "局限、影响与后续验收条件",
            ["优先级", "未完成项", "当前影响", "下一步与验收条件"],
            [
                ["P0", "MuMu/Sogou 软键盘 IME 高度 0", "键盘遮挡与输入可达性未通过", "恢复 0.5.0 用户环境后复测软键盘绘制、底部操作与返回"],
                ["P0", "ARM release 真机安装", "release 只完成构建/验签，未证明真机运行", "在 ARM 真机安装 release，核对签名、启动、读取、定位与音频"],
                ["P0", "物理 GPS 与室外讲解", "模拟器/JVM 不能证明真实定位和室外触发", "至少 2 部物理 Android 真机完成授权、防误触、播放与断网恢复"],
                ["P0", "干净 Windows 首次安装", "现有用户配置安装不能证明干净系统兼容", "在干净 Windows 执行安装、启动、注册、生成保存、升级与卸载"],
                ["P0", "Windows OS DPI 会话", "渲染比例模拟不等同系统 DPI", "在 Windows 100%/125%/150% 显示设置下复验布局与最小窗口"],
                ["P0", "代码签名", "Windows 安装器 Authenticode 为 NotSigned", "使用受保护证书签名并验证信任链、时间戳与卸载行为"],
                ["P0", "公网 Caddy TLS/DNS", "本机 HTTP 8/8 不能证明公网 HTTPS", "独立主机部署 Caddy、DNS/TLS、防火墙与外部客户端测试"],
                ["P1", "景点开放/票价/入口/携宠核验", "页面只能标 UNVERIFIED，不能替代现场事实", "逐景点记录来源、日期、核验人；未知项保持待核实"],
                ["P1", "真实高德路况与收费接口", "当前路线规划基于本地估算或显式降级", "取得授权后执行真实 Key 路线、POI、交通与失败降级验证"],
                ["P1", "NFR04/05 P95 性能", "没有并发与规划响应的 P95 数据", "执行 10 并发×100 请求保存/读取与 ≥20 次规划基准，记录 P95/超时率"],
                ["P1", "NFR06 首次使用走查与 10 份固定行程", "缺少正式任务走查与完整 10 份字段对照", "按 PRS 任务脚本组织代表用户走查；逐字段比较 10 份跨端样本"],
                ["P2", "Android API 33+ 单色图标、其它系统版本", "设备矩阵有限，超出当前课程验证范围", "后续设备覆盖时补充系统版本与主题图标检查"],
            ],
            widths=[1.2, 4.0, 4.4, 6.6],
            font_size=8.3,
        ),
        _callout(
            "rust",
            "结项时必须保留的 7 项边界",
            [
                "MuMu/Sogou 软键盘 IME 高度 0；ARM release 未上实机；物理 GPS/室外讲解未测；干净 Windows 首次安装未测；Windows OS 级 DPI 未测；Windows 代码签名未完成；公网 Caddy TLS/DNS 未测。",
            ],
        ),
        ("h2", "5.4 团队分工"),
        (
            "p",
            "团队共 5 人。姓名与学号取自 PRS V1.2 附录 B.4 的成员签认表；章程原设项目经理、技术经理、前端开发、后端开发、测试与文档五个岗位，实际交付按 PRS B.4 的负责内容对齐如下。测试与文档由项目经理汇总、全员按模块分担，未另设第六人。",
        ),
        _table(
            "团队成员、学号、章程岗位与实际负责内容",
            ["姓名", "学号", "章程岗位对齐", "PRS B.4 签认负责内容", "本报告对应工作"],
            [
                [
                    "王子畅",
                    "202411079889",
                    "项目经理 PM",
                    "需求、原型、进度及文档汇总",
                    "项目协调、需求评审、进度与文档汇总、报告与证据归档",
                ],
                [
                    "张育华",
                    "202411109075",
                    "技术经理 Tech Lead / 后端开发",
                    "后端接口、数据与技术协调",
                    "服务端架构、接口与数据、技术协调、关键实现评审",
                ],
                [
                    "马乐泉",
                    "202311079217",
                    "前端开发（Web）",
                    "Web 规划、地图及保存交互",
                    "Web 五入口、规划地图、保存与行程、发现社区与管理界面",
                ],
                [
                    "张晓斌",
                    "202411079424",
                    "前端开发（Android）",
                    "Android APP、定位与讲解播放",
                    "Android 五入口、Room 缓存、定位提醒、音频播放与离线恢复",
                ],
                [
                    "滕鸿",
                    "202411079601",
                    "后端开发（Agent/内容）",
                    "Agent、偏好状态及景点资料",
                    "对话与偏好状态、景点资料、内容供给与相关验证",
                ],
            ],
            widths=[1.8, 2.8, 3.3, 4.3, 4.0],
            font_size=8.3,
        ),
        (
            "p",
            "代码评审与关键改动把关按团队章程执行：代码入库前由另一成员评审，重大范围或里程碑变化全组讨论并记录。测试、真机检查与文档汇总不是单点职责，各模块负责人提交对应证据，项目经理统一核对口径。",
        ),
        ("h2", "5.5 交付物与复现入口"),
        (
            "p",
            "报告与工程的入口分开存放：需求与立项在 `docs/`，可运行代码与交付记录在 `dev/`，结项报告构建器在 `docs/结项/tools/`。复现实验时不要覆盖业务数据库、签名私钥或真实 Key；测试记录必须注明环境、候选包 SHA 与未验边界。",
        ),
        _table(
            "主要交付物与复现入口",
            ["交付物", "路径", "用途与状态"],
            [
                ["项目报告", "`docs/结项/问途AskWay_项目报告.docx`", "本文件；由 `build_report.py` 程序化生成并完成两遍目录校验"],
                ["PRS V1.2", "`docs/需求/AskWay-RD-PRS_V1.2_产品需求规格说明书.docx`", "第 2 章完整解析来源；41 张表、16 条 FR 的 9 字段、附录 A/B"],
                ["设计盘点与主题", "`docs/结项/tools/design_inventory.md`、`docs/结项/diagrams/theme.py`", "24 表、Room 3 表、接口/类/序列图与 14 张图命名/色板真源"],
                ["报告工具", "`docs/结项/tools/report_content.py`、`build_report.py`、`README.md`", "正文数据、Word 构建器、构建与复现说明"],
                ["当前 Android 候选", "`dev/交付/AskWay-0.5.0/`（`README.md`、`artifacts.json`、`SHA256SUMS.txt`）", "debug x86_64 与 release ARM64/ARMv7 元数据/签名/SHA；release 未上实机"],
                ["11-30 体验交付", "`dev/交付/AskWay-0.5.0-product-experience/`", "0.5.0 产品体验基线产物与旧 Windows 包（SHA-256 前缀 `4be2c5`）记录"],
                ["工程与验证记录", "`dev/README.md`、`dev/docs/product-experience-2026-11-29/`、`dev/docs/release-hardening-2026-12-10/`", "测试、设备、安装、Caddy 与升级证据原件"],
                ["设计图与截图", "`docs/结项/diagrams/`、`dev/docs/product-experience-2026-11-29/`、`dev/docs/release-hardening-2026-12-10/`", "14 张设计图和 14 张实测截图；构建器只读不改原文件"],
            ],
            widths=[2.6, 7.0, 6.6],
            font_size=8.3,
        ),
        (
            "p",
            "报告构建只需一条命令：`uv run --with python-docx --with pillow python docs/结项/tools/build_report.py`。设计图未齐时可加 `--allow-missing-diagrams` 画 16:10/16:9 结构示意框完成结构与目录自测；正式交付默认严格校验 14 张设计图与 14 张截图。工程测试命令见 `dev/README.md` 与附录 C.3。",
        ),
    ],
}


# ---------------------------------------------------------------------------
# 参考资料
# ---------------------------------------------------------------------------

REFERENCES = {
    "h1": "参考资料",
    "blocks": [
        ("h2", "R.1 项目、需求与立项文档"),
        _numbers(
            [
                "[R1] 问途开发小组：《问途 AskWay 产品需求规格说明书》V1.2，AskWay-RD-PRS，2026-10-27，`docs/需求/AskWay-RD-PRS_V1.2_产品需求规格说明书.docx`。",
                "[R2] 问途开发小组：《团队章程》v1.2，2026-10-07，`docs/立项/01_团队章程.md`。",
                "[R3] 问途开发小组：《问途（AskWay）项目立项建议书》v1.2，2026-10-07，`docs/立项/03_立项建议书.md`。",
                "[R4] 张育华：《问途 AskWay 行程规划者用例规约》/需求分析与用例规约，`docs/需求/07_需求分析与用例规约.docx`。",
                "[R5] 问途开发小组：《AskWay 0.5.0 阶段 2 设计素材精确盘点》，2026-12-13 基线及 5.5 节发布加固增量，`docs/结项/tools/design_inventory.md`。",
                "[R6] 问途开发小组：《AskWay 0.5.0 结项设计图共享视觉内核》，`docs/结项/diagrams/theme.py`。",
            ]
        ),
        ("h2", "R.2 工程、测试与交付记录"),
        _numbers(
            [
                "[R7] 仓库入口与开发说明：`README.md`、`dev/README.md`、`CONTRIBUTING.md`、`HANDOFF.md`。",
                "[R8] 产品体验改造交付记录：`dev/docs/product-experience-2026-11-29/REPORT.md` 及 `verification/`、`desktop/`、`android/`、`device/` 证据原件。",
                "[R9] 发布加固验证记录：`dev/docs/release-hardening-2026-12-10/verification.md`。",
                "[R10] 当前 Windows 候选验收：`dev/docs/release-hardening-2026-12-10/windows-current/ACCEPTANCE.md`、`result.json`、`windows-artifacts-2026-12-12.json`。",
                "[R11] Caddy 本机真实 HTTP 反代验收：`dev/docs/release-hardening-2026-12-10/caddy/ACCEPTANCE.md`、`result.json`、`effective-config.json`。",
                "[R12] Android 升级与 Room 合同：`dev/docs/release-hardening-2026-12-10/android/DEVICE-UPGRADE-2026-12-12.md`、`device-upgrade-preservation-2026-12-12.json`、`room-schema-comparison-2026-12-12.json`。",
                "[R13] 最终需求与验收门槛独立审计：`dev/docs/product-experience-2026-11-29/verification/final-requirements-audit.md`。",
                "[R14] 交付清单：`dev/交付/AskWay-0.5.0/`（当前 Android 候选）与 `dev/交付/AskWay-0.5.0-product-experience/`（0.5.0 产品体验基线）。",
            ]
        ),
        ("h2", "R.3 代码、外部说明与截图原件"),
        _numbers(
            [
                "[R15] GitHub Pull Request #12：`https://github.com/LITLIE/AskWay/pull/12`；合并提交 `68e5615`；CI run `49116595700`，2026-12-13。",
                "[R16] 服务端实现：`dev/askway-server/src/app.ts`、`config.ts`、`shared/errors.ts`、`shared/resource-limits.ts`、`db/schema.sql`、`db/experience-migration.ts` 与 `modules/`。",
                "[R17] Windows 客户端实现：`dev/askway-desktop/src/main.cjs`、`connection.cjs`、`preload.cjs`、`settings.html/js/css`。",
                "[R18] Android 实现：`dev/askway-android/`（`AppDatabase.kt`、`ProgressEntity.kt`、`TripCacheRepository.kt`、`TriggerEngine.kt`、`AudioPlayer.kt`、`RouteMapHost.kt` 等）。",
                "[R19] 实测截图原件：`dev/docs/product-experience-2026-11-29/` 与 `dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/`。",
                "[R20] 外部资料边界：高德开放平台服务协议（项目资料核查日期 2026-10-07，页面更新 2025-12-03）及课程 CMMI 文档包；本报告仅沿用 PRS/立项中的证据边界，不把公开说明写成团队实测。",
            ]
        ),
    ],
}


# ---------------------------------------------------------------------------
# 附录 A：AC01–AC16 追踪
# ---------------------------------------------------------------------------

AC01_16_EVIDENCE = [
    ("AC01", "FR01 / UC01", "Server 477/477、469/469；Web 380/380、128/128；条件卡与对话实测", "已验证（Web/后端）"),
    ("AC02", "FR02 / UC02", "`planner` + `validator`；本地估算/降级；Chromium 119；截图 4-3", "已验证（本地估算）；真实高德路况未验"),
    ("AC03", "FR03 / UC03", "`dialog`/`recompute`；条件保留与旧请求保护；后端与 Web 回归", "已验证（自动化/Web）"),
    ("AC04", "FR04 / UC04", "`planner` add/remove/replace；受影响路段重算；取消保留原景点", "已验证（自动化）"),
    ("AC05", "FR05 / UC05", "`content` + Web/Android 资料入口；未知/未核验提示", "实现并可浏览；开放/票价/入口待现场核验"),
    ("AC06", "FR06 / UC06", "`MapProvider` 本地/高德 + 自绘降级；MuMu 截图 4-6/4-10", "已验证本地与降级；真实高德在线未验"),
    ("AC07", "FR07 / UC07", "`saveTrip` 凭证、幂等、乐观锁；后端回归；MuMu Web/App 回读", "已验证（自动化 + MuMu）"),
    ("AC08", "FR08 / UC08", "`auth` + Desktop 代理分区 + Android `scopeKey`；CI/MuMu/Electron", "已验证（Windows/MuMu）"),
    ("AC09", "FR09 / UC09", "`map` geocode/POI + 规则地点匹配；未匹配进入追问", "已验证规则/本地；收费 POI 未验"),
    ("AC10", "FR10 / UC10", "`route-query` + `LocalMapProvider`；5 s 预算；3001/3002/3003", "已验证本地估算；真实高德路况未验"),
    ("AC11", "FR11 / UC11", "`GET /api/trips/latest`；Android `TripRepository`；MuMu V2/V3", "已验证（MuMu/后端）"),
    ("AC12", "FR12 / UC12", "Android 五入口、Room v3、逐修订进度；截图 4-7/4-8/4-10", "已验证（MuMu）；物理机未验"),
    ("AC13", "FR13 / UC13", "`GUIDE_CONTENT` + Android/Web 资料；来源与待核实", "已验证数据/界面；现场事实待核验"),
    ("AC14", "FR14 / UC14", "`AudioPlayer` 20 份预置 + TTS 兜底；MuMu AudioFlinger 活动输出；截图 4-9", "已验证模拟器；物理扬声器/室外未验"),
    ("AC15", "FR15 / UC15", "`TriggerEngine` 300 m/连续 3 次/10 min 冷却；JVM 逻辑验证", "逻辑已验证；物理 GPS/室外未验"),
    ("AC16", "FR16 / UC16", "预置 MP3 双哈希 + Android TTS 降级；JVM/设备音频证据", "已验证逻辑/模拟器；多设备 TTS 未验"),
]


APPENDIX_A = {
    "h1": "附录 A　AC01–AC16 验收追踪",
    "blocks": [
        (
            "p",
            "本附录把 PRS V1.2 的 AC01–AC16 原文与 0.5.0 的直接证据并列。原验收准则由构建器从 PRS 文档中解析，不做删改；右侧证据与状态用于区分自动化、模拟器和尚未验收的现场边界。",
        ),
        ("ac01_16_table", None),
        ("h2", "A.1 已验证范围与未验收边界"),
        _bullets(
            [
                "**自动化/桌面浏览器**：FR01–FR04、FR07/FR08/FR11 的条件状态、规划校验、账号、保存与读取主链已有后端、Web 或 Electron 证据。",
                "**MuMu 模拟器**：V2/V3 双向回读、离线缓存、逐修订进度、预置音频活动输出、社区图片审核与举报在 Android 12/API 32 上验证。",
                "**仍需现场/物理设备验收**：FR05/FR13 的开放/票价/入口/携宠事实，FR06/FR09/FR10 的真实高德路况，以及 FR14–FR16 的物理扬声器、GPS 与多设备 TTS。表内“已验证”仅限所列环境，不可外推。",
            ]
        ),
    ],
}


# ---------------------------------------------------------------------------
# 附录 B：AC17–AC24 与证据索引
# ---------------------------------------------------------------------------

AC17_24_DETAIL = [
    {
        "ac": "AC17",
        "uc": "UC17",
        "name": "多旅行与路线点编辑",
        "criterion": "新旅行切换不覆盖历史；路线点 2–7 且停留 0–1440（0 仅经过）；越界/空值拒绝；取消保持原草稿。",
        "evidence": "Server 477/469、Web 380/128、MuMu 3 份行程、截图 4-5/4-8/4-13",
        "status": "已验证（自动化 + MuMu）",
    },
    {
        "ac": "AC18",
        "uc": "UC18",
        "name": "比较、采用、撤销与保存复核",
        "criterion": "预览不改条件；采用/撤销幂等防重放；交通变化先 REVIEW_REQUIRED 再保存；旧凭证不能覆盖新条件。",
        "evidence": "Server 477/469、Web 380/128；采用/撤销/保存回执回归",
        "status": "已验证（自动化/Web）",
    },
    {
        "ac": "AC19",
        "uc": "UC19",
        "name": "浏览并明确应用发现精选",
        "criterion": "非 PUBLISHED 不公开；应用前确认替换范围；保留未涉及条件；重复请求哈希冲突拒绝；不自动生成/保存。",
        "evidence": "Chromium 119、MuMu 截图 4-11、4-13、应用幂等回归",
        "status": "已验证（Chromium/MuMu）",
    },
    {
        "ac": "AC20",
        "uc": "UC20",
        "name": "社区发布与互动",
        "criterion": "新发/编辑回 PENDING；≤6 图×4 MiB；非公开仅作者/管理员；公开图片可跨账号读取；草稿恢复。",
        "evidence": "后端社区回归、MuMu 跨账号图片/评论/举报、截图 4-14",
        "status": "已验证（自动化 + MuMu）",
    },
    {
        "ac": "AC21",
        "uc": "UC21",
        "name": "举报与审核治理",
        "criterion": "仅管理员审核；CAS 防未读覆盖；账号限制旧 token 即失效；不限制自己/管理员；审计留痕。",
        "evidence": "后端 CAS/限号回归、截图 4-12、审计记录",
        "status": "已验证（后端/Web）",
    },
    {
        "ac": "AC22",
        "uc": "UC22",
        "name": "Windows 连接与隔离",
        "criterion": "拒绝非法 origin；代理 cookie 与 hop header 剥离；服务 partition 隔离；写盘失败保留旧窗口；无独立业务 DB。",
        "evidence": "Desktop 6/6、Electron 14×3、当前安装器 11 流程",
        "status": "已验证；系统级边界未验",
    },
    {
        "ac": "AC23",
        "uc": "UC23",
        "name": "跨端同步与版本刷新",
        "criterion": "同账号一致、异账号隔离；在线刷新不改执行基准；离线/进程恢复保留执行版；新版本需明确切换。",
        "evidence": "MuMu V2/V3、7/7 迁移合同、0.4.2→0.5.0 数据逐表保留",
        "status": "已验证（MuMu）；物理机未验",
    },
    {
        "ac": "AC24",
        "uc": "UC24",
        "name": "外观、端侧能力与降级",
        "criterion": "5 宽度×深浅×标准/大字号无页面错误；地图/定位/音频失败保留手动路径；后台停止自动讲解；软键盘需可绘制。",
        "evidence": "Chromium 119/0 页面错误、Android 524 JVM（与 504 重叠）、截图 4-7、4-9、4-10",
        "status": "部分达成；软键盘 IME 高度 0 未通过",
    },
]


EVIDENCE_INDEX = [
    ["`E01`", "PR #12 CI", "GitHub Actions run `49116595700`；commit `68e5615`；PR #12", "3 个 job 结果；不含真机与 APK 安装"],
    ["`E02`", "发布加固总记录", "`dev/docs/release-hardening-2026-12-10/verification.md`", "2026-12-11/12 精确结果与边界"],
    ["`E03`", "当前 Windows 候选", "`dev/docs/release-hardening-2026-12-10/windows-current/ACCEPTANCE.md`、`result.json`、`windows-artifacts-2026-12-12.json`", "当前安装器 SHA、11 流程、覆盖升级与卸载"],
    ["`E04`", "Caddy 本机反代", "`dev/docs/release-hardening-2026-12-10/caddy/ACCEPTANCE.md`、`result.json`、`effective-config.json`", "本机真实 HTTP 8/8；不含公网 TLS"],
    ["`E05`", "Android 升级与 Room 合同", "`dev/docs/release-hardening-2026-12-10/android/DEVICE-UPGRADE-2026-12-12.md`、`device-upgrade-preservation-2026-12-12.json`、`room-schema-comparison-2026-12-12.json`", "0.4.2→0.5.0 数据保留、Room v3 与 7/7 合同"],
    ["`E06`", "产品体验基线", "`dev/docs/product-experience-2026-11-29/REPORT.md`、`verification/backend-result.json`、`verification/web-regressions.json`、`desktop/electron-verification.json`、`android/standard-summary.json`、`android/jvm-summary.json`", "11-29/30 基线数字与旧包身份"],
    ["`E07`", "跨端与设备", "`dev/docs/product-experience-2026-11-29/cross-end/`、`device/REPORT.md`、`device/stage-{b,c,d}/REPORT.md`", "MuMu 跨端、离线、音频、审核与计数修复"],
    ["`E08`", "实测截图", "`dev/docs/product-experience-2026-11-29/`；`dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/`", "14 张截图原件；报告仅内存裁切并标注局部"],
    ["`E09`", "需求与设计来源", "`docs/需求/AskWay-RD-PRS_V1.2_产品需求规格说明书.docx`、`docs/结项/tools/design_inventory.md`", "第 2 章、数据字典与模块边界来源"],
    ["`E10`", "交付清单", "`dev/交付/AskWay-0.5.0/`、`dev/交付/AskWay-0.5.0-product-experience/`", "Android 候选与 11-30 基线产物身份"],
]


APPENDIX_B = {
    "h1": "附录 B　AC17–AC24 与证据索引",
    "blocks": [
        ("h2", "B.1 AC17–AC24 成对验收追踪"),
        _table(
            "AC17–AC24 与 UC17–UC24 成对验收追踪",
            ["AC / UC", "用例名称", "验收准则与证据", "状态"],
            [
                [
                    f"`{row['ac']}`\n`{row['uc']}`",
                    row["name"],
                    f"{row['criterion']}\n**证据**：{row['evidence']}",
                    row["status"],
                ]
                for row in AC17_24_DETAIL
            ],
            widths=[1.4, 2.4, 8.6, 3.8],
            font_size=8.1,
        ),
        ("h2", "B.2 证据索引"),
        _table(
            "报告证据索引",
            ["编号", "内容", "仓库路径/标识", "用途与边界"],
            EVIDENCE_INDEX,
            widths=[1.0, 2.4, 7.0, 5.8],
            font_size=8.1,
        ),
        ("h2", "B.3 证据使用规则"),
        _bullets(
            [
                "**不跨口径相加**：Server 477、469、456 分列；Android 504 与 524 有重叠，不能相加；Chromium 32、119 与 Web 380、128 属于不同执行轮次。",
                "**不跨包归属**：Windows 旧包（SHA-256 前缀 `4be2c5`）与当前包（SHA-256 前缀 `cb062c7d…`）的结果分别记录；Android debug 与 release 的签名、ABI、安装状态不同。",
                "**不跨环境外推**：CI 不代表真机，Electron 设备比例模拟不代表 OS DPI，MuMu 不代表物理 GPS，本机 Caddy HTTP 不代表公网 TLS。",
                "**保留候选时点**：任何新构建或新截图都应带日期、哈希或明确候选标识；旧图不能改称新包截图。",
            ]
        ),
        _callout(
            "deep",
            "引用原则",
            [
                "本报告的每个“通过”都应在 E01–E10 中找到执行环境与范围；找不到证据的结论只能写“已实现、待验收”或“未实测”。",
            ],
        ),
    ],
}


# ---------------------------------------------------------------------------
# 附录 C：术语、证据路径与复现命令
# ---------------------------------------------------------------------------

TERMS = [
    ["问途 AskWay", "面向珠海单日自由行的商讨式 AI 导游课程项目，0.5.0 覆盖服务端、Web、Windows Desktop 与 Android。"],
    ["`CONFIRMED`", "用户选定并确认的条件或安排；不代表景点开放、票价、入口、携宠或现场路况已核验。"],
    ["`UNVERIFIED`", "尚未完成来源或现场核验的状态；不得显示为免费、已开放或已允许。"],
    ["路线点 `RouteStop`", "行程中的 2–7 个有序锚点（起点、最多 5 个途经点、终点）；`stayMinutes` 为 0–1440，0 表示仅经过。"],
    ["行程版本 `TRIP_VERSION`", "保存到服务端后不可变的行程快照，包含确认条件、自有估算、用户选择、校验与警告；`version_no` 全局递增。"],
    ["保存基准", "由自有资料与本地估算重建并随版本保存的执行安排；离线与跨端读取以它为准。"],
    ["在线参考 `onlineJourney`", "在保存基准之外按当前授权重新查询的在线路线结果；不修改已保存版本。"],
    ["作用域 `scopeKey`", "Android 本地库使用 `SHA-256(origin + '\\0' + userId)` 标识服务+账号隔离域。"],
    ["签名凭证/回执", "`planReceipt`、`proposalToken`、`reviewToken`、`undoToken` 与 `TRIP_SAVE_RECEIPT` 等短期票据，用于防重放、防旧页面覆盖与幂等保存。"],
    ["独立校验 `validator`", "不依赖 planner 中间结果，对完整行程重新计算硬约束与不确定性并给出 `FEASIBLE/ESTIMATED/INFEASIBLE`。"],
    ["先审后发", "社区帖子、编辑后的帖子、评论与回复进入 `PENDING`，经管理员审核后才对其他人公开。"],
    ["媒体净化", "对 JPEG/PNG/WebP 做实际结构校验并去元数据，限制单图 4 MiB、每帖 6 张、单账号 100 MiB。"],
    ["审核 CAS", "管理员写操作携带 `expectedVersion` 或 `expectedUpdatedAt`，与当前值不一致时拒绝，防止覆盖未读修改。"],
    ["`HOST`", "服务端监听地址配置；生产默认 `127.0.0.1`，开发默认 `0.0.0.0`，可由显式配置覆盖。"],
    ["单账号单并发", "`withOperationLimit(userId)` 对同账号写/规划操作串行化，避免并发请求互相覆盖或重复执行。"],
    ["SHA-256 前缀", "正文中 Windows 旧包 `4be2c5` 与当前候选 `cb062c7d…` 均为 SHA-256 前缀；完整值与核对源见 `dev/docs/release-hardening-2026-12-10/verification.md`：\n旧包完整 SHA-256：`4be2c5c987becd4de332b5b7a19f6a468fa43f22b10f67e2864fadd8cb7f05e8`\n当前候选完整 SHA-256：`cb062c7d77d29519fe79662d04f8509781849b7dc7e5fbf478d751a43daee154`"],
]


EVIDENCE_PATHS = [
    ["需求与立项", "`docs/需求/AskWay-RD-PRS_V1.2_产品需求规格说明书.docx`；`docs/需求/07_需求分析与用例规约.docx`；`docs/立项/01_团队章程.md`；`docs/立项/03_立项建议书.md`"],
    ["设计与数据", "`docs/结项/tools/design_inventory.md`；`docs/结项/diagrams/theme.py`；`docs/结项/diagrams/fig*.png`"],
    ["服务端", "`dev/askway-server/src/app.ts`、`config.ts`、`shared/errors.ts`、`shared/resource-limits.ts`、`db/schema.sql`、`db/experience-migration.ts`、`modules/`"],
    ["Web 与 Desktop", "`dev/askway-web/src/`；`dev/askway-desktop/src/main.cjs`、`connection.cjs`、`preload.cjs`；`dev/askway-desktop/tests/connection.test.cjs`"],
    ["Android", "`dev/askway-android/`；`scripts/check-layout-structure.py`、`scripts/test-local-migration.py`、`scripts/run-pure-jvm-tests.ps1`"],
    ["测试与验收", "`dev/docs/product-experience-2026-11-29/REPORT.md`、`verification/`、`desktop/`、`android/`、`device/`；`dev/docs/release-hardening-2026-12-10/verification.md`、`windows-current/`、`caddy/`、`android/`"],
    ["交付与截图", "`dev/交付/AskWay-0.5.0/`；`dev/交付/AskWay-0.5.0-product-experience/`；`dev/docs/product-experience-2026-11-29/`；`dev/docs/release-hardening-2026-12-10/followup-browser-2026-12-12/product/`"],
    ["报告工具", "`docs/结项/tools/report_content.py`、`build_report.py`、`README.md`；产物 `docs/结项/问途AskWay_项目报告.docx`"],
]


REPRO_COMMANDS = [
    ["构建报告（严格模式）", "仓库根目录", "`uv run --with python-docx --with pillow python docs/结项/tools/build_report.py`"],
    ["缺图结构自测", "仓库根目录", "`uv run --with python-docx --with pillow python docs/结项/tools/build_report.py --allow-missing-diagrams`"],
    ["服务端测试", "`dev/askway-server`", "`npm ci` → `npm run build` → `npm test -- --test-concurrency=2`"],
    ["Web 回归与构建", "`dev/askway-web`", "`npm ci` → `node --test tests/*.cjs` → `npm run build`"],
    ["Desktop 连接测试", "`dev/askway-desktop`", "`npm ci` → `node --test tests/connection.test.cjs`"],
    ["Android 标准单测", "`dev/askway-android`", "`./gradlew.bat --no-daemon :app:testDebugUnitTest`"],
    ["Android 结构与迁移合同", "仓库根目录", "`python -B dev/askway-android/scripts/check-layout-structure.py`；`python -B dev/askway-android/scripts/test-local-migration.py`"],
    ["本地端到端检查", "`dev`", "`node scripts/verify-local-workflow.mjs`；`node scripts/verify-browser-workflow.mjs`；`node scripts/verify-caddy-proxy.mjs`"],
    ["真实高德诊断", "`dev`", "`node scripts/verify-amap-live.mjs`（需要已授权且配置好的 Key；不提交诊断结果中的敏感字段）"],
]


APPENDIX_C = {
    "h1": "附录 C　术语与证据路径清单",
    "blocks": [
        ("h2", "C.1 术语与业务语义"),
        _table(
            "术语与边界说明",
            ["术语", "含义与边界"],
            TERMS,
            widths=[4.2, 12.0],
            font_size=8.5,
        ),
        ("h2", "C.2 证据路径清单"),
        _table(
            "证据类别与仓库路径",
            ["类别", "路径"],
            EVIDENCE_PATHS,
            widths=[2.8, 13.4],
            font_size=8.4,
        ),
        ("h2", "C.3 构建、测试与复现命令"),
        (
            "p",
            "以下命令以 `dev/README.md` 为准，只执行受影响范围，不修改仓库清单或锁文件。Android 构建需 JDK 21 与 SDK 34；Windows/Android 专用脚本按目标平台运行。报告构建器只读 PRS、设计图、截图与 `design_inventory.md`，输出报告 DOCX，临时 PDF 在系统临时目录生成并清理。`--allow-missing-diagrams` 仅用于设计图未齐时的结构与目录自测：缺失设计图以精确 16:10/16:9 结构示意框在内存生成；正式交付必须执行严格校验。",
        ),
        _table(
            "构建与测试命令",
            ["用途", "工作目录", "命令"],
            REPRO_COMMANDS,
            widths=[3.2, 2.8, 10.2],
            font_size=8.2,
        ),
        _callout(
            "deep",
            "复现边界",
            [
                "复现自动化测试不等于完成真机或现场验收；真实高德调用需要单独授权；凭据、签名私钥、业务数据库与安装包不提交仓库。",
            ],
        ),
    ],
}
