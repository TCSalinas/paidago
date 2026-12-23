-- Paidago — Esquema inicial Cloudflare D1 (SQLite)
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher')),
  preferred_track TEXT DEFAULT 'paes-m1',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS oauth_accounts (
  provider TEXT NOT NULL CHECK (provider IN ('google')),
  provider_user_id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (provider, provider_user_id)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS progress_modules (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  lesson_completed INTEGER NOT NULL DEFAULT 0 CHECK (lesson_completed IN (0, 1)),
  lesson_completed_at TEXT,
  guide_completed INTEGER NOT NULL DEFAULT 0 CHECK (guide_completed IN (0, 1)),
  best_score_pct REAL,
  last_accessed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, module_id)
);
CREATE INDEX IF NOT EXISTS idx_progress_user_track ON progress_modules(user_id, track_id);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('practice', 'simulacro', 'error_review')),
  total_questions INTEGER NOT NULL,
  correct_count INTEGER NOT NULL,
  score_pct REAL NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  answers_json TEXT NOT NULL,
  skill_breakdown_json TEXT NOT NULL,
  completed_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, id)
);
CREATE INDEX IF NOT EXISTS idx_attempts_user_date ON quiz_attempts(user_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS error_bank (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  question_key TEXT NOT NULL,
  module_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  skill TEXT NOT NULL,
  last_wrong_answer TEXT,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  resolved INTEGER NOT NULL DEFAULT 0 CHECK (resolved IN (0, 1)),
  last_seen_at TEXT NOT NULL DEFAULT (datetime('now')),
  resolved_at TEXT,
  PRIMARY KEY (user_id, question_key)
);
CREATE INDEX IF NOT EXISTS idx_errors_user_open ON error_bank(user_id, resolved, last_seen_at DESC);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_key TEXT NOT NULL,
  item_type TEXT NOT NULL CHECK (item_type IN ('lesson', 'question')),
  module_id TEXT NOT NULL,
  label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, item_key)
);

CREATE TABLE IF NOT EXISTS study_activity_daily (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  study_date TEXT NOT NULL,
  actions_count INTEGER NOT NULL DEFAULT 1,
  minutes_spent INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, study_date)
);
