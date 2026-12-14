#!/usr/bin/env python3
"""生成 AskWay 0.5.0 结项报告的 8 张详细设计图（类图与双区序列图）。"""

from __future__ import annotations

from pathlib import Path
import sys

import theme


ROOT = Path(__file__).resolve().parent

CARD_STD = {
    "title_size": 18.0,
    "body_size": 15.6,
    "padding": 10.0,
}
CARD_DENSE = {
    "title_size": 17.0,
    "body_size": 15.5,
    "padding": 10.0,
}
CARD_SMALL = {
    "title_size": 16.0,
    "body_size": 15.2,
    "padding": 8.0,
}
CARD_TINY = {
    "title_size": 15.5,
    "body_size": 15.2,
    "padding": 8.0,
}


def make_canvas(fig_id: str, subtitle: str | None = None) -> theme.Canvas:
    meta = theme.FIG_META[fig_id]
    return theme.Canvas(
        fig_id,
        meta["eyebrow"],
        meta["title"],
        kind="plate",
        subtitle=subtitle,
    )


def ensure_bottom(node: theme.Node, limit: float, context: str) -> None:
    if node.y2 > limit + 0.5:
        raise theme.LayoutError(
            f"{context} 超出预留区域: {node.label!r} y2={node.y2:.1f} > {limit:.1f}"
        )


def bounded_note(
    canvas: theme.Canvas,
    x: float,
    y: float,
    w: float,
    max_y: float,
    title: str,
    lines: list[str],
    *,
    role: str = "neutral",
    size: float = 15.5,
) -> theme.Node:
    node = canvas.note(x, y, w, None, title, lines, role=role, size=size)
    ensure_bottom(node, max_y, f"注记 {title}")
    return node


def seq_note(
    canvas: theme.Canvas,
    frame: theme.BBox,
    title: str,
    lines: list[str],
    *,
    role: str = "neutral",
) -> theme.Node:
    return bounded_note(
        canvas,
        frame.x2 - 270.0,
        frame.y + 40.0,
        246.0,
        frame.y2 - 10.0,
        title,
        lines,
        role=role,
        size=15.2,
    )


def seq_legend(canvas: theme.Canvas) -> None:
    canvas.legend(
        40.0,
        914.0,
        [
            "client",
            "server",
            "storage",
            "security",
            "edge_call",
            "edge_return",
            "edge_flow",
        ],
        cols=7,
    )


