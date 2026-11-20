package com.askway.app.ui.typography

import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale

/** UI-only input normalization; persisted API formats stay unchanged. */
object DateTimeInput {
    fun date(raw: String): String? {
        val value = raw.trim()
        if (!value.matches(Regex("\\d{4}-\\d{2}-\\d{2}"))) return null
        val parser = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { isLenient = false }
        val position = ParsePosition(0)
        val parsed = parser.parse(value, position) ?: return null
        return value.takeIf { position.index == value.length && parser.format(parsed) == value }
    }
    fun time(raw: String): String? {
        val value = raw.trim()
        if (!value.matches(Regex("\\d{1,2}:\\d{1,2}"))) return null
        val parts = value.split(":")
        val hour = parts[0].toIntOrNull()?.takeIf { it in 0..23 } ?: return null
        val minute = parts[1].toIntOrNull()?.takeIf { it in 0..59 } ?: return null
        return String.format(Locale.ROOT, "%02d:%02d", hour, minute)
    }
}
