package com.askway.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(entities = [ProgressEntity::class, OwnedSnapshotEntity::class, TripStateEntity::class], version = 2, exportSchema = false)
abstract class AppDatabase : RoomDatabase() {
    abstract fun progressDao(): ProgressDao
    abstract fun tripCacheDao(): TripCacheDao
    companion object {
        val MIGRATION_1_2 = object : Migration(1,2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                // Legacy rows have no provable owner. Preserve them in an unreachable reserved scope.
                LocalSchemaMigration.version1To2.forEach { db.execSQL(it) }
            }
        }
        @Volatile private var instance: AppDatabase? = null
        fun get(context: Context): AppDatabase = instance ?: synchronized(this) {
            instance ?: Room.databaseBuilder(context.applicationContext,AppDatabase::class.java,"askway_progress.db")
                .addMigrations(MIGRATION_1_2).build().also { instance = it }
        }
    }
}
