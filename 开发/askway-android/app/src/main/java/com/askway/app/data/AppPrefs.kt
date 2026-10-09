package com.askway.app.data

import android.content.Context
import com.askway.app.BuildConfig
import com.askway.app.trip.TripSession

/** Credentials are written as one server-bound session. Legacy unbound tokens are never reused. */
class AppPrefs private constructor(context: Context) {
    private val sp = context.applicationContext.getSharedPreferences("askway_prefs", Context.MODE_PRIVATE)
    private val generation = RequestGeneration()
    val epoch: Long get() = generation.current
    val baseUrl: String get() = try {
        SessionScope.normalizeOrigin(sp.getString("base_url", null) ?: BuildConfig.DEFAULT_BASE_URL)
    } catch (_: IllegalArgumentException) { SessionScope.normalizeOrigin(BuildConfig.DEFAULT_BASE_URL) }
    val account: String? get() = session()?.account
    val isLoggedIn: Boolean get() = session() != null
    var onlineMapConsent: Boolean
        get() = sp.getBoolean("online_map_consent",false)
        set(value) { sp.edit().putBoolean("online_map_consent",value).apply() }

    @Synchronized fun session(): SessionContext? {
        val userId = sp.getString("user_id", null)?.takeIf { it.isNotBlank() } ?: return null
        val token = sp.getString("jwt_token", null)?.takeIf { it.isNotBlank() } ?: return null
        val origin = sp.getString("session_origin", null) ?: return null
        if (origin != baseUrl) return null
        return SessionContext(SessionScope.of(origin,userId),token,sp.getString("account","") ?: "",epoch)
    }
    @Synchronized fun isCurrent(session: SessionContext) = session.epoch == epoch && session.scope == this.session()?.scope
    @Synchronized fun beginAuthentication(account: String, register: Boolean): Boolean {
        val renewing = SessionContinuity.canRenew(session(),baseUrl,account,register)
        if (renewing) generation.advance() else clearSession()
        return renewing
    }
    @Synchronized fun installSession(origin: String, token: String, userId: String, account: String) {
        val scope = SessionScope.of(origin,userId)
        require(scope.origin == baseUrl && token.isNotBlank()) { "登录结果与当前服务器不一致" }
        generation.advance()
        sp.edit().putString("jwt_token",token).putString("user_id",userId)
            .putString("account",account).putString("session_origin",scope.origin)
            .remove("last_read_version_no").remove("last_read_version_id").apply()
        TripSession.clear()
        TripSession.activate(scope.key)
    }
    @Synchronized fun clearSession() {
        generation.advance()
        sp.edit().remove("jwt_token").remove("account").remove("user_id").remove("session_origin")
            .remove("last_read_version_no").remove("last_read_version_id").apply()
        TripSession.clear()
    }
    @Synchronized fun setServer(raw: String): Boolean {
        val normalized = SessionScope.normalizeOrigin(raw)
        if (normalized == baseUrl) return false
        clearSession()
        sp.edit().putString("base_url",normalized).apply()
        return true
    }
    companion object {
        @Volatile private var instance: AppPrefs? = null
        fun get(context: Context): AppPrefs = instance ?: synchronized(this) {
            instance ?: AppPrefs(context).also { instance = it }
        }
        fun init(context: Context) = get(context)
    }
}
