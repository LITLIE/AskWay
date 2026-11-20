package com.askway.app.ui.typography

enum class TextScale {
    SMALL, STANDARD, LARGE;
    companion object {
        fun parse(raw: String?): TextScale = entries.firstOrNull { it.name == raw } ?: STANDARD
    }
}
enum class TextRole { BODY, SECONDARY, TITLE, EMPHASIS }
