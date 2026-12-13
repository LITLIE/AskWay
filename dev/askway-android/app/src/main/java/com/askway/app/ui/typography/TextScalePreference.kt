package com.askway.app.ui.typography

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

class TextScalePreference(initial: TextScale = TextScale.STANDARD, private val persist: (TextScale) -> Unit) {
    private val state = MutableStateFlow(initial)
    val changes: StateFlow<TextScale> = state.asStateFlow()
    val current: TextScale get() = state.value
    @Synchronized fun select(next: TextScale) {
        if (next == state.value) return
        persist(next)
        state.value = next
    }
}
