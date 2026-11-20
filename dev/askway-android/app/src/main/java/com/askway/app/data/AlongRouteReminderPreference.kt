package com.askway.app.data

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/** Only a boolean crosses the persistence boundary; no location, POI or visit state. */
class AlongRouteReminderPreference(initial:Boolean=true,private val persist:(Boolean)->Unit) {
    private val value=MutableStateFlow(initial)
    val changes:StateFlow<Boolean> = value.asStateFlow()
    val enabled:Boolean get()=value.value
    fun setEnabled(enabled:Boolean) {
        if(value.value==enabled)return
        persist(enabled);value.value=enabled
    }
}
