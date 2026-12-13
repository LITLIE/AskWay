package com.askway.app.trip

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * TimeFormat —— ISO8601 时间格式化工具。
 *
 * 后端时间统一为 ISO8601 UTC（§5.4），此处转换为本地时区的 HH:mm 展示。
 * 不依赖 java.time（minSdk 24），使用 SimpleDateFormat 兼容低版本。
 */
object TimeFormat {

    private val isoPatterns = listOf(
        "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
        "yyyy-MM-dd'T'HH:mm:ssXXX",
        "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
        "yyyy-MM-dd'T'HH:mm:ss'Z'",
        "yyyy-MM-dd'T'HH:mm:ss"
    )

    /**
     * 将 ISO8601 字符串转为本地时区 HH:mm。
     * @param iso ISO8601 时间串（可含 Z 或时区偏移）
     * @return HH:mm 文本；无法解析时返回原始时间片段或 null
     */
    fun isoToLocalHm(iso: String?, timeZone: String? = null): String? {
        if (iso.isNullOrBlank()) return null
        if (timeZone == null) return iso.substringAfter('T', "").take(5).ifBlank { null }
        for (pattern in isoPatterns) {
            try {
                val parser = SimpleDateFormat(pattern, Locale.getDefault())
                parser.timeZone = TimeZone.getTimeZone("UTC")
                val parsed: Date = parser.parse(iso) ?: continue
                val out = SimpleDateFormat("HH:mm", Locale.getDefault())
                out.timeZone = TimeZone.getTimeZone(timeZone)
                return out.format(parsed)
            } catch (t: Throwable) {
                // 尝试下一个格式
            }
        }
        // 兜底：截取 T 之后的 HH:mm
        return iso.substringAfter('T', "").take(5).ifBlank { null }
    }

    /**
     * 查询/创建时刻统一显示为上海时区 yyyy-MM-dd HH:mm，不依赖设备时区。
     * 旧版计划的墙钟语义仍由 isoToLocalHm(iso, null) 保留。
     * @param iso ISO8601 时间串
     * @return 文本；无法解析返回原始串
     */
    fun isoToLocalDateTime(iso: String?): String? {
        if (iso.isNullOrBlank()) return null
        for (pattern in isoPatterns) {
            try {
                val parser = SimpleDateFormat(pattern, Locale.ROOT)
                parser.timeZone = TimeZone.getTimeZone("UTC")
                val parsed: Date = parser.parse(iso) ?: continue
                val out = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.ROOT)
                out.timeZone = TimeZone.getTimeZone("Asia/Shanghai")
                return out.format(parsed)
            } catch (t: Throwable) {
                // 尝试下一个格式
            }
        }
        return iso
    }
}
