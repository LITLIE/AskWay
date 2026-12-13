package com.askway.app.data

import java.net.URI
import java.security.MessageDigest
import java.util.Locale

/** Every local row and every request belongs to a server origin and stable backend user id. */
data class SessionScope private constructor(val origin: String, val userId: String) {
    val key: String get() = MessageDigest.getInstance("SHA-256")
        .digest((origin + "\u0000" + userId).toByteArray(Charsets.UTF_8))
        .joinToString("") { "%02x".format(it) }
    companion object {
        fun normalizeOrigin(raw: String): String {
            val uri = try { URI(raw.trim()) } catch (_: Exception) { throw IllegalArgumentException("后端地址格式不正确") }
            val scheme = uri.scheme?.lowercase(Locale.ROOT)
            require(scheme == "http" || scheme == "https") { "地址必须使用 http 或 https" }
            require(uri.userInfo == null && uri.query == null && uri.fragment == null) { "地址不能包含账号、查询或片段" }
            require(uri.path.isNullOrEmpty() || uri.path == "/") { "请输入服务器根地址，不含子路径" }
            val host = uri.host?.lowercase(Locale.ROOT) ?: throw IllegalArgumentException("地址缺少有效主机名")
            require(uri.port == -1 || uri.port in 1..65535) { "端口不正确" }
            val port = if (uri.port == -1 || scheme == "https" && uri.port == 443 || scheme == "http" && uri.port == 80) "" else ":${uri.port}"
            return "$scheme://$host$port/"
        }
        fun of(origin: String, userId: String): SessionScope {
            require(userId.isNotBlank()) { "登录结果缺少用户标识" }
            return SessionScope(normalizeOrigin(origin), userId)
        }
    }
}

class RequestGeneration {
    var current: Long = 0; private set
    fun advance(): Long { current += 1; return current }
    fun accepts(captured: Long) = captured == current
}

data class SessionContext(val scope: SessionScope, val token: String, val account: String, val epoch: Long)

/** Account spelling is deliberately exact: unverified aliases may belong to another user. */
object SessionContinuity {
    fun canRenew(current: SessionContext?, origin: String, account: String, register: Boolean): Boolean =
        !register && current != null && current.scope.origin == SessionScope.normalizeOrigin(origin) && current.account == account.trim()
}
