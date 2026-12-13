package com.askway.app.content

import androidx.lifecycle.SavedStateHandle
import org.junit.Assert.*
import org.junit.Test

class ContentSavedStateHandleTest {
    @Test fun frameworkSavedStateRebuildRetainsDraftAcrossNewViewModel() {
        val handle=SavedStateHandle();val first=ContentDraftSession(handle);first.bind("owner",4)
        first.editor=PostEditor(title="未提交的标题",body="未提交的正文",topic="旅行")
        first.editor!!.body="旋转前的最后输入";first.persist()
        val restored=ContentDraftSession(SavedStateHandle(mapOf("content_drafts" to handle.get<String>("content_drafts"))))
        restored.bind("owner",0)
        assertEquals("旋转前的最后输入",restored.editor?.body)
        assertFalse(restored.editor!!.submissionStarted)
        restored.bind("other-owner",1);assertNull(restored.editor)
    }
}
