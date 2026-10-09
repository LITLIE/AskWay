"""Execute the production migration SQL and DAO update statements against SQLite in memory.

This validates our SQL/data boundary, not Room code generation or Android lifecycle behavior.
"""
from pathlib import Path
import re
import sqlite3
import unittest

ROOT = Path(__file__).resolve().parents[1]
LOCAL = ROOT / "app/src/main/java/com/askway/app/data/local"
SQL = re.findall(r'^\s*"([^"]+)"', (LOCAL / "LocalSchemaMigration.kt").read_text(encoding="utf-8"), re.M)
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

    def test_legacy_progress_is_preserved_without_guessing_owner(self):
        self.assertEqual(
            self.db.execute("SELECT * FROM exec_progress").fetchall(),
            [("legacy-unscoped", "v1", "a1", 1, 1, 50, 100, 50)],
        )
        self.assertEqual(self.db.execute("SELECT COUNT(*) FROM exec_progress WHERE scopeKey='user-a'").fetchone()[0], 0)

    def test_user_and_server_scopes_can_share_version_and_activity_ids(self):
        for scope in ("server1-user-a", "server1-user-b", "server2-user-a"):
            self.db.execute("INSERT INTO exec_progress VALUES (?, 'v1','a1',0,0,0,0,0)", (scope,))
        params = dict(scopeKey="server1-user-a", versionId="v1", activityId="a1", arrived=1, now=200, cooldownUntil=500)
        # Execute the exact queries consumed by Room, so omitting any scope predicate is observable.
        for query in QUERIES:
            if query.startswith("UPDATE"):
                self.db.execute(query, params)
        rows = dict((r[0], r[1:]) for r in self.db.execute("SELECT scopeKey,arrived,played,playedAt,cooldownUntil FROM exec_progress"))
        self.assertEqual(rows["server1-user-a"], (1,1,200,500))
        self.assertEqual(rows["server1-user-b"], (0,0,0,0))
        self.assertEqual(rows["server2-user-a"], (0,0,0,0))
        self.assertEqual(rows["legacy-unscoped"], (1,1,50,100))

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
