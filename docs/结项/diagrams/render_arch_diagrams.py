#!/usr/bin/env python3
"""AskWay 0.5.0 结项阶段 2 架构与系统设计图渲染脚本。

统一复用同目录 theme.py 的画布、语义卡片、ER 表卡、决策菱形、胶囊、正交连线与图例原语，
生成 6 组 SVG 与 2× 高清 PNG，并在落盘前执行 Canvas.validate(strict=True) 几何与语义自检。
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.dont_write_bytecode = True

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from theme import Canvas


OUTPUT_DIR = SCRIPT_DIR


def _fig2_1_use_case() -> Canvas:
    canvas = Canvas(
        "fig2_1_use_case",
        "FIG. 2-1 · USE CASE",
        "问途 AskWay 0.5.0 总体用例图",
        kind="plate",
    )

    actors_panel = canvas.panel(44, 110, 206, 738, "参与者", role="neutral")
    domain_a = canvas.panel(344, 110, 398, 355, "商讨与路线", role="server", subtitle="8 项 · 扩展 2")
    domain_c = canvas.panel(758, 110, 398, 355, "地点与现场导览", role="server", subtitle="7 项 · 扩展 1")
    domain_b = canvas.panel(344, 493, 398, 355, "保存与多端连接", role="server", subtitle="7 项 · 扩展 3")
    domain_d = canvas.panel(758, 493, 398, 355, "发现与内容治理", role="server", subtitle="2 项 · 扩展 2")
    external_panel = canvas.panel(1240, 110, 316, 738, "外部协作者", role="external")

    planner = canvas.card(
        56,
        180,
        182,
        126,
        "client",
        "行程规划者",
        ["行前商讨与路线", "采用调整并保存"],
    )
    visitor = canvas.card(
        56,
        386,
        182,
        150,
        "client",
        "现场游客",
        ["读取并离线缓存", "到点讲解与进度", "手动到达可兜底"],
    )
    admin = canvas.card(
        56,
        626,
        182,
        150,
        "security",
        "内容管理员",
        ["管理精选与社区", "审核举报与限号", "查看治理审计"],
    )

    long_llm = canvas.card(
        1256,
        158,
        284,
        140,
        "external",
        "OpenAI 兼容模型",
        ["条件抽取 / 解释与调整", "无 Key 回退规则引擎"],
        badge="LLM",
        title_size=17.5,
        body_size=15.5,
    )
    amap = canvas.card(
        1256,
        330,
        284,
        140,
        "external",
        "高德 Web / SDK",
        ["地理编码 / 路线 / POI", "无 Key 或超时回退本地估算"],
        badge="AMAP",
        title_size=17.5,
        body_size=15.5,
    )
    location = canvas.card(
        1256,
        502,
        284,
        140,
        "external",
        "Android 前台定位",
        ["连续 3 次命中 / 10 min 冷却", "拒定位或权限不足可手动"],
        badge="GPS",
        title_size=17.5,
        body_size=15.5,
    )
    tts = canvas.card(
        1256,
        674,
        284,
        140,
        "external",
        "系统 TTS / 预置音频",
        ["预置 MP3 哈希校验", "缺失或校验失败回退 TTS"],
        badge="TTS",
        title_size=17.5,
        body_size=15.5,
    )

    uc_base = "neutral"
    uc_ext = "highlight"
    uc_pill_size = 15.5

    for idx, (code, name) in enumerate(
        [
            ("UC01", "设置出游偏好"),
            ("UC02", "生成初始行程"),
            ("UC03", "商讨调整行程"),
            ("UC04", "替换景点"),
            ("UC09", "检索真实地点"),
            ("UC10", "查询景点间路线"),
            ("UC17", "编辑路线点与途经"),
            ("UC18", "比较采用与撤销"),
        ]
    ):
        role = uc_ext if code in {"UC17", "UC18"} else uc_base
        canvas.pill(
            domain_a.x + 24,
            162 + idx * 34,
            f"{code} {name}",
            role=role,
            anchor="left",
            size=uc_pill_size,
        )

    for idx, (code, name) in enumerate(
        [
            ("UC05", "查看景点详情"),
            ("UC06", "查看地图路线"),
            ("UC13", "查看文字讲解"),
            ("UC14", "播放语音讲解"),
            ("UC15", "前台到点讲解"),
            ("UC16", "取得讲解语音"),
            ("UC21", "沿途 POI 轻提醒"),
        ]
    ):
        role = uc_ext if code == "UC21" else uc_base
        canvas.pill(
            domain_c.x + 24,
            162 + idx * 36,
            f"{code} {name}",
            role=role,
            anchor="left",
            size=uc_pill_size,
        )

    for idx, (code, name) in enumerate(
        [
            ("UC07", "保存行程"),
            ("UC08", "账号登录与后端连接"),
            ("UC11", "读取行程"),
            ("UC12", "查看移动端行程"),
            ("UC19", "复核保存与旅行分组"),
            ("UC20", "离线缓存与进度保留"),
            ("UC24", "桌面端连接与切换"),
        ]
    ):
        role = uc_ext if code in {"UC19", "UC20", "UC24"} else uc_base
        canvas.pill(
            domain_b.x + 24,
            550 + idx * 38,
            f"{code} {name}",
            role=role,
            anchor="left",
            size=uc_pill_size,
        )

    canvas.pill(
        domain_d.x + 24,
        558,
        "UC22 发现精选与收藏应用",
        role=uc_ext,
        anchor="left",
        size=uc_pill_size,
    )
    canvas.pill(
        domain_d.x + 24,
        604,
        "UC23 社区互动与内容治理",
        role=uc_ext,
        anchor="left",
        size=uc_pill_size,
    )
    canvas.note(
        domain_d.x + 18,
        640,
        362,
        150,
        "0.5.0 扩展能力",
        [
            "发现精选、收藏与结构化应用；",
            "社区帖子 / 评论 / 举报与审核；",
            "管理员限号、审计与治理闭环。",
        ],
        role="neutral",
        size=16.0,
    )

    canvas.edge(
        [(planner.x2, 220), (domain_a.x, 220)],
        kind="flow",
    )
    canvas.edge(
        [
            (planner.x2, 250),
            (318, 250),
            (318, 560),
            (domain_b.x, 560),
        ],
        kind="flow",
    )
    canvas.edge(
        [
            (visitor.x2, 500),
            (280, 500),
            (280, 680),
            (domain_b.x, 680),
        ],
        kind="flow",
    )
    canvas.edge(
        [
            (visitor.x2, 434),
            (260, 434),
            (260, 475),
            (957, 475),
            (957, domain_c.y2),
        ],
        kind="flow",
    )
    canvas.edge(
        [
            (admin.x2, 701),
            (308, 701),
            (308, 858),
            (957, 858),
            (957, domain_d.y2),
        ],
        kind="flow",
    )

    canvas.edge(
        [
            long_llm.port("left", 0.5),
            (1218, 228),
            (1218, 100),
            (543, 100),
            (543, domain_a.y),
        ],
        kind="fallback",
    )
    canvas.edge(
        [amap.port("left", 0.5), (domain_c.x2, 400)],
        kind="fallback",
    )
    canvas.edge(
        [
            location.port("left", 0.5),
            (1202, 572),
            (1202, 430),
            (domain_c.x2, 430),
        ],
        kind="fallback",
    )
    canvas.edge(
        [
            tts.port("left", 0.5),
            (1170, 744),
            (1170, 484),
            (1050, 484),
            (1050, domain_c.y2),
        ],
        kind="fallback",
    )

    canvas.legend(
        44,
        872,
        [
            "client",
            "security",
            "server",
            "neutral",
            "highlight",
            "external",
            "edge_flow",
            "edge_fallback",
        ],
        cols=4,
    )
    return canvas


def _fig2_2_activity() -> Canvas:
    canvas = Canvas(
        "fig2_2_activity",
        "FIG. 2-2 · ACTIVITY FLOW",
        "商讨规划、跨端保存与现场执行活动图",
        kind="wide",
    )

    stage_specs = [
        (
            "01 发现精选 / 灵感",
            [
                ("client", "发现精选", ["主题筛选 / 路线灵感", "收藏与来源核验说明"]),
                ("client", "明确应用", ["预览并编辑 2–7 个点", "确认后写入当前草稿"]),
            ],
        ),
        (
            "02 自然语言商讨与确认",
            [
                ("client", "自然语言商讨", ["规则 + 模型抽取偏好", "地点增删与缺失追问"]),
                ("server", "条件确认门禁", ["无冲突、无缺失才确认", "保留未知事实与来源标注"]),
            ],
        ),
        (
            "03 路线生成与独立校验",
            [
                ("server", "候选排序与回溯", ["已确认条件驱动", "有界候选 / 5 秒截止"]),
                ("server", "独立硬约束校验", ["时长·预算·步行·开放", "禁宠·交通方式全量校验"]),
            ],
        ),
        (
            "04 版本保存与跨端读取",
            [
                ("storage", "版本保存复核", ["内容哈希幂等 / 乐观锁", "写入版本表与活动记录"]),
                ("client", "跨端读取", ["多端同源读取同一版本", "Room 缓存离线执行快照"]),
            ],
        ),
        (
            "05 现场讲解与进度记录",
            [
                ("external", "前台定位触发", ["连续 3 次命中 / 冷却", "拒定位可手动到达"]),
                ("storage", "讲解与进度", ["预置 MP3 哈希校验", "缺失回退 TTS / 逐版进度"]),
            ],
        ),
    ]

    stage_panels = []
    stage_xs = [44, 355, 666, 977, 1288]
    for x, (title, cards) in zip(stage_xs, stage_specs):
        panel = canvas.panel(x, 104, 268, 364, title, role="neutral")
        stage_panels.append(panel)
        for idx, (role, card_title, lines) in enumerate(cards):
            canvas.card(
                x + 14,
                168 + idx * 148,
                240,
                132,
                role,
                card_title,
                lines,
                title_size=18.0,
                body_size=15.5,
            )

    for left_panel, right_panel in zip(stage_panels, stage_panels[1:]):
        canvas.edge(
            [
                left_panel.port("right", 0.5),
                right_panel.port("left", 0.5),
            ],
            kind="flow",
        )

    recovery = canvas.panel(
        44,
        484,
        1512,
        306,
        "异常恢复与无 Key 降级带",
        role="neutral",
        subtitle="异常不阻断主流程 / 保留可重试与可恢复状态",
    )

    recovery_columns = [
        (
            "条件缺项/冲突？",
            "security",
            "追问修订",
            ["定位缺失或冲突字段", "补充后重新确认条件"],
            "neutral",
        ),
        (
            "无解或模型/\n地图降级？",
            "security",
            "本地估算 + 调整建议",
            ["规则引擎 / LocalMap 降级", "返回无解原因与可行调整"],
            "external",
        ),
        (
            "保存前路线变化\n需复核？",
            "security",
            "5 分钟复核凭证",
            ["路线变化先返回复核", "确认 reviewToken 后再保存"],
            "security",
        ),
        (
            "离线/拒定位/\n音频缺失？",
            "security",
            "离线与音频降级",
            ["Room 缓存 / 手动到达", "预置音频缺失回退 TTS"],
            "storage",
        ),
    ]

    for cx, (question, diamond_role, card_title, card_lines, card_role) in zip(
        [245, 615, 985, 1355], recovery_columns
    ):
        decision = canvas.diamond(cx, 590, 318, 92, question, role=diamond_role, size=15.0)
        action = canvas.card(
            cx - 159,
            662,
            318,
            112,
            card_role,
            card_title,
            card_lines,
            title_size=18.0,
            body_size=15.5,
        )
        canvas.edge(
            [
                decision.port("bottom", 0.5),
                action.port("top", 0.5),
            ],
            kind="fallback",
        )

    canvas.legend(
        44,
        804,
        [
            "client",
            "server",
            "storage",
            "external",
            "security",
            "edge_flow",
            "edge_fallback",
        ],
        cols=7,
    )
    return canvas


def _fig3_1_modules() -> Canvas:
    canvas = Canvas(
        "fig3_1_modules",
        "FIG. 3-1 · MODULE MAP",
        "服务端 11 个业务模块划分与依赖边界图",
        kind="plate",
    )

    bus = canvas.panel(
        44,
        102,
        1512,
        78,
        "app.ts · HTTP 装配总线",
        role="server",
        subtitle="Express 4 · Node 22",
    )
    bus_pills = [
        ("/api/health", True),
        ("JWT 鉴权", False),
        ("限流", False),
        ("单账号并发锁", False),
        ("统一响应 { code, data, message }", False),
        ("挂载 9 个路由模块", False),
    ]
    px = bus.x + 18
    for text, mono in bus_pills:
        p = canvas.pill(
            px,
            bus.y + 54,
            text,
            role="neutral",
            anchor="left",
            size=15.0,
            mono=mono,
        )
        px = p.x2 + 16

    col1 = canvas.panel(44, 198, 326, 474, "账号与内容目录", role="neutral")
    col2 = canvas.panel(388, 198, 326, 474, "商讨与路线规划", role="neutral")
    col3 = canvas.panel(
        732,
        198,
        400,
        474,
        "版本、分组与地图",
        role="neutral",
        subtitle="map 不反向依赖 planner",
    )
    leaf = canvas.panel(
        1150,
        198,
        406,
        474,
        "内部能力叶模块（无独立 HTTP 路由）",
        role="neutral",
    )

    for panel_box in (col1, col2, col3):
        canvas.edge(
            [(panel_box.cx, bus.y2), (panel_box.cx, panel_box.y)],
            kind="call",
        )

    auth = canvas.card(
        58,
        242,
        298,
        110,
        "server",
        "auth",
        ["/api/auth · requireAuth", "scrypt + JWT · 归属校验"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    experience = canvas.card(
        58,
        397,
        298,
        110,
        "server",
        "experience",
        ["发现 / 社区 / 管理三组路由", "审核 · 举报 · 限号 · 审计"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    content = canvas.card(
        58,
        552,
        298,
        110,
        "server",
        "content",
        ["/api/attractions · /api/guides", "只读景点与讲解目录"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )

    condition = canvas.card(
        402,
        242,
        298,
        110,
        "server",
        "condition",
        ["/api/condition · 条件集", "DRAFT/CONFIRMED · 确认门禁"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    dialog = canvas.card(
        402,
        397,
        298,
        110,
        "server",
        "dialog",
        ["/api/dialog · 消息/字段", "规则 + 模型抽取 · 30/min"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    planner = canvas.card(
        402,
        552,
        298,
        110,
        "server",
        "planner",
        ["/api/plan · 生成/重算/采用", "调用 MapProvider 与 validator"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )

    planning = canvas.card(
        746,
        242,
        372,
        110,
        "server",
        "planning",
        ["/api/planning · 当前草稿", "/api/journeys · 旅行分组列表"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    tripplan = canvas.card(
        746,
        397,
        372,
        110,
        "server",
        "tripplan",
        ["/api/trips · 保存/读取/刷新", "不可变版本 · 幂等 · 复核"],
        badge="HTTP",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    map_node = canvas.card(
        746,
        552,
        372,
        110,
        "server",
        "map",
        [],
        badge="/api/map",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    map_p1 = canvas.pill(
        map_node.x + 18,
        map_node.y + 58,
        "MapProvider",
        role="neutral",
        anchor="left",
        size=15.0,
        mono=True,
    )
    canvas.pill(
        map_p1.x2 + 8,
        map_node.y + 58,
        "LocalMapProvider",
        role="neutral",
        anchor="left",
        size=15.0,
        mono=True,
    )
    canvas.pill(
        map_node.x + 18,
        map_node.y + 87,
        "AmapMapProvider",
        role="neutral",
        anchor="left",
        size=15.0,
        mono=True,
    )

    model_node = canvas.card(
        1164,
        262,
        378,
        176,
        "neutral",
        "model",
        [
            "OpenAI 兼容 /chat/completions",
            "模型降级链 · 进程内熔断",
            "JSON 条件抽取严格校验",
            "无独立路由 · 状态经 /api/health",
        ],
        badge="LEAF",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    validator = canvas.card(
        1164,
        466,
        378,
        176,
        "neutral",
        "validator",
        [
            "对完整行程做独立硬约束校验",
            "时长 · 预算 · 步行 · 开放 · 禁宠 · 方式",
            "不信任 planner 中间态",
            "纯叶模块：不依赖 planner 或 map",
        ],
        badge="LEAF",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )

    canvas.edge(
        [auth.port("bottom", 0.5), experience.port("top", 0.5)],
        kind="call",
        label="鉴权 ↔ 账号限制",
        start_marker="arrow",
        end_marker="arrow",
    )
    canvas.edge(
        [planning.port("bottom", 0.5), tripplan.port("top", 0.5)],
        kind="call",
        label="当前草稿 ↔ 旅行分组",
        start_marker="arrow",
        end_marker="arrow",
    )
    canvas.edge(
        [planner.port("right", 0.5), map_node.port("left", 0.5)],
        kind="flow",
    )

    infra = canvas.panel(
        44,
        682,
        1512,
        164,
        "持久化基础设施带",
        role="neutral",
        subtitle="SQLite WAL · data/media",
    )
    canvas.card(
        60,
        726,
        650,
        108,
        "storage",
        "SQLite 24 表 · askway.db",
        [
            "核心 13 表 + 体验/治理 11 表 · user_version=4",
            "WAL · foreign_keys=ON · 追加迁移保留存量",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    canvas.card(
        726,
        726,
        430,
        108,
        "storage",
        "data/media 磁盘目录",
        [
            "净化后图片按服务端 ID 命名并独立落盘",
            "不存外部地图几何与供应商字段",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    canvas.note(
        1172,
        726,
        372,
        108,
        "数据边界",
        ["业务库不存 Key 与签名私钥", "外部地图几何与供应商字段不落库"],
        role="security",
        size=15.5,
    )

    canvas.legend(
        44,
        866,
        ["server", "neutral", "storage", "security", "edge_call", "edge_flow"],
        cols=6,
    )
    return canvas


def _fig3_2_architecture() -> Canvas:
    canvas = Canvas(
        "fig3_2_architecture",
        "FIG. 3-2 · SYSTEM ARCHITECTURE",
        "四端运行形态、技术架构与降级部署图",
        kind="plate",
    )

    client_panel = canvas.panel(
        44,
        106,
        420,
        740,
        "客户端 · 三形态接入",
        role="client",
        subtitle="统一访问局域网后端",
    )
    server_panel = canvas.panel(
        504,
        106,
        616,
        740,
        "统一局域网后端",
        role="server",
        subtitle="Node 22 · Express 4 · :3000",
    )
    right_panel = canvas.panel(
        1160,
        106,
        396,
        740,
        "存储与外部降级",
        role="neutral",
        subtitle="本地优先 · 可降级",
    )

    web = canvas.card(
        58,
        200,
        392,
        164,
        "client",
        "Web 规划端",
        [
            "React 18 · Vite 5 · MUI 5",
            "默认 :5173 · /api 代理至 :3000",
            "Token 存 localStorage · 主题/字号本地",
            "无独立业务数据库",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    desktop = canvas.card(
        58,
        408,
        392,
        164,
        "client",
        "Windows Desktop",
        [
            "Electron 45 · 本地随机端口代理",
            "connection.json 保存 serviceUrl/port",
            "按服务 URL 独立 partition",
            "不建业务 DB · 仅转发 /api",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    android = canvas.card(
        58,
        616,
        392,
        164,
        "client",
        "Android 现场端",
        [
            "Kotlin · Retrofit/OkHttp · 高德 SDK",
            "默认 10.0.2.2:3000 · 可改局域网",
            "Room v3 三表：进度 / 快照 / 状态",
            "仅以已下载且核验资料离线执行",
        ],
        title_size=18.0,
        body_size=15.5,
    )

    entry = canvas.card(
        518,
        164,
        588,
        136,
        "server",
        "HTTP 入口与装配",
        [
            "app.ts 装配 11 个业务模块",
            "/api/health · CORS · 统一响应 { code, data, message }",
            "JWT 鉴权 · 限流 · 单账号并发锁",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    boundary = canvas.card(
        518,
        326,
        588,
        136,
        "neutral",
        "监听与反代边界",
        [
            "HOST：开发 0.0.0.0 / 生产 127.0.0.1",
            "Caddy v2 反代 · 防伪造 X-Forwarded-For",
            "非回环直连拒绝 · 对外部署需 HTTPS",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    modules = canvas.card(
        518,
        488,
        588,
        176,
        "server",
        "11 个业务模块",
        [
            "9 个 HTTP 路由模块",
            "auth · condition · content · dialog · experience",
            "map · planner · planning · tripplan",
            "2 个内部叶模块：model · validator",
        ],
        title_size=18.0,
        body_size=15.5,
    )
    health = canvas.note(
        518,
        690,
        588,
        120,
        "健康检查 /api/health",
        [
            "报告版本 0.5.0 · mapProvider.kind · modelAvailable",
            "模型降级链与熔断快照 · 无 Key 不阻断服务",
        ],
        role="neutral",
        size=15.5,
    )

    sqlite_card = canvas.card(
        1174,
        150,
        368,
        130,
        "storage",
        "SQLite 24 表",
        [
            "核心 13 表 + 体验/治理 11 表",
            "WAL · 外键开启 · user_version=4",
            "data/media 存净化后图片",
        ],
        badge="WAL",
        title_size=18.0,
        body_size=15.5,
    )
    amap_card = canvas.card(
        1174,
        296,
        368,
        130,
        "external",
        "高德 Web API",
        [
            "地理编码 · 路线 · POI · 沿途检索",
            "缺 Key/失败 → 本地估算与自绘",
            "外部几何与专有字段不落库",
        ],
        badge="AMAP",
        title_size=18.0,
        body_size=15.5,
    )
    llm_card = canvas.card(
        1174,
        442,
        368,
        130,
        "external",
        "OpenAI 兼容 LLM",
        [
            "条件抽取 · 解释与调整建议",
            "模型降级链 · 5 分钟熔断冷却",
            "无 Key 时回退规则引擎",
        ],
        badge="LLM",
        title_size=18.0,
        body_size=15.5,
    )
    fallback_card = canvas.card(
        1174,
        588,
        368,
        114,
        "external",
        "无 Key 双降级",
        [
            "模型降级规则引擎 · 地图回退本地估算",
            "无 Key 仍可商讨、生成估算并保存",
        ],
        badge="FALLBACK",
        title_size=18.0,
        body_size=15.5,
    )
    security_card = canvas.card(
        1174,
        718,
        368,
        114,
        "security",
        "安全边界",
        [
            "高德几何与供应商专有字段绝不落库",
            "保存仅存自有估算与用户已确认事实",
        ],
        title_size=18.0,
        body_size=15.5,
    )

    for client_node in (web, desktop, android):
        canvas.edge(
            [
                client_node.port("right", 0.5),
                (server_panel.x, client_node.cy),
            ],
            kind="flow",
        )

    canvas.edge(
        [(server_panel.x2, sqlite_card.cy), (sqlite_card.x, sqlite_card.cy)],
        kind="flow",
        start_marker="arrow",
        end_marker="arrow",
    )
    for external_card in (amap_card, llm_card, fallback_card):
        canvas.edge(
            [
                (server_panel.x2, external_card.cy),
                (external_card.x, external_card.cy),
            ],
            kind="fallback",
        )

    canvas.legend(
        44,
        868,
        [
            "client",
            "server",
            "storage",
            "external",
            "security",
            "edge_flow",
            "edge_fallback",
        ],
        cols=7,
    )
    return canvas


def _place_erd(
    canvas: Canvas,
    slot_x: float,
    slot_y: float,
    slot_h: float,
    table: str,
    fields: list[tuple[str, str] | str],
    *,
    width: float = 286,
    role: str = "storage",
    badge: str | None = None,
) -> object:
    height = 50 + 25 * len(fields)
    y = slot_y + (slot_h - height) / 2.0
    return canvas.erd_table(
        slot_x,
        y,
        width,
        height,
        table,
        fields,
        role=role,
        badge=badge,
    )


def _fig3_3_er_core() -> Canvas:
    canvas = Canvas(
        "fig3_3_er_core",
        "FIG. 3-3 · CORE ERD",
        "核心规划与行程域数据库 E-R 图（13 表）",
        kind="plate",
    )

    col_x = [45, 453, 861, 1269]
    row_y = [116, 308, 500, 692]
    slot_h = 150

    pd = _place_erd(
        canvas,
        col_x[0],
        row_y[0],
        slot_h,
        "PLANNING_DRAFT",
        [
            ("PK", "user_id · FK USER"),
            ("FK", "journey_id · UNIQUE"),
        ],
    )
    pref = _place_erd(
        canvas,
        col_x[1],
        row_y[0],
        slot_h,
        "PREFERENCE",
        [
            ("PK", "pref_id · TEXT"),
            ("FK", "user_id → USER"),
            ("COL", "route_stops · JSON"),
            ("COL", "status · 草稿/已确认"),
        ],
    )
    jg = _place_erd(
        canvas,
        col_x[2],
        row_y[0],
        slot_h,
        "JOURNEY_GROUP",
        [
            ("PK", "journey_id · TEXT"),
            ("FK", "user_id → USER"),
            ("UK", "pref_id → PREFERENCE"),
            ("COL", "title · updated_at"),
        ],
    )
    tv = _place_erd(
        canvas,
        col_x[3],
        row_y[0],
        slot_h,
        "TRIP_VERSION",
        [
            ("PK", "version_id · TEXT"),
            ("FK", "user_id / journey_id"),
            ("COL", "version_no · INTEGER"),
            ("COL", "status · 已确认"),
        ],
    )

    pa = _place_erd(
        canvas,
        col_x[0],
        row_y[1],
        slot_h,
        "PLAN_ADOPTION",
        [
            ("PK", "token_id · SHA-256"),
            ("FK", "user_id → USER"),
            ("COL", "before/after · JSON"),
            ("COL", "expires_at · 15 min"),
        ],
    )
    user = _place_erd(
        canvas,
        col_x[1],
        row_y[1],
        slot_h,
        "USER",
        [
            ("PK", "user_id · TEXT"),
            ("UK", "account · TEXT"),
            ("COL", "pwd_hash / pwd_salt"),
            ("COL", "nickname"),
        ],
    )
    pm = _place_erd(
        canvas,
        col_x[2],
        row_y[1],
        slot_h,
        "PLANNING_MESSAGE",
        [
            ("PK", "message_order · INT"),
            ("FK", "user_id → USER"),
            ("FK", "journey_id · TEXT"),
            ("FK", "pref_id · TEXT"),
        ],
    )
    tsr = _place_erd(
        canvas,
        col_x[3],
        row_y[1],
        slot_h,
        "TRIP_SAVE_RECEIPT",
        [
            ("PK", "token_id · SHA-256"),
            ("FK", "user_id → USER"),
            ("FK", "version_id · TEXT"),
            ("COL", "condition_key"),
        ],
    )

    pu = _place_erd(
        canvas,
        col_x[0],
        row_y[2],
        slot_h,
        "PLAN_UNDO",
        [
            ("PK", "token_id · SHA-256"),
            ("FK", "user_id → USER"),
            ("COL", "before/after · JSON"),
            ("COL", "expires_at · 15 min"),
        ],
    )
    ta = _place_erd(
        canvas,
        col_x[2],
        row_y[2],
        slot_h,
        "TRIP_ACTIVITY",
        [
            ("PK", "activity_id · TEXT"),
            ("FK", "version_id · TEXT"),
            ("FK", "attraction_id · TEXT"),
            ("COL", "seq · leg_mode"),
        ],
    )
    gc = _place_erd(
        canvas,
        col_x[3],
        row_y[2],
        slot_h,
        "GUIDE_CONTENT",
        [
            ("PK", "content_id · TEXT"),
            ("FK", "attraction_id · TEXT"),
            ("COL", "audio_url · text"),
            ("COL", "trigger_radius"),
        ],
    )

    migration = _place_erd(
        canvas,
        col_x[0],
        row_y[3],
        slot_h,
        "DATA_MIGRATION",
        [
            ("PK", "migration_id · TEXT"),
            ("COL", "applied_at · ISO8601"),
        ],
        role="neutral",
        badge="独立",
    )
    attraction = _place_erd(
        canvas,
        col_x[2],
        row_y[3],
        slot_h,
        "ATTRACTION",
        [
            ("PK", "attraction_id · TEXT"),
            ("COL", "lat/lng · GCJ02"),
            ("COL", "verify_status"),
            ("COL", "fee_info · 未知≠免费"),
        ],
    )

    canvas.note(
        col_x[1],
        row_y[2],
        286,
        150,
        "域分组索引",
        [
            "账号与商讨：5 表（含草稿/消息）",
            "内容目录：2 表（景点/讲解）",
            "版本与凭证：5 表（版本/回执）",
            "独立技术表：DATA_MIGRATION",
        ],
        role="neutral",
        size=15.0,
    )
    canvas.note(
        col_x[1],
        row_y[3] + 25,
        286,
        100,
        "独立迁移记录表",
        ["仅登记已执行迁移 ID 与时间。", "无业务外键，不参与业务连线。"],
        role="neutral",
        size=15.0,
    )
    canvas.note(
        col_x[3],
        row_y[3],
        286,
        150,
        "读取与快照边界",
        [
            "TRIP_ACTIVITY / GUIDE_CONTENT",
            "读取时按 attraction_id 聚合。",
            "高德几何与供应商字段不落库。",
        ],
        role="security",
        size=15.0,
    )

    canvas.edge(
        [(user.cx - 50, pref.y2), (user.cx - 50, user.y)],
        kind="fk",
    )
    canvas.edge(
        [
            (1000, jg.y2),
            (1000, 282),
            (650, 282),
            (650, user.y),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (1050, pm.y),
            (1050, jg.y2),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (1450, tv.y2),
            (1450, 298),
            (700, 298),
            (700, user.y),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (pd.x2, 191),
            (385, 191),
            (385, 350),
            (user.x, 350),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (pd.cx, pd.y),
            (pd.cx, 102),
            (jg.cx, 102),
            (jg.cx, jg.y),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (pm.x, 340),
            (800, 340),
            (800, 240),
            (pref.x2, 240),
        ],
        kind="fk",
    )
    canvas.edge(
        [(pm.x, 410), (user.x2, 410)],
        kind="fk",
    )
    canvas.edge(
        [(jg.x, 200), (pref.x2, 200)],
        kind="fk",
    )
    canvas.edge(
        [(tv.x, 200), (jg.x2, 200)],
        kind="fk",
    )
    canvas.edge(
        [(ta.x2, 560), (1207, 560), (1207, 250), (tv.x, 250)],
        kind="fk",
    )
    canvas.edge(
        [(tsr.cx - 40, tsr.y), (tsr.cx - 40, tv.y2)],
        kind="fk",
    )
    canvas.edge(
        [
            (tsr.x2 - 90, tsr.y2),
            (tsr.x2 - 90, 478),
            (680, 478),
            (680, user.y2),
        ],
        kind="fk",
    )
    canvas.edge(
        [(pa.x2, 390), (user.x, 390)],
        kind="fk",
    )
    canvas.edge(
        [
            (pu.x2, 560),
            (390, 560),
            (390, 430),
            (user.x, 430),
        ],
        kind="fk",
    )
    canvas.edge(
        [(ta.cx, ta.y2), (attraction.cx, attraction.y)],
        kind="fk",
    )
    canvas.edge(
        [
            (gc.x, 600),
            (1230, 600),
            (1230, 672),
            (attraction.x2 - 46, 672),
            (attraction.x2 - 46, attraction.y),
        ],
        kind="fk",
    )

    canvas.legend(
        45,
        876,
        ["storage", "neutral", "security", "edge_fk"],
        cols=4,
    )
    return canvas


def _fig3_4_er_experience() -> Canvas:
    canvas = Canvas(
        "fig3_4_er_experience",
        "FIG. 3-4 · EXPERIENCE ERD",
        "发现、社区与内容治理域数据库 E-R 图（11 表）",
        kind="plate",
    )

    left_x, mid_x, right_x = 72, 584, 1110
    table_w = 332
    right_w = 432

    user = _place_erd(
        canvas,
        left_x,
        120,
        125,
        "USER",
        [
            ("PK", "user_id · TEXT"),
            ("UK", "account · TEXT"),
            ("COL", "nickname"),
        ],
        width=table_w,
        role="neutral",
        badge="REF",
    )
    access = _place_erd(
        canvas,
        left_x,
        265,
        125,
        "ACCOUNT_ACCESS",
        [
            ("PK", "user_id · FK USER"),
            ("CK", "role · USER/ADMIN"),
            ("CK", "restricted · 0/1"),
        ],
        width=table_w,
    )
    article = _place_erd(
        canvas,
        left_x,
        410,
        150,
        "DISCOVER_ARTICLE",
        [
            ("PK", "id · TEXT"),
            ("COL", "stops · JSON"),
            ("CK", "status · PUBLISHED"),
            ("COL", "version · INTEGER"),
        ],
        width=table_w,
    )
    application = _place_erd(
        canvas,
        left_x,
        580,
        125,
        "DISCOVER_APPLICATION",
        [
            ("PK", "user_id"),
            ("PK", "request_id"),
            ("COL", "request_hash"),
        ],
        width=table_w,
    )
    favorite = _place_erd(
        canvas,
        left_x,
        725,
        125,
        "CONTENT_FAVORITE",
        [
            ("PK", "user_id"),
            ("PK", "target_type"),
            ("PK", "target_id"),
        ],
        width=table_w,
    )

    post = _place_erd(
        canvas,
        mid_x,
        120,
        125,
        "COMMUNITY_POST",
        [
            ("PK", "id · TEXT"),
            ("FK", "user_id · TEXT"),
            ("CK", "status · PENDING"),
        ],
        width=table_w,
    )
    comment = _place_erd(
        canvas,
        mid_x,
        268,
        150,
        "COMMUNITY_COMMENT",
        [
            ("PK", "id · TEXT"),
            ("FK", "post_id · TEXT"),
            ("FK", "user_id · TEXT"),
            ("FK", "parent_id · 自引用"),
        ],
        width=table_w,
    )
    like = _place_erd(
        canvas,
        mid_x,
        440,
        125,
        "COMMUNITY_LIKE",
        [
            ("PK", "user_id"),
            ("PK", "post_id"),
            ("COL", "created_at"),
        ],
        width=table_w,
    )
    post_media = _place_erd(
        canvas,
        mid_x,
        588,
        125,
        "COMMUNITY_POST_MEDIA",
        [
            ("PK", "post_id"),
            ("PK", "media_id"),
            ("COL", "seq · INTEGER"),
        ],
        width=table_w,
    )
    media = _place_erd(
        canvas,
        mid_x,
        735,
        125,
        "COMMUNITY_MEDIA",
        [
            ("PK", "id · TEXT"),
            ("FK", "user_id · TEXT"),
            ("COL", "filename · bytes"),
        ],
        width=table_w,
    )

    report = _place_erd(
        canvas,
        right_x,
        120,
        150,
        "COMMUNITY_REPORT",
        [
            ("PK", "id · TEXT"),
            ("FK", "user_id · TEXT"),
            ("COL", "target_type + target_id"),
            ("CK", "status · OPEN"),
        ],
        width=right_w,
    )
    audit = _place_erd(
        canvas,
        right_x,
        296,
        125,
        "CONTENT_AUDIT",
        [
            ("PK", "id · TEXT"),
            ("FK", "actor_id · TEXT"),
            ("COL", "action · target_id"),
        ],
        width=right_w,
    )
    media_card = canvas.card(
        right_x,
        452,
        right_w,
        112,
        "storage",
        "data/media",
        ["净化后图片磁盘目录", "filename：<id>.<jpg|png|webp>"],
        badge="disk",
        mono_title=True,
        title_size=18.0,
        body_size=15.5,
    )
    logical_note = canvas.note(
        right_x,
        592,
        right_w,
        None,
        "逻辑关联说明",
        [
            "CONTENT_FAVORITE / COMMUNITY_REPORT 通过 target_type + target_id 逻辑关联文章、帖子或评论，无物理外键。",
            "DISCOVER_ARTICLE.stops JSON 逻辑引用 ATTRACTION，读取时校验目录 ID。",
            "COMMUNITY_MEDIA.filename 指向 data/media 磁盘文件，数据库仅存元数据。",
        ],
        role="security",
        size=16.0,
    )

    canvas.edge(
        [(access.cx, access.y), (user.cx, user.y2)],
        kind="fk",
    )
    canvas.edge(
        [
            (application.x, 643),
            (64, 643),
            (64, 183),
            (user.x, 183),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (favorite.x2, 793),
            (425, 793),
            (425, 223),
            (user.x2, 223),
        ],
        kind="fk",
    )
    canvas.edge(
        [(post.x, 138), (user.x2, 138)],
        kind="fk",
    )
    canvas.edge(
        [
            (comment.x, 298),
            (515, 298),
            (515, 158),
            (user.x2, 158),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (like.x, 468),
            (485, 468),
            (485, 178),
            (user.x2, 178),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (media.x, 768),
            (455, 768),
            (455, 198),
            (user.x2, 198),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (report.x, 193),
            (1050, 193),
            (1050, 110),
            (user.cx + 40, 110),
            (user.cx + 40, user.y),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (audit.x, 358),
            (1030, 358),
            (1030, 104),
            (user.cx, 104),
            (user.cx, user.y),
        ],
        kind="fk",
    )
    canvas.edge(
        [(comment.cx, comment.y), (comment.cx, post.y2)],
        kind="fk",
    )
    canvas.edge(
        [
            (like.x2, 528),
            (945, 528),
            (945, 208),
            (post.x2, 208),
        ],
        kind="fk",
    )
    canvas.edge(
        [
            (post_media.x2, 698),
            (965, 698),
            (965, 233),
            (post.x2, 233),
        ],
        kind="fk",
    )
    canvas.edge(
        [(post_media.cx, post_media.y2), (media.cx, media.y)],
        kind="fk",
    )
    canvas.edge(
        [
            (comment.x, 318),
            (comment.x - 20, 318),
            (comment.x - 20, 398),
            (comment.x, 398),
        ],
        kind="fk",
    )

    canvas.edge(
        [
            (favorite.x, 768),
            (50, 768),
            (50, 528),
            (article.x, 528),
        ],
        kind="logical",
    )
    canvas.edge(
        [
            (favorite.x2, 828),
            (545, 828),
            (545, 158),
            (post.x, 158),
        ],
        kind="logical",
    )
    canvas.edge(
        [(report.x, 148), (post.x2, 148)],
        kind="logical",
    )
    canvas.edge(
        [
            (report.x, 238),
            (1000, 238),
            (1000, 348),
            (comment.x2, 348),
        ],
        kind="logical",
    )
    canvas.edge(
        [
            (media.x2, 808),
            (1070, 808),
            (1070, 528),
            (media_card.x, 528),
        ],
        kind="logical",
    )

    canvas.legend(
        44,
        880,
        ["storage", "neutral", "security", "edge_fk", "edge_logical"],
        cols=5,
    )
    return canvas


def main() -> None:
    builders = [
        ("fig2_1_use_case", _fig2_1_use_case),
        ("fig2_2_activity", _fig2_2_activity),
        ("fig3_1_modules", _fig3_1_modules),
        ("fig3_2_architecture", _fig3_2_architecture),
        ("fig3_3_er_core", _fig3_3_er_core),
        ("fig3_4_er_experience", _fig3_4_er_experience),
    ]
    for fig_id, builder in builders:
        canvas = builder()
        canvas.validate(strict=True)
        svg_path = OUTPUT_DIR / f"{fig_id}.svg"
        png_path = OUTPUT_DIR / f"{fig_id}.png"
        width, height = canvas.save(svg_path, png_path, zoom=2, strict=True)
        print(f"OK {fig_id}: SVG {canvas.width}x{canvas.height} | PNG {width}x{height}")


if __name__ == "__main__":
    main()
