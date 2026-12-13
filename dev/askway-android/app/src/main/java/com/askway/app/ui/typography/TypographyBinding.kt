package com.askway.app.ui.typography

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.StateFlow

class TypographyBinding(changes: StateFlow<TextScale>, scope: CoroutineScope, apply: (TextScale) -> Unit) : AutoCloseable {
    private val job = scope.launch(start = CoroutineStart.UNDISPATCHED) { changes.collect { apply(it) } }
    override fun close() { job.cancel() }
}