def render_fig4_1() -> theme.Canvas:
    c = make_canvas(
        "fig4_1_class_auth",
        subtitle="同一 LAN Node 服务 · 三端连接隔离",
    )

    desktop_panel = c.panel(
        40.0,
        96.0,
        400.0,
        784.0,
        "Windows Desktop · Electron 45",
        role="client",
        subtitle="本地代理",
    )
    server_panel = c.panel(
        524.0,
        96.0,
        500.0,
        784.0,
        "Server · Node 22 / Express",
        role="server",
        subtitle="11 模块 · SQLite",
    )
    android_panel = c.panel(
        1108.0,
        96.0,
        452.0,
        784.0,
        "Android · Kotlin / Room",
        role="client",
        subtitle="LAN API",
    )

    d_y = 140.0
    d_x = 54.0
    d_w = 372.0
    d_row_w = 181.0
    d_row_gap = 10.0

    settings = c.card(
        d_x,
        d_y,
        d_row_w,
        None,
        "client",
        "设置窗口",
        ["输入/校验根地址", "确认后切换"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    product = c.card(
        d_x + d_row_w + d_row_gap,
        d_y,
        d_row_w,
        None,
        "client",
        "产品窗口",
        ["隔离服务 partition", "sandbox 禁用 Node"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    d_row_bottom = max(settings.y2, product.y2)

    main_mod = c.card(
        d_x,
        d_row_bottom + 14.0,
        d_w,
        None,
        "server",
        "main.cjs",
        [
            "IPC 信任边界 / 单实例锁",
            "窗口生命周期 / 外链确认",
            "原子写 connection.json",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    conn_mod = c.card(
        d_x,
        main_mod.y2 + 14.0,
        d_w,
        None,
        "server",
        "connection.cjs",
        [
            "normalizeServiceUrl / servicePartition",
            "checkService 7 s：GET /api/health",
            "createLocalProxy：127.0.0.1 随机端口",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    conn_json = c.card(
        d_x,
        conn_mod.y2 + 14.0,
        d_w,
        None,
        "storage",
        "connection.json",
        [
            "{ serviceUrl, port } 原子写盘",
            "写盘失败保留旧连接与窗口",
        ],
        **CARD_DENSE,
    )
    bounded_note(
        c,
        d_x,
        conn_json.y2 + 14.0,
        d_w,
        872.0,
        "本地秘密 Cookie",
        [
            "askway-desktop · HttpOnly",
            "SameSite=Strict · 转发前验 Cookie",
            "剥离 cookie / origin / referer",
        ],
        role="security",
    )
    bounded_note(
        c,
        d_x,
        802.0,
        d_w,
        872.0,
        "桌面端数据边界",
        ["不建业务数据库；上游断线返回统一 503"],
        role="neutral",
    )

    c.ortho(
        settings.port("bottom", 0.5, gap=2.0),
        main_mod.port("top", 0.24, gap=2.0),
        kind="call",
    )
    c.ortho(
        product.port("bottom", 0.5, gap=2.0),
        main_mod.port("top", 0.76, gap=2.0),
        kind="call",
    )
    c.ortho(main_mod.port("bottom", 0.5, gap=2.0), conn_mod.port("top", 0.5, gap=2.0), kind="call")
    c.ortho(conn_mod.port("bottom", 0.5, gap=2.0), conn_json.port("top", 0.5, gap=2.0), kind="call")

    s_x = 538.0
    s_w = 472.0
    s_y = 140.0

    auth_routes = c.card(
        s_x,
        s_y,
        s_w,
        None,
        "server",
        "auth/routes.ts",
        [
            "authRouter · 30/min 限流",
            "POST /register · /login · GET /me",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    auth_middleware = c.card(
        s_x,
        auth_routes.y2 + 14.0,
        s_w,
        None,
        "server",
        "auth/middleware.ts",
        [
            "requireAuth / optionalAuth（Bearer）",
            "验签后逐请求 requireActiveAccount",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    auth_service = c.card(
        s_x,
        auth_middleware.y2 + 14.0,
        s_w,
        None,
        "server",
        "auth/service.ts",
        [
            "register / login / verifyToken / ensureOwnership",
            "scrypt 16B 盐 → 64B 哈希；JWT HS256 7d",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    access_mod = c.card(
        s_x,
        auth_service.y2 + 14.0,
        s_w,
        None,
        "security",
        "experience/access.ts",
        [
            "accountAccess / assertAdmin · USER/ADMIN",
            "不存在 1002；restricted=1 → 1003",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )

    store_w = (s_w - 10.0) / 2.0
    user_table = c.card(
        s_x,
        access_mod.y2 + 14.0,
        store_w,
        None,
        "storage",
        "USER",
        ["PK user_id · account", "pwd_hash / pwd_salt"],
        **CARD_DENSE,
    )
    access_table = c.card(
        s_x + store_w + 10.0,
        access_mod.y2 + 14.0,
        store_w,
        None,
        "storage",
        "ACCOUNT_ACCESS",
        ["user_id → USER", "role · restricted"],
        **CARD_DENSE,
    )
    bounded_note(
        c,
        s_x,
        max(user_table.y2, access_table.y2) + 12.0,
        s_w,
        872.0,
        "认证与权限边界",
        [
            "scrypt 16B 盐 / 64B 哈希；JWT HS256 7d",
            "requireActiveAccount / assertAdmin 逐请求校验",
        ],
        role="security",
    )

    c.ortho(
        auth_routes.port("bottom", 0.5, gap=2.0),
        auth_middleware.port("top", 0.5, gap=2.0),
        kind="call",
    )
    c.ortho(
        auth_middleware.port("bottom", 0.5, gap=2.0),
        auth_service.port("top", 0.5, gap=2.0),
        kind="call",
    )
    c.ortho(
        auth_service.port("bottom", 0.5, gap=2.0),
        access_mod.port("top", 0.5, gap=2.0),
        kind="call",
    )
    c.ortho(
        access_mod.port("bottom", 0.25, gap=2.0),
        user_table.port("top", 0.5, gap=2.0),
        kind="security",
    )
    c.ortho(
        access_mod.port("bottom", 0.75, gap=2.0),
        access_table.port("top", 0.5, gap=2.0),
        kind="security",
    )

    a_x = 1122.0
    a_w = 424.0
    a_y = 140.0
    a_row_w = (a_w - 10.0) / 2.0

    account_fragment = c.card(
        a_x,
        a_y,
        a_w,
        None,
        "client",
        "AccountFragment",
        [
            "authenticate / render / request",
            "showServerDialog / readCacheStatus",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    app_prefs = c.card(
        a_x,
        account_fragment.y2 + 8.0,
        a_row_w,
        None,
        "client",
        "AppPrefs",
        ["session · install", "clear · setServer"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    session_scope = c.card(
        a_x + a_row_w + 10.0,
        account_fragment.y2 + 8.0,
        a_row_w,
        None,
        "client",
        "SessionScope",
        ["normalizeOrigin", "sha256(origin+userId)"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    a_row_two_bottom = max(app_prefs.y2, session_scope.y2)

    api_client = c.card(
        a_x,
        a_row_two_bottom + 8.0,
        a_row_w,
        None,
        "client",
        "ApiClient",
        ["createService", "Bearer / 禁重定向"],
        stereotype="«object»",
        **CARD_DENSE,
    )
    askway_api = c.card(
        a_x + a_row_w + 10.0,
        a_row_two_bottom + 8.0,
        a_row_w,
        None,
        "client",
        "AskWayApi",
        ["Retrofit 接口", "auth · trips"],
        stereotype="«interface»",
        **CARD_DENSE,
    )
    a_row_three_bottom = max(api_client.y2, askway_api.y2)

    trip_repository = c.card(
        a_x,
        a_row_three_bottom + 8.0,
        a_w,
        None,
        "client",
        "TripRepository",
        [
            "login / register / health",
            "fetchLatest / buildSnapshot",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    trip_cache = c.card(
        a_x,
        trip_repository.y2 + 8.0,
        a_w,
        None,
        "client",
        "TripCacheRepository",
        [
            "history / restore / cacheLatest",
            "select(snapshot) · Room 3 表",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    bounded_note(
        c,
        a_x,
        trip_cache.y2 + 8.0,
        a_w,
        872.0,
        "会话与缓存边界",
        [
            "会话绑定 origin + userId，切号推进代次",
            "Token 在 askway_prefs",
            "缓存按 scopeKey 隔离",
        ],
        role="security",
    )

    c.ortho(
        conn_mod.port("right", 0.5, gap=4.0),
        (server_panel.x, conn_mod.cy),
        kind="call",
        label="HTTP",
        label_at=0.5,
    )
    c.ortho(
        api_client.port("left", 0.5, gap=4.0),
        (server_panel.x2, api_client.cy),
        kind="call",
        label="HTTP",
        label_at=0.5,
    )

    c.legend(
        40.0,
        892.0,
        [
            "client",
            "server",
            "storage",
            "external",
            "security",
            "edge_call",
            "edge_flow",
            "boundary",
        ],
        cols=4,
    )
    return c


def render_fig4_2() -> theme.Canvas:
    c = make_canvas(
        "fig4_2_seq_auth",
        subtitle="Android 登录拦截 · Desktop 安全切换",
    )

    frame_a_box = theme.BBox(40.0, 96.0, 1520.0, 394.0)
    c.sequence_frame(
        40.0,
        96.0,
        1520.0,
        394.0,
        "A · Android 登录与受限拦截",
        [
            ("a_account", "AccountFragment", "client"),
            ("a_prefs", "AppPrefs", "client"),
            ("a_repo", "TripRepository", "client"),
            ("a_router", "authRouter", "server"),
            ("a_service", "auth/service", "server"),
            ("a_store", "USER/ACCESS", "storage"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("a_account", 206.0, 456.0, role="client")
    c.seq_activation("a_prefs", 208.0, 228.0, role="client")
    c.seq_activation("a_repo", 252.0, 318.0, role="client")
    c.seq_activation("a_router", 298.0, 364.0, role="server")
    c.seq_activation("a_service", 344.0, 456.0, role="server")
    c.seq_activation("a_store", 390.0, 412.0, role="storage")

    c.seq_message(1, "a_account", "a_prefs", 216.0, "beginAuthentication()", kind="call")
    c.seq_message(2, "a_account", "a_repo", 262.0, "login(account, password)", kind="call")
    c.seq_message(3, "a_repo", "a_router", 308.0, "POST /api/auth/login", kind="call")
    c.seq_message(4, "a_router", "a_service", 354.0, "login(account, password)", kind="call")
    c.seq_message(
        5,
        "a_service",
        "a_store",
        400.0,
        "查 USER + requireActiveAccount",
        kind="security",
    )
    c.seq_message(
        6,
        "a_service",
        "a_account",
        446.0,
        "200 { token, user } / 1003 受限",
        kind="return",
    )

    seq_note(
        c,
        frame_a_box,
        "认证与受限拦截",
        [
            "scrypt：16B 盐 / 64B 哈希",
            "JWT HS256 · 7 天有效",
            "requireActiveAccount",
            "逐请求校验账号是否受限",
            "受限账号统一返回 1003",
            "成功写 askway_prefs",
            "切号推进 epoch 丢弃旧请求",
            "禁止跨账号/跨服务复用会话",
        ],
        role="security",
    )

    frame_b_box = theme.BBox(40.0, 510.0, 1520.0, 396.0)
    c.sequence_frame(
        40.0,
        510.0,
        1520.0,
        396.0,
        "B · Windows Desktop 连接检查与安全切换",
        [
            ("b_settings", "设置页", "client"),
            ("b_main", "main.cjs", "server"),
            ("b_conn", "connection.cjs", "server"),
            ("b_json", "connection.json", "storage"),
            ("b_proxy", "LocalProxy", "server"),
            ("b_remote", "远端 /api/health", "server"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("b_settings", 620.0, 644.0, role="client")
    c.seq_activation("b_main", 620.0, 824.0, role="server")
    c.seq_activation("b_conn", 666.0, 778.0, role="server")
    c.seq_activation("b_json", 758.0, 778.0, role="storage")
    c.seq_activation("b_proxy", 804.0, 870.0, role="server")
    c.seq_activation("b_remote", 712.0, 870.0, role="server")

    c.seq_message(7, "b_settings", "b_main", 630.0, "askway:connect(url)", kind="call")
    c.seq_message(8, "b_main", "b_conn", 676.0, "checkService(url)", kind="call")
    c.seq_message(9, "b_conn", "b_remote", 722.0, "GET /api/health（7 s）", kind="call")
    c.seq_message(10, "b_main", "b_json", 768.0, "saveConfig 原子写盘", kind="flow")
    c.seq_message(11, "b_main", "b_proxy", 814.0, "setService(newUrl)", kind="call")
    c.seq_message(
        12,
        "b_proxy",
        "b_remote",
        860.0,
        "GET /api/* 转发（秘密 Cookie）",
        kind="flow",
    )

    seq_note(
        c,
        frame_b_box,
        "连接检查与本地代理",
        [
            "7 s 健康检查",
            "GET /api/health",
            "要求 code=0",
            "service=askway-server",
            "status=up",
            "原子写盘先写 .next",
            "再 rename 覆盖原文件",
            "写盘失败保留旧连接与窗口",
            "产品页写秘密 Cookie",
            "Cookie 仅 HttpOnly",
            "SameSite=Strict",
            "/api 转发前验 Cookie",
            "剥离敏感请求头",
        ],
        role="security",
    )

    seq_legend(c)
    return c


def render_fig4_3() -> theme.Canvas:
    c = make_canvas(
        "fig4_3_class_planning",
        subtitle="条件确认 · 硬约束规划 · 短期凭证",
    )

    web_panel = c.panel(
        40.0,
        96.0,
        300.0,
        634.0,
        "Web 工作台",
        role="client",
        subtitle="React 18 / Vite",
    )
    dialog_panel = c.panel(
        354.0,
        96.0,
        438.0,
        634.0,
        "商讨与条件",
        role="server",
        subtitle="dialog / condition",
    )
    planner_panel = c.panel(
        806.0,
        96.0,
        414.0,
        634.0,
        "规划与凭证",
        role="server",
        subtitle="planner / receipt",
    )
    map_panel = c.panel(
        1234.0,
        96.0,
        326.0,
        634.0,
        "校验与地图",
        role="security",
        subtitle="validator / map",
    )

    app_context = c.card(
        54.0,
        140.0,
        272.0,
        None,
        "client",
        "AppContext.tsx",
        [
            "sendMessage / confirm",
            "generate / recompute",
            "adopt / undo / persistTrip",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    endpoints = c.card(
        54.0,
        app_context.y2 + 14.0,
        272.0,
        None,
        "client",
        "api/endpoints.ts",
        [
            "REST 封装 · Bearer · 120s",
            "统一 { code, data, message }",
            "业务码解包 / 取消信号",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    n_web_state = bounded_note(
        c,
        54.0,
        endpoints.y2 + 14.0,
        272.0,
        716.0,
        "会话与请求代次",
        ["epoch 防迟到响应", "token 存 localStorage"],
        role="client",
    )
    bounded_note(
        c,
        54.0,
        n_web_state.y2 + 12.0,
        272.0,
        716.0,
        "调用边界",
        ["只经 api/endpoints.ts 调 /api", "不直连模型或数据库"],
        role="security",
    )

    dialog_service = c.card(
        368.0,
        140.0,
        410.0,
        None,
        "server",
        "dialog/service.ts",
        [
            "handleMessage / applyFieldEdit",
            "事务 CAS · 地点增删 · 对话持久化",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    ex_w = (410.0 - 10.0) / 2.0
    extractor = c.card(
        368.0,
        dialog_service.y2 + 8.0,
        ex_w,
        None,
        "server",
        "extractor.ts",
        ["规则先抽 / 失败回规则"],
        stereotype="«module»",
        **CARD_SMALL,
    )
    rules_engine = c.card(
        368.0 + ex_w + 10.0,
        dialog_service.y2 + 8.0,
        ex_w,
        None,
        "server",
        "rules-engine.ts",
        ["extractByRules"],
        stereotype="«module»",
        **CARD_SMALL,
    )
    extract_row_bottom = max(extractor.y2, rules_engine.y2)

    model_service = c.card(
        368.0,
        extract_row_bottom + 8.0,
        410.0,
        None,
        "external",
        "ModelService",
        [
            "extractWithMeta / chatWithMeta",
            "30s 超时 · 连续 3 次失败冷却 5 min",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    condition_mod = c.card(
        368.0,
        model_service.y2 + 8.0,
        410.0,
        None,
        "server",
        "condition/service.ts",
        ["updatePreference / confirmPreference → conflict.ts"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    planning_store = c.card(
        368.0,
        condition_mod.y2 + 8.0,
        410.0,
        None,
        "server",
        "planning/store.ts",
        ["currentJourney / ensureCurrentJourney / messages"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    ensure_bottom(planning_store, 720.0, "商讨与条件区")

    c.ortho(
        extractor.port("bottom", 0.5, gap=2.0),
        model_service.port("top", 0.25, gap=2.0),
        kind="fallback",
    )
    c.ortho(
        rules_engine.port("bottom", 0.5, gap=2.0),
        model_service.port("top", 0.75, gap=2.0),
        kind="call",
    )
    c.ortho(
        condition_mod.port("bottom", 0.5, gap=2.0),
        planning_store.port("top", 0.5, gap=2.0),
        kind="call",
    )

    planner_service = c.card(
        820.0,
        140.0,
        386.0,
        None,
        "server",
        "planner/service.ts",
        [
            "generate / recompute / adopt / undo",
            "5 s 截止 · 3001-3003",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    pl_w = (386.0 - 10.0) / 2.0
    candidate = c.card(
        820.0,
        planner_service.y2 + 12.0,
        pl_w,
        None,
        "server",
        "candidate.ts",
        ["filterCandidates"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    order = c.card(
        820.0 + pl_w + 10.0,
        planner_service.y2 + 12.0,
        pl_w,
        None,
        "server",
        "order.ts",
        ["order / rebuild"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    pl_ord_bottom = max(candidate.y2, order.y2)

    receipt = c.card(
        820.0,
        pl_ord_bottom + 12.0,
        386.0,
        None,
        "storage",
        "planner/receipt.ts",
        ["receiptFor / signTicket · 15 min 凭证"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    waypoint_store = c.card(
        820.0,
        receipt.y2 + 12.0,
        386.0,
        None,
        "server",
        "WaypointSuggestionStore",
        [
            "独立有界建议 · 不自动改方案",
            "绑定 owner / 条件键 / planKey",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    n_planner = bounded_note(
        c,
        820.0,
        waypoint_store.y2 + 12.0,
        386.0,
        720.0,
        "时限与凭证",
        [
            "主方案 5 s 截止；planReceipt 15 min",
            "3001/3002/3003 均 HTTP 200 返回",
        ],
        role="security",
    )
    ensure_bottom(n_planner, 720.0, "规划与凭证区")

    validator = c.card(
        1248.0,
        140.0,
        298.0,
        None,
        "security",
        "validator/service.ts",
        [
            "validate(activities, pref, ctx)",
            "独立硬约束 · 不依赖 planner",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    map_interface = c.card(
        1248.0,
        validator.y2 + 12.0,
        298.0,
        None,
        "server",
        "MapProvider",
        [
            "routeTime / geocode / poiSearch",
            "isOnline / kind",
        ],
        stereotype="«interface»",
        **CARD_DENSE,
    )
    local_map = c.card(
        1248.0,
        map_interface.y2 + 12.0,
        298.0,
        None,
        "server",
        "LocalMapProvider",
        ["Haversine 估算 · 自有目录"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    amap = c.card(
        1248.0,
        local_map.y2 + 12.0,
        298.0,
        None,
        "external",
        "AmapMapProvider",
        ["高德 Web 服务 · 失败回本地"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    n_map = bounded_note(
        c,
        1248.0,
        amap.y2 + 12.0,
        298.0,
        720.0,
        "地图数据边界",
        ["供应商几何/字段仅内存", "不写入行程版本或 SQLite"],
        role="security",
    )
    ensure_bottom(n_map, 720.0, "校验与地图区")

    c.ortho(
        local_map.port("left", 0.5, gap=2.0),
        map_interface.port("left", 0.5, gap=2.0),
        via=[(1240.0, local_map.cy), (1240.0, map_interface.cy)],
        kind="logical",
    )
    c.ortho(
        amap.port("right", 0.5, gap=2.0),
        map_interface.port("right", 0.5, gap=2.0),
        via=[(1552.0, amap.cy), (1552.0, map_interface.cy)],
        kind="logical",
    )

    c.ortho(
        app_context.port("right", 0.42, gap=2.0),
        dialog_service.port("left", 0.5, gap=2.0),
        kind="call",
    )
    c.ortho(
        condition_mod.port("right", 0.5, gap=2.0),
        planner_service.port("left", 0.5, gap=2.0),
        via=[(799.0, condition_mod.cy), (799.0, planner_service.cy)],
        kind="call",
    )
    c.ortho(
        planner_service.port("right", 0.5, gap=2.0),
        validator.port("left", 0.5, gap=2.0),
        via=[(1227.0, planner_service.cy), (1227.0, validator.cy)],
        kind="call",
    )

    strip = c.panel(
        40.0,
        744.0,
        1520.0,
        136.0,
        "关联数据表 · 条件草稿、旅行分组与调整凭证",
        role="storage",
        subtitle="6 张核心表",
    )
    tables = [
        ("PREFERENCE", 184.0, "pref_id · user_id"),
        ("JOURNEY_GROUP", 198.0, "journey_id · pref_id"),
        ("PLANNING_DRAFT", 200.0, "user_id · journey_id"),
        ("PLANNING_MESSAGE", 210.0, "message_id · pref_id"),
        ("PLAN_ADOPTION", 330.0, "token_id · before_pref / after_pref"),
        ("PLAN_UNDO", 330.0, "token_id · before_pref / after_pref"),
    ]
    table_x = 54.0
    table_gap = 8.0
    for title, table_w, line in tables:
        c.card(
            table_x,
            796.0,
            table_w,
            None,
            "storage",
            title,
            [line],
            title_size=16.5,
            body_size=15.2,
            padding=8.0,
        )
        table_x += table_w + table_gap

    c.legend(
        40.0,
        892.0,
        [
            "client",
            "server",
            "storage",
            "external",
            "security",
            "edge_call",
            "edge_flow",
            "edge_logical",
        ],
        cols=4,
    )
    return c


def render_fig4_4() -> theme.Canvas:
    c = make_canvas(
        "fig4_4_seq_planning",
        subtitle="商讨抽取 · 独立校验 · 采用与撤销",
    )

    frame_a_box = theme.BBox(40.0, 96.0, 1520.0, 394.0)
    c.sequence_frame(
        40.0,
        96.0,
        1520.0,
        394.0,
        "A · 商讨抽取、条件确认与方案签发",
        [
            ("a_web", "Web AppContext", "client"),
            ("a_dialog", "dialog/service", "server"),
            ("a_rules", "规则 / ModelService", "external"),
            ("a_cond", "condition/service", "server"),
            ("a_plan", "planner/service", "server"),
            ("a_valid", "validator/service", "security"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("a_web", 206.0, 456.0, role="client")
    c.seq_activation("a_dialog", 206.0, 330.0, role="server")
    c.seq_activation("a_rules", 252.0, 274.0, role="external")
    c.seq_activation("a_cond", 298.0, 320.0, role="server")
    c.seq_activation("a_plan", 344.0, 456.0, role="server")
    c.seq_activation("a_valid", 390.0, 412.0, role="security")

    c.seq_message(1, "a_web", "a_dialog", 216.0, "sendMessage(text)", kind="call")
    c.seq_message(
        2,
        "a_dialog",
        "a_rules",
        262.0,
        "extract(text)（失败回规则）",
        kind="call",
    )
    c.seq_message(
        3,
        "a_dialog",
        "a_cond",
        308.0,
        "updatePreference / 确认门禁",
        kind="call",
    )
    c.seq_message(
        4,
        "a_web",
        "a_plan",
        354.0,
        "POST /api/plan/generate（须 CONFIRMED）",
        kind="call",
    )
    c.seq_message(5, "a_plan", "a_valid", 400.0, "validate() 独立校验", kind="call")
    c.seq_message(
        6,
        "a_plan",
        "a_web",
        446.0,
        "签发 planReceipt（15 min）",
        kind="return",
    )

    seq_note(
        c,
        frame_a_box,
        "抽取、确认与凭证边界",
        [
            "规则引擎先抽取",
            "模型失败 / 无 Key 回规则",
            "模型 30 s 超时",
            "连续失败 3 次冷却 5 min",
            "缺失 2001 / 冲突 2002",
            "确认后才可生成",
            "生成中 CAS 校验条件",
            "条件变化返回 4001",
            "validator 独立硬约束校验",
            "不信任 planner 中间态",
            "生成截止 5 s",
            "planReceipt 15 min 有效",
        ],
        role="security",
    )

    frame_b_box = theme.BBox(40.0, 510.0, 1520.0, 396.0)
    c.sequence_frame(
        40.0,
        510.0,
        1520.0,
        396.0,
        "B · 预览、采用写边界与撤销恢复",
        [
            ("b_web", "Web AppContext", "client"),
            ("b_plan", "planner/service", "server"),
            ("b_store", "condition / SQLite", "storage"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("b_web", 620.0, 870.0, role="client")
    c.seq_activation("b_plan", 620.0, 870.0, role="server")
    c.seq_activation("b_store", 758.0, 778.0, role="storage")
    c.seq_activation("b_store", 850.0, 870.0, role="storage")

    c.seq_message(7, "b_web", "b_plan", 630.0, "recompute(overrides)", kind="call")
    c.seq_message(
        8,
        "b_plan",
        "b_web",
        676.0,
        "仅返回 before/after 预览（不写条件）",
        kind="return",
    )
    c.seq_message(9, "b_web", "b_plan", 722.0, "adopt(proposalToken)", kind="flow")
    c.seq_message(
        10,
        "b_plan",
        "b_store",
        768.0,
        "事务写回条件 + PLAN_ADOPTION",
        kind="flow",
    )
    c.seq_message(11, "b_web", "b_plan", 814.0, "undo(undoToken)", kind="flow")
    c.seq_message(
        12,
        "b_plan",
        "b_store",
        860.0,
        "恢复前态 + PLAN_UNDO",
        kind="flow",
    )

    seq_note(
        c,
        frame_b_box,
        "采用 / 撤销写边界",
        [
            "recompute 只读预览",
            "返回 before / after 预览",
            "仅预览，不改条件",
            "adopt 事务写回条件",
            "并写 PLAN_ADOPTION",
            "同事务签 undoToken",
            "undo 恢复前态",
            "并写 PLAN_UNDO",
            "3001/3002/3003 业务码",
            "均按 HTTP 200 返回",
            "绝非 5xx",
            "条件变化返回 4001",
            "防止旧页面覆盖新状态",
        ],
        role="security",
    )

    seq_legend(c)
    return c


def render_fig4_5() -> theme.Canvas:
    c = make_canvas(
        "fig4_5_class_execution",
        subtitle="服务端版本基准 · Android 离线执行",
    )

    server_panel = c.panel(
        40.0,
        96.0,
        490.0,
        612.0,
        "Server · 行程版本与保存回执",
        role="server",
        subtitle="tripplan / SQLite",
    )
    android_panel = c.panel(
        550.0,
        96.0,
        1010.0,
        612.0,
        "Android · 行程执行与现场导览",
        role="client",
        subtitle="Room v3 离线缓存",
    )
    data_panel = c.panel(
        564.0,
        142.0,
        482.0,
        554.0,
        "数据与执行",
        role="neutral",
        subtitle="Trip / Room",
    )
    guide_panel = c.panel(
        1060.0,
        142.0,
        486.0,
        554.0,
        "现场导览",
        role="neutral",
        subtitle="Location / Audio",
    )

    routes = c.card(
        54.0,
        140.0,
        462.0,
        None,
        "server",
        "tripplan/routes.ts",
        ["tripRouter：/save · /latest · /:id · refreshRoute"],
        stereotype="«module»",
        **CARD_DENSE,
    )
    service = c.card(
        54.0,
        routes.y2 + 10.0,
        462.0,
        None,
        "server",
        "tripplan/service.ts",
        [
            "saveTrip / getLatestTrip / refreshTripRoutes",
            "重建 + validate；REVIEW_REQUIRED 5 min",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    grid_y = service.y2 + 10.0
    grid_w = (462.0 - 10.0) / 2.0
    receipt = c.card(
        54.0,
        grid_y,
        grid_w,
        None,
        "storage",
        "planner/receipt.ts",
        ["readTicket / receiptFor"],
        stereotype="«module»",
        **CARD_SMALL,
    )
    validator = c.card(
        54.0 + grid_w + 10.0,
        grid_y,
        grid_w,
        None,
        "security",
        "validator/service.ts",
        ["validate 独立校验"],
        stereotype="«module»",
        **CARD_SMALL,
    )
    grid_row1_bottom = max(receipt.y2, validator.y2)
    planning_store = c.card(
        54.0,
        grid_row1_bottom + 10.0,
        grid_w,
        None,
        "server",
        "planning/store.ts",
        ["ensureCurrentJourney"],
        stereotype="«module»",
        **CARD_SMALL,
    )
    map_provider = c.card(
        54.0 + grid_w + 10.0,
        grid_row1_bottom + 10.0,
        grid_w,
        None,
        "server",
        "MapProvider",
        ["routeTime / geocode"],
        stereotype="«interface»",
        **CARD_SMALL,
    )
    grid_bottom = max(planning_store.y2, map_provider.y2)
    version_tables = c.card(
        54.0,
        grid_bottom + 10.0,
        462.0,
        None,
        "storage",
        "行程持久化表（3 张）",
        [
            "TRIP_VERSION：不可变版本 + 自有快照",
            "TRIP_ACTIVITY：有序活动与路段",
            "TRIP_SAVE_RECEIPT：幂等回执",
        ],
        **CARD_SMALL,
    )
    ensure_bottom(version_tables, 700.0, "Server 区域")

    c.ortho(routes.port("bottom", 0.5, gap=2.0), service.port("top", 0.5, gap=2.0), kind="call")

    d_x = 578.0
    d_w = 454.0
    trip_detail = c.card(
        d_x,
        186.0,
        d_w,
        None,
        "client",
        "TripDetailFragment",
        [
            "initialize / setupMap / markArrived",
            "playSpot / startTracking / refreshOnlineRoute",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    trip_cache = c.card(
        d_x,
        trip_detail.y2 + 10.0,
        d_w,
        None,
        "client",
        "TripCacheRepository",
        [
            "history / restore / cacheLatest / select",
            "Room 3 表 · scopeKey 隔离",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    progress_repo = c.card(
        d_x,
        trip_cache.y2 + 10.0,
        d_w,
        None,
        "client",
        "ProgressRepository",
        [
            "load / markArrived / markPlayed",
            "markCompleted → ProgressDao",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    trip_repo = c.card(
        d_x,
        progress_repo.y2 + 10.0,
        d_w,
        None,
        "client",
        "TripRepository",
        [
            "fetchLatest / buildSnapshot",
            "join /attractions + /guides",
        ],
        stereotype="«class»",
        **CARD_DENSE,
    )
    ensure_bottom(trip_repo, 688.0, "数据与执行区")

    g_x = 1074.0
    g_w = 458.0
    location_ctrl = c.card(
        g_x,
        186.0,
        g_w,
        None,
        "server",
        "ForegroundLocationController",
        ["request / visible / fresh()：30 s / 50 m 门"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    guide_consumer = c.card(
        g_x,
        location_ctrl.y2 + 14.0,
        g_w,
        None,
        "server",
        "GuideLocationConsumer",
        ["onFix / onUnavailable → 定位门"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    g_col_w = (g_w - 12.0) / 2.0
    trigger_row_y = guide_consumer.y2 + 14.0
    trigger = c.card(
        g_x,
        trigger_row_y,
        g_col_w,
        None,
        "security",
        "TriggerEngine",
        ["observe / reset", "300m · 3 次 · 10min 冷却"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    audio = c.card(
        g_x + g_col_w + 12.0,
        trigger_row_y,
        g_col_w,
        None,
        "server",
        "AudioPlayer",
        ["play / pause / stop", "哈希校验 → TTS 回退"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    row_bottom = max(trigger.y2, audio.y2)
    route_map = c.card(
        g_x,
        row_bottom + 14.0,
        g_col_w,
        None,
        "server",
        "RouteMapHost",
        ["setRoute / updateFix", "高德优先 · 自绘降级"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    playback = c.card(
        g_x + g_col_w + 12.0,
        row_bottom + 14.0,
        g_col_w,
        None,
        "server",
        "PlaybackSequence",
        ["begin / accepts", "generation 防迟到回调"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    ensure_bottom(route_map if route_map.y2 >= playback.y2 else playback, 688.0, "现场导览区")

    c.ortho(
        location_ctrl.port("bottom", 0.25, gap=2.0),
        guide_consumer.port("top", 0.25, gap=2.0),
        kind="call",
    )
    c.ortho(
        guide_consumer.port("bottom", 0.24, gap=2.0),
        trigger.port("top", 0.5, gap=2.0),
        kind="call",
    )
    c.ortho(trigger.port("right", 0.5, gap=2.0), audio.port("left", 0.5, gap=2.0), kind="call")
    c.ortho(audio.port("bottom", 0.5, gap=2.0), playback.port("top", 0.5, gap=2.0), kind="call")
    c.ortho(
        trip_detail.port("right", 0.41, gap=2.0),
        location_ctrl.port("left", 0.5, gap=2.0),
        kind="call",
    )

    corridor_y = 726.0
    c.ortho(
        (trip_repo.cx, trip_repo.y2 + 2.0),
        routes.port("right", 0.5, gap=2.0),
        via=[
            (trip_repo.cx, corridor_y),
            (540.0, corridor_y),
            (540.0, routes.cy),
        ],
        kind="flow",
        label="GET /api/trips/latest?refreshRoute=true",
        label_at=0.23,
    )

    c.panel(
        40.0,
        754.0,
        1520.0,
        126.0,
        "Android 本地持久化 · Room v3（3 表）+ SharedPreferences",
        role="storage",
        subtitle="scopeKey = sha256(origin + userId)",
    )
    bottom_cards = [
        (54.0, 380.0, "exec_progress", "PK scopeKey · versionId · activityId"),
        (446.0, 280.0, "owned_snapshots", "PK scopeKey · versionId"),
        (738.0, 320.0, "trip_state", "PK: scopeKey / executionVersionId"),
        (1070.0, 476.0, "SharedPreferences", "askway_prefs · base_url / jwt_token / session_origin"),
    ]
    for bx, bw, title, line in bottom_cards:
        c.card(
            bx,
            794.0,
            bw,
            None,
            "storage",
            title,
            [line],
            title_size=16.5,
            body_size=15.2,
            padding=8.0,
        )

    c.legend(
        40.0,
        892.0,
        [
            "client",
            "server",
            "storage",
            "security",
            "neutral",
            "edge_call",
            "edge_flow",
            "edge_logical",
        ],
        cols=4,
    )
    return c


def render_fig4_6() -> theme.Canvas:
    c = make_canvas(
        "fig4_6_seq_execution",
        subtitle="版本复核保存 · 跨端同步 · 到点讲解",
    )

    frame_a_box = theme.BBox(40.0, 96.0, 1520.0, 394.0)
    c.sequence_frame(
        40.0,
        96.0,
        1520.0,
        394.0,
        "A · Web 版本保存、复核与 Android 同账号同步",
        [
            ("a_web", "Web TripsPage", "client"),
            ("a_trip", "tripplan/service", "server"),
            ("a_valid", "validator/receipt", "server"),
            ("a_sql", "SQLite 版本表", "storage"),
            ("a_android", "Android TripRepo", "client"),
            ("a_room", "Room 3 表", "storage"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("a_web", 206.0, 320.0, role="client")
    c.seq_activation("a_trip", 206.0, 456.0, role="server")
    c.seq_activation("a_valid", 252.0, 274.0, role="server")
    c.seq_activation("a_sql", 344.0, 366.0, role="storage")
    c.seq_activation("a_android", 390.0, 456.0, role="client")
    c.seq_activation("a_room", 436.0, 456.0, role="storage")

    c.seq_message(1, "a_web", "a_trip", 216.0, "POST /api/trips/save", kind="call")
    c.seq_message(2, "a_trip", "a_valid", 262.0, "重建 + validate()", kind="call")
    c.seq_message(
        3,
        "a_trip",
        "a_web",
        308.0,
        "REVIEW_REQUIRED + 5 min 复核",
        kind="return",
    )
    c.seq_message(
        4,
        "a_trip",
        "a_sql",
        354.0,
        "复核后幂等写 TRIP_VERSION",
        kind="flow",
    )
    c.seq_message(
        5,
        "a_android",
        "a_trip",
        400.0,
        "GET /api/trips/latest?refreshRoute=true",
        kind="call",
    )
    c.seq_message(
        6,
        "a_android",
        "a_room",
        446.0,
        "缓存 Room 3 表（scopeKey）",
        kind="flow",
    )

    seq_note(
        c,
        frame_a_box,
        "版本保存与跨端读取",
        [
            "重建 + validate 后再写",
            "变化返 REVIEW_REQUIRED",
            "5 min 复核后幂等写版本",
            "写 TRIP_VERSION 与活动",
            "TRIP_SAVE_RECEIPT 幂等",
            "内容 hash 幂等",
            "expectedVersionNo 乐观锁",
            "同 origin+userId 读 latest",
            "refreshRoute=true 只读",
            "Room 3 表按 scopeKey 缓存",
        ],
        role="security",
    )

    frame_b_box = theme.BBox(40.0, 510.0, 1520.0, 396.0)
    c.sequence_frame(
        40.0,
        510.0,
        1520.0,
        396.0,
        "B · Android 现场定位、到点触发与离线进度",
        [
            ("b_detail", "TripDetailFragment", "client"),
            ("b_loc", "LocationController", "server"),
            ("b_trigger", "TriggerEngine", "security"),
            ("b_audio", "AudioPlayer", "server"),
            ("b_seq", "PlaybackSequence", "server"),
            ("b_room", "Room 3 表", "storage"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("b_detail", 620.0, 640.0, role="client")
    c.seq_activation("b_loc", 620.0, 688.0, role="server")
    c.seq_activation("b_trigger", 666.0, 760.0, role="security")
    c.seq_activation("b_audio", 700.0, 870.0, role="server")
    c.seq_activation("b_seq", 758.0, 824.0, role="server")
    c.seq_activation("b_room", 850.0, 870.0, role="storage")

    c.seq_message(7, "b_detail", "b_loc", 630.0, "request / visible(true)", kind="call")
    c.seq_message(
        8,
        "b_loc",
        "b_trigger",
        676.0,
        "onFix(fix)（30 s / 50 m 门）",
        kind="call",
    )
    c.seq_message(
        9,
        "b_trigger",
        "b_audio",
        722.0,
        "300 m / 连续 3 次 / 10 min 冷却",
        kind="call",
    )
    c.seq_message(
        10,
        "b_audio",
        "b_seq",
        768.0,
        "begin(id, text) · 哈希校验→TTS",
        kind="call",
    )
    c.seq_message(
        11,
        "b_seq",
        "b_audio",
        814.0,
        "confirmStarted(id) · generation",
        kind="return",
    )
    c.seq_message(
        12,
        "b_audio",
        "b_room",
        860.0,
        "onPlaybackStarted · ProgressRepository 写进度",
        kind="flow",
    )

    seq_note(
        c,
        frame_b_box,
        "现场导览与离线边界",
        [
            "定位精度门：30 s / 50 m",
            "300 m 半径 + 连续 3 次",
            "命中后 10 min 冷却",
            "预置 MP3 双哈希校验",
            "失败 / 缺失回 TTS",
            "generation 防迟到回调",
            "实时定位不上传",
            "在线参考不改保存基准",
            "无权限可手动讲解/到达",
        ],
        role="security",
    )

    seq_legend(c)
    return c


def render_fig4_7() -> theme.Canvas:
    c = make_canvas(
        "fig4_7_class_experience",
        subtitle="发现精选 · 社区互动 · 内容治理",
    )

    client_panel = c.panel(
        40.0,
        96.0,
        400.0,
        784.0,
        "客户端",
        role="client",
        subtitle="Web / Android",
    )
    server_panel = c.panel(
        524.0,
        96.0,
        500.0,
        784.0,
        "服务端 · experience 模块",
        role="server",
        subtitle="routes / service / media",
    )
    data_panel = c.panel(
        1108.0,
        96.0,
        452.0,
        784.0,
        "数据与治理",
        role="storage",
        subtitle="11 表 + USER",
    )

    web_sub = c.panel(
        52.0,
        142.0,
        376.0,
        330.0,
        "Web 客户端",
        role="neutral",
        subtitle="React 18",
    )
    android_sub = c.panel(
        52.0,
        484.0,
        376.0,
        384.0,
        "Android 客户端",
        role="neutral",
        subtitle="Kotlin Views",
    )

    web_card_w = (352.0 - 10.0) / 2.0
    discover_page = c.card(
        64.0,
        186.0,
        web_card_w,
        None,
        "client",
        "DiscoverPage",
        ["发现/收藏/应用"],
        stereotype="«module»",
        **CARD_TINY,
    )
    community_page = c.card(
        64.0 + web_card_w + 10.0,
        186.0,
        web_card_w,
        None,
        "client",
        "CommunityPage",
        ["帖子/评论/举报"],
        stereotype="«module»",
        **CARD_TINY,
    )
    web_row1_bottom = max(discover_page.y2, community_page.y2)
    admin_page = c.card(
        64.0,
        web_row1_bottom + 8.0,
        web_card_w,
        None,
        "client",
        "AdminPage",
        ["仅 /api/admin"],
        stereotype="«module»",
        **CARD_TINY,
    )
    protected_image = c.card(
        64.0 + web_card_w + 10.0,
        web_row1_bottom + 8.0,
        web_card_w,
        None,
        "client",
        "ProtectedImage",
        ["Bearer 受控图"],
        stereotype="«module»",
        **CARD_TINY,
    )
    web_row2_bottom = max(admin_page.y2, protected_image.y2)
    bounded_note(
        c,
        64.0,
        web_row2_bottom + 8.0,
        352.0,
        468.0,
        "Web 鉴权与草稿",
        ["Admin 只经 /api/admin", "token 存 localStorage"],
        role="security",
        size=15.2,
    )

    discover_fragment = c.card(
        64.0,
        528.0,
        352.0,
        None,
        "client",
        "DiscoverFragment",
        ["发现/收藏/明确应用"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    community_fragment = c.card(
        64.0,
        discover_fragment.y2 + 12.0,
        352.0,
        None,
        "client",
        "CommunityFragment",
        ["帖子/评论/举报 · 每帖 ≤6 图"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    draft_session = c.card(
        64.0,
        community_fragment.y2 + 12.0,
        352.0,
        None,
        "client",
        "ContentDraftSession",
        ["SavedStateHandle · 代次防重发"],
        stereotype="«class»",
        **CARD_DENSE,
    )
    ensure_bottom(draft_session, 858.0, "Android 客户端区")

    routes = c.card(
        538.0,
        140.0,
        472.0,
        None,
        "server",
        "experience/routes.ts",
        [
            "discoverRouter · /api/discover（可选认证）",
            "communityRouter · /api/community",
            "adminRouter · 逐请求 assertAdmin",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    service = c.card(
        538.0,
        routes.y2 + 12.0,
        472.0,
        None,
        "server",
        "experience/service.ts",
        [
            "listArticles / applyArticle / savePost",
            "moderate：expectedUpdatedAt CAS",
            "reportContent / resolveReport / restrictUser",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    access = c.card(
        538.0,
        service.y2 + 12.0,
        472.0,
        None,
        "security",
        "experience/access.ts",
        [
            "accountAccess / requireActiveAccount / assertAdmin",
            "账号缺失 1002 · 受限 1003 · 管理逐请求校验",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    media = c.card(
        538.0,
        access.y2 + 12.0,
        472.0,
        None,
        "server",
        "experience/media.ts",
        [
            "sanitizeImage：4 MiB/图 · 100 MiB/号",
            "PNG/JPEG/WebP 结构校验 / 去元数据",
            "uploadMedia / readableMedia / deleteMedia",
        ],
        stereotype="«module»",
        **CARD_DENSE,
    )
    bounded_note(
        c,
        media.x,
        media.y2 + 12.0,
        472.0,
        870.0,
        "服务端治理边界",
        [
            "AdminPage 只经 /api/admin；服务端逐请求 assertAdmin",
            "媒体写 data/media；元数据写 COMMUNITY_MEDIA",
            "审核 CAS、审计、限号均在事务内完成",
        ],
        role="security",
    )

    c.ortho(routes.port("bottom", 0.5, gap=2.0), service.port("top", 0.5, gap=2.0), kind="call")
    c.ortho(service.port("bottom", 0.5, gap=2.0), access.port("top", 0.5, gap=2.0), kind="call")

    data_x = 1122.0
    data_w = 424.0
    table_a = c.card(
        data_x,
        140.0,
        data_w,
        None,
        "storage",
        "发现 · 收藏 · 应用（3 表）",
        [
            "DISCOVER_ARTICLE：精选文章/来源/版本",
            "CONTENT_FAVORITE：文章/帖子收藏",
            "DISCOVER_APPLICATION：请求哈希幂等",
        ],
        **CARD_DENSE,
    )
    table_b = c.card(
        data_x,
        table_a.y2 + 9.0,
        data_w,
        None,
        "storage",
        "社区内容与媒体（6 表）",
        [
            "COMMUNITY_POST：游记/问答/状态",
            "COMMUNITY_COMMENT：评论/回复",
            "COMMUNITY_LIKE · COMMUNITY_POST_MEDIA",
            "COMMUNITY_MEDIA · COMMUNITY_REPORT",
        ],
        **CARD_DENSE,
    )
    table_c = c.card(
        data_x,
        table_b.y2 + 9.0,
        data_w,
        None,
        "storage",
        "治理与账号（2 表 + USER）",
        [
            "ACCOUNT_ACCESS：角色/限制（USER/ADMIN）",
            "CONTENT_AUDIT：管理员操作审计",
            "USER：账号主表（口令哈希/盐）",
        ],
        **CARD_DENSE,
    )
    dmedia = c.card(
        data_x,
        table_c.y2 + 9.0,
        data_w,
        None,
        "storage",
        "data/media 文件系统",
        [
            "净化后文件 ${id}.{jpg|png|webp}",
            "路径校验必须在 mediaRoot 内",
        ],
        **CARD_DENSE,
    )
    bounded_note(
        c,
        data_x,
        dmedia.y2 + 9.0,
        data_w,
        870.0,
        "治理边界",
        [
            "assertAdmin 逐请求；moderate expectedUpdatedAt CAS",
            "写 CONTENT_AUDIT；限号不可作用于自己/ADMIN",
            "AdminPage 不直连 DB，仅经 /api/admin",
        ],
        role="security",
    )

    c.ortho(
        (428.0, web_sub.cy),
        (routes.x - 2.0, routes.cy - 28.0),
        via=[(470.0, web_sub.cy), (470.0, routes.cy - 28.0)],
        kind="call",
        label="HTTP",
        label_at=0.45,
    )
    c.ortho(
        (428.0, android_sub.cy),
        (routes.x - 2.0, routes.cy + 34.0),
        via=[(502.0, android_sub.cy), (502.0, routes.cy + 34.0)],
        kind="call",
        label="HTTP",
        label_at=0.5,
    )
    c.ortho(
        service.port("right", 0.5, gap=2.0),
        table_a.port("left", 0.5, gap=2.0),
        via=[(1066.0, service.cy), (1066.0, table_a.cy)],
        kind="flow",
        label="SQLite",
        label_at=0.5,
    )
    c.ortho(
        media.port("right", 0.5, gap=2.0),
        dmedia.port("left", 0.5, gap=2.0),
        via=[(1080.0, media.cy), (1080.0, dmedia.cy)],
        kind="flow",
        label="媒体 IO",
        label_at=0.5,
    )

    c.legend(
        40.0,
        892.0,
        [
            "client",
            "server",
            "storage",
            "security",
            "neutral",
            "edge_call",
            "edge_flow",
            "edge_fk",
        ],
        cols=4,
    )
    return c


def render_fig4_8() -> theme.Canvas:
    c = make_canvas(
        "fig4_8_seq_experience",
        subtitle="精选应用 CAS · 媒体净化 · 审核治理",
    )

    frame_a_box = theme.BBox(40.0, 96.0, 1520.0, 394.0)
    c.sequence_frame(
        40.0,
        96.0,
        1520.0,
        394.0,
        "A · 发现精选预览编辑与明确应用",
        [
            ("a_client", "DiscoverPage / Fragment", "client"),
            ("a_router", "discoverRouter", "server"),
            ("a_service", "experience/service", "server"),
            ("a_cond", "condition/service", "server"),
            ("a_sql", "SQLite 应用记录", "storage"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("a_client", 206.0, 456.0, role="client")
    c.seq_activation("a_router", 206.0, 274.0, role="server")
    c.seq_activation("a_service", 252.0, 412.0, role="server")
    c.seq_activation("a_cond", 298.0, 456.0, role="server")
    c.seq_activation("a_sql", 344.0, 412.0, role="storage")

    c.seq_message(
        1,
        "a_client",
        "a_router",
        216.0,
        "预览编辑后 POST /api/discover/:id/apply",
        kind="call",
    )
    c.seq_message(
        2,
        "a_router",
        "a_service",
        262.0,
        "applyArticle(userId, id, input)",
        kind="call",
    )
    c.seq_message(
        3,
        "a_service",
        "a_cond",
        308.0,
        "CAS expectedPrefId / expectedUpdatedAt",
        kind="security",
    )
    c.seq_message(
        4,
        "a_cond",
        "a_sql",
        354.0,
        "updatePreference(routeStops)",
        kind="flow",
    )
    c.seq_message(
        5,
        "a_service",
        "a_sql",
        400.0,
        "幂等写 DISCOVER_APPLICATION（clientRequestId）",
        kind="flow",
    )
    c.seq_message(
        6,
        "a_cond",
        "a_client",
        446.0,
        "返回 ConditionView（不自动生成/保存）",
        kind="return",
    )

    seq_note(
        c,
        frame_a_box,
        "精选应用与草稿边界",
        [
            "先本地预览编辑 2–7 个点",
            "停留 0–1440 min",
            "预览编辑，不自动提交",
            "明确点击应用才发 POST",
            "/api/discover/:id/apply",
            "expectedPrefId",
            "expectedUpdatedAt",
            "CAS 校验草稿未变",
            "clientRequestId 幂等记录",
            "重复请求哈希不一致 4001",
            "更新当前草稿",
            "返回 ConditionView",
            "不自动生成方案或保存版本",
        ],
        role="security",
    )

    frame_b_box = theme.BBox(40.0, 510.0, 1520.0, 396.0)
    c.sequence_frame(
        40.0,
        510.0,
        1520.0,
        396.0,
        "B · 媒体净化、待审发布与管理员治理",
        [
            ("b_user", "用户端", "client"),
            ("b_media", "media.ts", "server"),
            ("b_comm", "communityRouter", "server"),
            ("b_admin", "adminRouter", "server"),
            ("b_sql", "SQLite", "storage"),
            ("b_public", "公开访客", "client"),
        ],
        right_gutter=270.0,
    )

    c.seq_activation("b_user", 620.0, 780.0, role="client")
    c.seq_activation("b_media", 620.0, 688.0, role="server")
    c.seq_activation("b_comm", 712.0, 870.0, role="server")
    c.seq_activation("b_admin", 804.0, 826.0, role="server")
    c.seq_activation("b_sql", 666.0, 826.0, role="storage")
    c.seq_activation("b_public", 850.0, 870.0, role="client")

    c.seq_message(
        7,
        "b_user",
        "b_media",
        630.0,
        "uploadMedia · sanitizeImage（4 MiB/图）",
        kind="call",
    )
    c.seq_message(
        8,
        "b_media",
        "b_sql",
        676.0,
        "写 COMMUNITY_MEDIA + data/media",
        kind="flow",
    )
    c.seq_message(
        9,
        "b_user",
        "b_comm",
        722.0,
        "发帖/评论（≤6 图）→ PENDING",
        kind="call",
    )
    c.seq_message(
        10,
        "b_comm",
        "b_sql",
        768.0,
        "写 COMMUNITY_POST / COMMENT",
        kind="flow",
    )
    c.seq_message(
        11,
        "b_admin",
        "b_sql",
        814.0,
        "assertAdmin + expectedUpdatedAt CAS · 审计/限权",
        kind="security",
    )
    c.seq_message(
        12,
        "b_public",
        "b_comm",
        860.0,
        "点赞/评论/举报（仅 PUBLISHED）",
        kind="call",
    )

    seq_note(
        c,
        frame_b_box,
        "净化、审核与公开边界",
        [
            "sanitizeImage 去元数据",
            "单图 ≤4 MiB",
            "账号 ≤100 MiB",
            "每帖 ≤6 张，编辑重审",
            "帖子/评论默认 PENDING",
            "adminRouter 逐请求",
            "assertAdmin",
            "moderate 按 CAS 审核",
            "expectedUpdatedAt CAS",
            "审核写 CONTENT_AUDIT",
            "公开互动仅 PUBLISHED",
            "限号禁自己 / ADMIN",
        ],
        role="security",
    )

    seq_legend(c)
    return c


def main() -> None:
    builders = [
        ("fig4_1_class_auth", render_fig4_1),
        ("fig4_2_seq_auth", render_fig4_2),
        ("fig4_3_class_planning", render_fig4_3),
        ("fig4_4_seq_planning", render_fig4_4),
        ("fig4_5_class_execution", render_fig4_5),
        ("fig4_6_seq_execution", render_fig4_6),
        ("fig4_7_class_experience", render_fig4_7),
        ("fig4_8_seq_experience", render_fig4_8),
    ]
    for fig_id, builder in builders:
        canvas = builder()
        svg_path = ROOT / f"{fig_id}.svg"
        png_path = ROOT / f"{fig_id}.png"
        pw, ph = canvas.save(svg_path, png_path, zoom=2, strict=True)
        print(f"OK {fig_id}: SVG 1600x1000 -> PNG {pw}x{ph}")


if __name__ == "__main__":
    main()
