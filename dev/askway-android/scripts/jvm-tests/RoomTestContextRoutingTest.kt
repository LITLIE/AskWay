package com.askway.app.trip

import android.content.Context
import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import java.io.File
import java.util.UUID
import org.junit.Assert.*
import org.junit.Test

/** Verifies real test-helper dispatch using path-only Android boundaries, not Room/database persistence. */
class RoomTestContextRoutingTest {
    private class Base(private val files: File) : Context() {
        var delegatedOpens=0; var delegatedDeletes=0
        override fun getFilesDir()=files
        override fun getDatabasePath(name: String)=File(files,"production-$name")
        override fun openOrCreateDatabase(name: String,mode: Int,factory: SQLiteDatabase.CursorFactory?): SQLiteDatabase {
            delegatedOpens++; return SQLiteDatabase.openOrCreateDatabase(getDatabasePath(name),factory)
        }
        override fun openOrCreateDatabase(name: String,mode: Int,factory: SQLiteDatabase.CursorFactory?,handler: DatabaseErrorHandler?): SQLiteDatabase {
            delegatedOpens++; return SQLiteDatabase.openOrCreateDatabase(getDatabasePath(name).path,factory,handler)
        }
        override fun deleteDatabase(name: String): Boolean { delegatedDeletes++; return getDatabasePath(name).delete() }
    }
    private fun scenario(block: (Base,IsolatedRoomTestContext)->Unit) {
        val temporary=File(requireNotNull(System.getProperty("java.io.tmpdir"))).canonicalFile
        val root=File(temporary,"g2-routing-${UUID.randomUUID()}").canonicalFile
        require(root.parentFile==temporary); root.mkdir()
        val base=Base(root); val context=IsolatedRoomTestContext(base,File(root,"g2-room-recovery-case"))
        try { block(base,context) }
        finally {
            context.directory.listFiles()?.forEach { require(it.canonicalFile.parentFile==context.directory.canonicalFile); it.delete() }
            context.directory.delete(); root.listFiles()?.forEach { require(it.canonicalFile.parentFile==root); it.delete() }; root.delete()
        }
    }
    @Test fun bothOpenOverloadsUseValidatedIsolatedPathWithoutDelegatingToTarget() = scenario { base,context ->
        val expected=File(context.directory,"askway_progress.db").canonicalPath
        context.openOrCreateDatabase("askway_progress.db",Context.MODE_PRIVATE,null).use { assertEquals(expected,File(it.path).canonicalPath) }
        context.openOrCreateDatabase("askway_progress.db",Context.MODE_ENABLE_WRITE_AHEAD_LOGGING,null,DatabaseErrorHandler {}).use {
            assertEquals(expected,File(it.path).canonicalPath)
        }
        assertEquals(0,base.delegatedOpens)
    }
    @Test fun unexpectedOrTraversalDatabaseNamesAreRejectedBeforeAnyOpen() = scenario { base,context ->
        for(name in listOf("../askway_progress.db","other.db",File(context.directory.parentFile,"outside.db").absolutePath)) {
            assertThrows(IllegalArgumentException::class.java) { context.openOrCreateDatabase(name,0,null) }
        }
        assertEquals(0,base.delegatedOpens)
    }
    @Test fun deleteUsesOnlyTestDatabaseAndPreservesControlledTargetSentinel() = scenario { base,context ->
        val target=base.getDatabasePath("askway_progress.db"); target.writeText("controlled target sentinel")
        val test=File(context.directory,"askway_progress.db"); test.writeText("controlled test sentinel")
        assertTrue(context.deleteDatabase("askway_progress.db")); assertFalse(test.exists())
        assertEquals("controlled target sentinel",target.readText()); assertEquals(0,base.delegatedDeletes)
    }
}
