package com.askway.app.content

import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel

/** Saved state is scoped to this Fragment's user/server; replacing owners removes all personal drafts. */
class ContentDraftSession(private val saved:SavedStateHandle):ViewModel(){
    val memory=ContentDraftMemory(saved.get<String>("content_drafts"))
    var epoch:Long=-1
    var editor:PostEditor?
        get()=memory.state.editor
        set(value){memory.state.editor=value;persist()}
    var interaction:InteractionDraft?
        get()=memory.state.interaction
        set(value){memory.state.interaction=value;persist()}
    var preview:DiscoveryPreviewDraft?
        get()=memory.state.preview
        set(value){memory.state.preview=value;persist()}
    fun bind(owner:String,epoch:Long):Boolean {val changed=memory.bindOwner(owner);this.epoch=epoch;persist();return changed}
    fun persist(){saved["content_drafts"]=memory.encoded()}
}
