package com.askway.app.content

import org.junit.Assert.*
import org.junit.Test

class ContentDraftRecoveryTest {
    @Test fun recreatedReplyRestoresAuthorTextAndExactThreadWithoutSubmission() {
        val old=ContentDraftMemory();old.bindOwner("server-a-user-a")
        old.state.interaction=InteractionDraft("COMMENT",postId="post-3",parentId="comment-8",body="写到一半，明天继续。")
        val recreated=ContentDraftMemory(old.encoded());assertFalse(recreated.bindOwner("server-a-user-a"))
        assertEquals("comment-8",recreated.state.interaction?.parentId);assertEquals("写到一半，明天继续。",recreated.state.interaction?.body)
        assertFalse(recreated.state.interaction!!.submissionStarted)
    }
    @Test fun reportInterruptedAfterSendRetainsUncertainResultAndNeverBecomesANewComment() {
        val old=ContentDraftMemory();old.bindOwner("owner");old.state.interaction=InteractionDraft("REPORT",targetType="COMMENT",targetId="comment-7",body="信息可能有误",submissionStarted=true)
        val recreated=ContentDraftMemory(old.encoded());assertEquals("REPORT",recreated.state.interaction?.kind)
        assertEquals("comment-7",recreated.state.interaction?.targetId);assertTrue(recreated.state.interaction!!.submissionStarted)
    }
    @Test fun rotationDuringRouteEditingPreservesOrderAndInvalidUnfinishedNumber() {
        val old=ContentDraftMemory();old.bindOwner("owner")
        old.state.preview=DiscoveryPreviewDraft("bay","海湾初见",mutableListOf(PreviewStopDraft("a","第一站","20"),PreviewStopDraft("b","第二站","0"),PreviewStopDraft("c","第三站","30")))
        val stops=old.state.preview!!.stops;stops.add(0,stops.removeAt(2));stops[1].stayInput=""
        val recreated=ContentDraftMemory(old.encoded());assertEquals(listOf("c","a","b"),recreated.state.preview!!.stops.map{it.attractionId})
        assertEquals("",recreated.state.preview!!.stops[1].stayInput)
        assertFalse(ContentRules.validStops(recreated.state.preview!!.stops.map{DiscoveryStop(it.attractionId,it.stayInput.toIntOrNull()?:-1)}))
        assertNull(recreated.state.editor)
    }
    @Test fun processRestorePreservesPostAndUploadedImageWithoutRepeatingUpload() {
        val old=ContentDraftMemory();old.bindOwner("owner")
        old.state.editor=PostEditor(title="海边",body="还没写完",topic="散步",media=mutableListOf(ContentMedia("uploaded-one","/api/community/media/uploaded-one","image/png",123)),local=mutableListOf("content://picker/photo-2"),requestId="stable-request",submissionStarted=true)
        val recreated=ContentDraftMemory(old.encoded());val draft=recreated.state.editor!!
        assertEquals("还没写完",draft.body);assertEquals("uploaded-one",draft.media.single().id);assertEquals("content://picker/photo-2",draft.local.single())
        assertEquals("stable-request",draft.requestId);assertTrue(draft.submissionStarted)
    }
    @Test fun accountOrServiceChangeDiscardsPersonalEditorsAndPreview() {
        val memory=ContentDraftMemory();memory.bindOwner("server-a-user-a");memory.state.editor=PostEditor(body="private draft");memory.state.interaction=InteractionDraft("COMMENT",body="private reply")
        val restored=ContentDraftMemory(memory.encoded());assertTrue(restored.bindOwner("server-b-user-a"));assertNull(restored.state.editor);assertNull(restored.state.interaction);assertNull(restored.state.preview)
    }
    @Test fun explicitCancelSurvivesRecreationAndOversizedStateIsRejected() {
        val memory=ContentDraftMemory();memory.bindOwner("owner");memory.state.interaction=InteractionDraft("COMMENT",body="cancel me");memory.state.interaction=null
        assertNull(ContentDraftMemory(memory.encoded()).state.interaction)
        assertNull(ContentDraftMemory("x".repeat(100001)).state.editor)
        assertNull(ContentDraftMemory("malformed").state.preview)
    }
    @Test fun uncertainPostKeepsExactPayloadEvenIfVisibleEditorChangesBeforeRecreation() {
        val memory=ContentDraftMemory();memory.bindOwner("owner")
        val payload=PostBody("sent title","sent body","STORY","travel",listOf("a"),listOf("media"),"stable")
        memory.state.editor=PostEditor(title="sent title",body="sent body",topic="travel",requestId="stable",submissionStarted=true,submittedPayload=payload)
        memory.state.editor!!.body="new unsent input"
        val restored=ContentDraftMemory(memory.encoded()).state.editor!!
        assertEquals("sent body",restored.submittedPayload!!.body);assertEquals("stable",restored.submittedPayload!!.clientRequestId)
        assertEquals("new unsent input",restored.body)
    }
    @Test fun failedSendForcesResultReviewBeforeAChangedEditorCanPreviewOldPayload() {
        val draft=PostEditor(title="first title",body="first body",topic="travel",requestId="same-key")
        assertFalse(PostSubmission.requiresReview(draft))
        draft.submittedPayload=PostSubmission.payload(draft);draft.submissionStarted=true
        // Simulates stale editable widgets after a transport failure: the render gate must choose result review.
        draft.title="second unsent title";draft.body="second unsent body"
        assertTrue(PostSubmission.requiresReview(draft))
        assertEquals("first title",PostSubmission.payload(draft).title)
        assertEquals("same-key",PostSubmission.payload(draft).clientRequestId)
        val restored=ContentDraftMemory(ContentDraftMemory().also{it.bindOwner("owner");it.state.editor=draft}.encoded()).state.editor!!
        assertTrue(PostSubmission.requiresReview(restored));assertEquals("first body",PostSubmission.payload(restored).body)
    }
}
