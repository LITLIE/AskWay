package com.askway.app.ui.typography

/** Retains style work while an existing map is paused; it owns no map or business state. */
class TypographyRefreshGate {
    private var stamp:String?=null
    private var pending=false
    fun select(next:String):Boolean {
        if(stamp==next)return false
        stamp=next;pending=true;return true
    }
    fun refreshWhenReady(ready:Boolean,refresh:()->Unit) {
        if(!ready || !pending)return
        refresh()
        pending=false
    }
}
