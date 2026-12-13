package com.askway.app

import android.app.Application
import com.askway.app.data.AppPrefs
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

/**
 * AskWayApp —— 应用入口，负责初始化全局单例（配置、网络客户端）。
 *
 * 生命周期：进程启动时调用 onCreate()，早于任何 Activity/Fragment。
 */
class AskWayApp : Application() {
    /** Saved-trip downloads and short local writes survive a Fragment closing; no location or audio is started. */
    val localWriteScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        // 1) 偏好存储（token / baseUrl / 已读版本号）
        AppPrefs.init(this)
        androidx.appcompat.app.AppCompatDelegate.setDefaultNightMode(when(AppPrefs.get(this).themeMode){"LIGHT"->androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_NO;"DARK"->androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_YES;else->androidx.appcompat.app.AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM})
    }
}
