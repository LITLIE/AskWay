package com.askway.app.content

import com.google.gson.Gson
import java.util.UUID

/** Only user-authored content and public directory IDs survive process recreation. No credential or trip proof. */
data class PostEditor(var id:String?=null,var title:String="",var body:String="",var type:String="STORY",var topic:String="",val attractionIds:MutableList<String> = mutableListOf(),val media:MutableList<ContentMedia> = mutableListOf(),val local:MutableList<String> = mutableListOf(),val requestId:String=UUID.randomUUID().toString(),var submissionStarted:Boolean=false,var submittedPayload:PostBody?=null)
data class InteractionDraft(val kind:String,val postId:String="",val parentId:String?=null,val commentId:String?=null,val targetType:String="",val targetId:String="",var body:String="",var submissionStarted:Boolean=false)
data class PreviewStopDraft(val attractionId:String,val name:String,var stayInput:String)
data class DiscoveryPreviewDraft(val articleId:String,val title:String,val stops:MutableList<PreviewStopDraft>)
data class ContentDraftSnapshot(var owner:String="",var editor:PostEditor?=null,var interaction:InteractionDraft?=null,var preview:DiscoveryPreviewDraft?=null)

class ContentDraftMemory(raw:String?=null) {
    var state:ContentDraftSnapshot=decode(raw);private set
    fun bindOwner(owner:String):Boolean {if(state.owner==owner)return false;state=ContentDraftSnapshot(owner);return true}
    fun encoded():String=Gson().toJson(state)
    companion object {
        private fun validPost(editor:PostEditor):Boolean {
            val payload=editor.submittedPayload
            val validPayload=payload==null || (payload.title.length<=120 && payload.body.length<=8000 && payload.topic.length<=40 && payload.attractionIds.size<=7 && payload.mediaIds.size<=6)
            return editor.title.length<=120 && editor.body.length<=8000 && editor.topic.length<=40 && editor.attractionIds.size<=7 &&
                editor.media.size+editor.local.size<=6 && editor.local.all{it.length<=2048&&it.startsWith("content://")} && validPayload
        }
        private fun decode(raw:String?):ContentDraftSnapshot {
            if(raw==null||raw.length>100_000)return ContentDraftSnapshot()
            return try {
                val value=Gson().fromJson(raw,ContentDraftSnapshot::class.java) ?: return ContentDraftSnapshot()
                val validInteraction=value.interaction?.let{it.body.length<=2000&&it.kind in setOf("COMMENT","REPORT")} ?: true
                val validPreview=value.preview?.let{it.stops.size in 2..7&&it.stops.all{s->s.name.length<=128&&s.stayInput.length<=8}} ?: true
                if(value.owner.length<=256 && (value.editor?.let(::validPost) ?: true) && validInteraction && validPreview)value else ContentDraftSnapshot()
            }catch(_:Exception){ContentDraftSnapshot()}
        }
    }
}

/** A failed send returns to result review. The editable preview cannot represent a frozen older request. */
object PostSubmission {
    fun requiresReview(editor:PostEditor)=editor.submissionStarted&&editor.submittedPayload!=null
    fun payload(editor:PostEditor):PostBody=editor.submittedPayload ?: PostBody(editor.title.trim(),editor.body.trim(),editor.type,editor.topic.trim(),editor.attractionIds.toList(),editor.media.map{it.id},if(editor.id==null)editor.requestId else null)
}
