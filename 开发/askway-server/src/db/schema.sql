-- schema.sql —— 问途 AskWay 建表 DDL（系统设计 §3 数据模型 + §5.1 枚举）
-- 约定：表名大写下划线；字段名小写下划线；时间 ISO8601 UTC；坐标 GCJ-02
-- 注意：高德专有字段一律不落库（G7，仅在线查询）

PRAGMA foreign_keys = ON;

-- ============ 用户 ============
CREATE TABLE IF NOT EXISTS USER (
  user_id     TEXT PRIMARY KEY,
  account     TEXT NOT NULL UNIQUE,
  pwd_hash    TEXT NOT NULL,
  pwd_salt    TEXT NOT NULL,
  nickname    TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

-- ============ 条件集（偏好） ============
CREATE TABLE IF NOT EXISTS PREFERENCE (
  pref_id         TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL,
  trip_date       TEXT,
  depart_time     TEXT,
  duration_limit  INTEGER,
  origin          TEXT,
  destination     TEXT,
  budget_scope    TEXT,               -- PER_PERSON | PER_GROUP
  budget_amount   INTEGER,
  party_size      INTEGER,
  walk_limit      INTEGER,            -- 米
  must_visit      TEXT NOT NULL DEFAULT '[]',  -- JSON string[]
  avoid_visit     TEXT NOT NULL DEFAULT '[]',  -- JSON string[]
  pet_need        INTEGER NOT NULL DEFAULT 0,  -- bool
  allowed_modes   TEXT NOT NULL DEFAULT '["WALK","BIKE","BUS"]',
  field_notes     TEXT NOT NULL DEFAULT '{}',
  unresolved_places TEXT NOT NULL DEFAULT '{"mustVisit":[],"avoidVisit":[]}',
  field_states    TEXT NOT NULL DEFAULT '{}',  -- JSON { field: FieldState }
  status          TEXT NOT NULL DEFAULT 'DRAFT', -- DRAFT | CONFIRMED
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES USER(user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_preference_user ON PREFERENCE(user_id);

-- ============ 景点（自有数据） ============
CREATE TABLE IF NOT EXISTS ATTRACTION (
  attraction_id     TEXT PRIMARY KEY,   -- 如 ZS-001
  name              TEXT NOT NULL,
  type              TEXT,
  lat               REAL NOT NULL,
  lng               REAL NOT NULL,
  coord_system      TEXT NOT NULL DEFAULT 'GCJ02',
  stay_duration_min INTEGER NOT NULL,
  open_info         TEXT NOT NULL DEFAULT '{}',  -- JSON { state, text }
  fee_info          TEXT NOT NULL DEFAULT '{}',  -- JSON { state, amount, text }
  coastline_side    TEXT,
  shade_nearby      INTEGER NOT NULL DEFAULT 0,  -- bool
  safety_note       TEXT NOT NULL DEFAULT '',
  bus_reachable     INTEGER NOT NULL DEFAULT 0,  -- bool
  bus_schedule      TEXT NOT NULL DEFAULT '{}',  -- JSON { known, text }
  verify_status     TEXT NOT NULL DEFAULT 'UNVERIFIED', -- UNVERIFIED | VERIFIED
  pet_policy        TEXT NOT NULL DEFAULT 'UNKNOWN',
  source_refs       TEXT NOT NULL DEFAULT '[]'   -- JSON string[]
);
CREATE INDEX IF NOT EXISTS idx_attraction_name ON ATTRACTION(name);

-- ============ 讲解内容 ============
CREATE TABLE IF NOT EXISTS GUIDE_CONTENT (
  content_id     TEXT PRIMARY KEY,
  attraction_id  TEXT NOT NULL,
  text           TEXT NOT NULL,
  audio_url      TEXT NOT NULL DEFAULT '',
  trigger_radius INTEGER NOT NULL DEFAULT 300,  -- 米
  source_refs    TEXT NOT NULL DEFAULT '[]',    -- JSON string[]
  FOREIGN KEY (attraction_id) REFERENCES ATTRACTION(attraction_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_guide_attraction ON GUIDE_CONTENT(attraction_id);

-- ============ 行程版本 ============
CREATE TABLE IF NOT EXISTS TRIP_VERSION (
  version_id                TEXT PRIMARY KEY,
  user_id                   TEXT NOT NULL,
  version_no                INTEGER NOT NULL,
  status                    TEXT NOT NULL DEFAULT 'DRAFT',  -- DRAFT | CONFIRMED | READ
  summary                   TEXT NOT NULL DEFAULT '{}',     -- JSON
  confirmed_pref_snapshot   TEXT NOT NULL DEFAULT '{}',     -- JSON
  journey_snapshot          TEXT NOT NULL DEFAULT '{}',     -- self-owned estimates only
  created_at                TEXT NOT NULL,
  updated_at                TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES USER(user_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_tripversion_user ON TRIP_VERSION(user_id, version_no);

-- ============ 行程活动项 ============
CREATE TABLE IF NOT EXISTS TRIP_ACTIVITY (
  activity_id       TEXT PRIMARY KEY,
  version_id        TEXT NOT NULL,
  seq               INTEGER NOT NULL,
  attraction_id     TEXT NOT NULL,
  planned_arrive    TEXT,               -- ISO8601
  planned_leave     TEXT,               -- ISO8601
  stay_duration_min INTEGER NOT NULL,
  est_fee           INTEGER NOT NULL DEFAULT 0,
  leg_route_time    INTEGER NOT NULL DEFAULT 0,  -- 秒
  leg_mode          TEXT NOT NULL DEFAULT 'WALK', -- WALK | BIKE | BUS
  reason            TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (version_id) REFERENCES TRIP_VERSION(version_id) ON DELETE CASCADE,
  FOREIGN KEY (attraction_id) REFERENCES ATTRACTION(attraction_id)
);
CREATE INDEX IF NOT EXISTS idx_activity_version ON TRIP_ACTIVITY(version_id, seq);
