package com.askway.app.trip

import android.content.Context
import android.content.ContextWrapper
import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import java.io.File

/** Test-only database context. No production database, schema or singleton API is modified. */
internal class IsolatedRoomTestContext(base: Context,directory: File) : ContextWrapper(base) {
    val directory: File=directory.canonicalFile
    val databaseFile: File=File(this.directory,DATABASE_NAME).canonicalFile
    init {
        // Validate the exact directory and filename before mkdir or any SQLite open/write.
        require(this.directory.parentFile==base.filesDir.canonicalFile && this.directory.name.startsWith("g2-room-recovery-"))
        require(databaseFile.parentFile==this.directory && databaseFile!=base.getDatabasePath(DATABASE_NAME).canonicalFile)
        check(this.directory.mkdirs() || this.directory.isDirectory)
    }
    override fun getApplicationContext(): Context=this
    override fun getDatabasePath(name: String): File {
        require(name==DATABASE_NAME) { "Unexpected test database name" }
        val result=File(directory,name).canonicalFile
        require(result==databaseFile && result.parentFile==directory) { "Test database path escaped its isolated directory" }
        return result
    }
    override fun openOrCreateDatabase(name: String,mode: Int,factory: SQLiteDatabase.CursorFactory?): SQLiteDatabase {
        val path=getDatabasePath(name)
        return validateOpened(SQLiteDatabase.openOrCreateDatabase(path,factory),path,mode)
    }
    override fun openOrCreateDatabase(name: String,mode: Int,factory: SQLiteDatabase.CursorFactory?,errorHandler: DatabaseErrorHandler?): SQLiteDatabase {
        val path=getDatabasePath(name)
        return validateOpened(SQLiteDatabase.openOrCreateDatabase(path.path,factory,errorHandler),path,mode)
    }
    private fun validateOpened(database: SQLiteDatabase,path: File,mode: Int): SQLiteDatabase {
        check(File(database.path).canonicalFile==path) { "SQLite opened an unexpected test path" }
        if(mode and Context.MODE_ENABLE_WRITE_AHEAD_LOGGING!=0) database.enableWriteAheadLogging()
        return database
    }
    override fun deleteDatabase(name: String)=SQLiteDatabase.deleteDatabase(getDatabasePath(name))
    override fun databaseList(): Array<String> = if(databaseFile.isFile) arrayOf(DATABASE_NAME) else emptyArray()
    companion object { private const val DATABASE_NAME="askway_progress.db" }
}
