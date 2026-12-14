"""Execute the production migration SQL and DAO update statements against SQLite in memory.

This validates our SQL/data boundary, not Room code generation or Android lifecycle behavior.
"""
from pathlib import Path
import re
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / "app/src/main/java/com/askway/app/data/local"
MIGRATION = (LOCAL / "LocalSchemaMigration.kt").read_text(encoding="utf-8")
def migration(name):
    body = re.search(r"val " + name + r" = listOf\((.*?)\n    \)", MIGRATION, re.S).group(1)
    return re.findall(r'^\s*"([^"]+)"', body, re.M)
SQL = migration("version1To2") + migration("version2To3")
QUERIES = re.findall(r'@Query\("([^"]+)"\)', (LOCAL / "ProgressDao.kt").read_text(encoding="utf-8"))


class LocalMigrationTest(unittest.TestCase):
    def setUp(self):
        self.db = sqlite3.connect(":memory:")
        self.db.execute("CREATE TABLE exec_progress (versionId TEXT NOT NULL, activityId TEXT NOT NULL, arrived INTEGER NOT NULL, played INTEGER NOT NULL, playedAt INTEGER NOT NULL, cooldownUntil INTEGER NOT NULL, updatedAt INTEGER NOT NULL, PRIMARY KEY(versionId,activityId))")
        self.db.execute("INSERT INTO exec_progress VALUES ('v1','a1',1,1,50,100,50)")
        self.db.commit()
        with self.db:
            for statement in SQL:
                self.db.execute(statement)

    def tearDown(self):
        self.db.close()

    def test_migration_adds_completion_without_completing_arrived_legacy_stops(self):
        columns = [r[1] for r in self.db.execute("PRAGMA table_info(exec_progress)")]
        self.assertIn("completed", columns)
        self.assertEqual(self.db.execute("SELECT arrived,completed,played FROM exec_progress").fetchall(), [(1,0,1)])

    def test_version2_to3_preserves_scoped_rows_and_defaults_completion_to_false(self):
        db = sqlite3.connect(":memory:")
        try:
            db.execute("CREATE TABLE exec_progress (scopeKey TEXT NOT NULL, versionId TEXT NOT NULL, activityId TEXT NOT NULL, arrived INTEGER NOT NULL, played INTEGER NOT NULL, playedAt INTEGER NOT NULL, cooldownUntil INTEGER NOT NULL, updatedAt INTEGER NOT NULL, PRIMARY KEY(scopeKey,versionId,activityId))")
            db.execute("INSERT INTO exec_progress VALUES ('server-user-a','v7','stop-1',1,1,50,100,50)")
            db.execute("INSERT INTO exec_progress VALUES ('server-user-b','v7','stop-1',0,0,0,0,0)")
            with db:
                for statement in migration("version2To3"):
                    db.execute(statement)
            self.assertEqual(
                db.execute("SELECT scopeKey,versionId,activityId,arrived,played,playedAt,cooldownUntil,updatedAt,completed FROM exec_progress ORDER BY scopeKey").fetchall(),
                [
                    ("server-user-a", "v7", "stop-1", 1, 1, 50, 100, 50, 0),
                    ("server-user-b", "v7", "stop-1", 0, 0, 0, 0, 0, 0),
                ],
            )
        finally:
            db.close()

    def test_migrated_tables_match_room_entity_column_and_primary_key_contracts(self):
        expected = {
            "exec_progress": ["scopeKey", "versionId", "activityId", "arrived", "played", "playedAt", "cooldownUntil", "updatedAt", "completed"],
            "owned_snapshots": ["scopeKey", "versionId", "payload"],
            "trip_state": ["scopeKey", "executionVersionId", "latestVersionId"],
        }
        primary_keys = {
            "exec_progress": {"scopeKey": 1, "versionId": 2, "activityId": 3},
            "owned_snapshots": {"scopeKey": 1, "versionId": 2},
            "trip_state": {"scopeKey": 1},
        }
        for table, names in expected.items():
            info = self.db.execute(f"PRAGMA table_info({table})").fetchall()
            self.assertEqual([column[1] for column in info], names)
            self.assertEqual({column[1]: column[5] for column in info if column[5]}, primary_keys[table])

    def test_legacy_progress_is_preserved_without_guessing_owner(self):
        self.assertEqual(
            self.db.execute("SELECT scopeKey,versionId,activityId,arrived,played,playedAt,cooldownUntil,updatedAt FROM exec_progress").fetchall(),
            [("legacy-unscoped", "v1", "a1", 1, 1, 50, 100, 50)],
        )
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM exec_progress WHERE scopeKey='user-a'").fetchone()[0], 0)

    def test_user_and_server_scopes_can_share_version_and_activity_ids(self):
        for scope in ("server1-user-a", "server1-user-b", "server2-user-a"):
            self.db.execute("INSERT INTO exec_progress VALUES (?, 'v1','a1',0,0,0,0,0,0)", (scope,))
        params = dict(scopeKey="server1-user-a", versionId="v1", activityId="a1", arrived=1, completed=0, now=200, cooldownUntil=500)
        # Execute the exact queries consumed by Room, so omitting any scope predicate is observable.
        for query in QUERIES:
            if query.startswith("UPDATE"):
                self.db.execute(query, params)
        rows = dict((r[0], r[1:]) for r in self.db.execute("SELECT scopeKey,arrived,played,playedAt,cooldownUntil FROM exec_progress"))
        self.assertEqual(rows["server1-user-a"], (1,1,200,500))
        self.assertEqual(rows["server1-user-b"], (0,0,0,0))
        self.assertEqual(rows["server2-user-a"], (0,0,0,0))
        self.assertEqual(rows["legacy-unscoped"], (1,1,50,100))

    def test_completion_and_undo_preserve_playback_and_version_isolation(self):
        self.db.execute("INSERT INTO exec_progress VALUES ('a','v1','a1',0,1,50,100,50,0)")
        self.db.execute("INSERT INTO exec_progress VALUES ('a','v2','a1',0,0,0,0,0,0)")
        complete = next(q for q in QUERIES if q.startswith("UPDATE exec_progress SET completed="))
        arrive = next(q for q in QUERIES if q.startswith("UPDATE exec_progress SET arrived="))
        params = dict(scopeKey="a",versionId="v1",activityId="a1",now=200,completed=1,arrived=0)
        self.db.execute(complete,params)
        self.assertEqual(self.db.execute("SELECT arrived,completed,played FROM exec_progress WHERE scopeKey='a' AND versionId='v1'").fetchone(),(1,1,1))
        self.db.execute(complete,{**params,"completed":0})
        self.assertEqual(self.db.execute("SELECT arrived,completed,played FROM exec_progress WHERE scopeKey='a' AND versionId='v1'").fetchone(),(1,0,1))
        self.db.execute(arrive,params)
        self.assertEqual(self.db.execute("SELECT arrived,completed,played,playedAt,cooldownUntil FROM exec_progress WHERE scopeKey='a' AND versionId='v1'").fetchone(),(0,0,1,50,100))
        self.assertEqual(self.db.execute("SELECT arrived,completed,played FROM exec_progress WHERE scopeKey='a' AND versionId='v2'").fetchone(),(0,0,0))

    def test_execution_and_query_pointers_are_independent_and_snapshots_are_scoped(self):
        self.db.execute("INSERT INTO trip_state VALUES ('a','v1','v2')")
        self.db.execute("INSERT INTO trip_state VALUES ('b','v8','v9')")
        self.db.execute("UPDATE trip_state SET latestVersionId='v3' WHERE scopeKey='a'")
        self.assertEqual(self.db.execute("SELECT * FROM trip_state ORDER BY scopeKey").fetchall(), [("a","v1","v3"),("b","v8","v9")])
        self.db.execute("INSERT INTO owned_snapshots VALUES ('a','v1','own-a')")
        self.db.execute("INSERT INTO owned_snapshots VALUES ('b','v1','own-b')")
        self.assertEqual(self.db.execute("SELECT payload FROM owned_snapshots WHERE scopeKey='a' AND versionId='v1'").fetchone()[0], "own-a")


if __name__ == "__main__":
    unittest.main(verbosity=2)
