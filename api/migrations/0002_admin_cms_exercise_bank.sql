-- Paidago — Migración 0002: Admin, Cohortes, CMS de Clases con Versionado y Banco de Ejercicios
PRAGMA foreign_keys = OFF;

CREATE TABLE users_new (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  preferred_track TEXT DEFAULT 'paes-m1',
  course_level TEXT NOT NULL DEFAULT 'paes-m1',
  cohort_code TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  admin_notes TEXT NOT NULL DEFAULT '',
  last_login_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO users_new (
  id,
  email,
  display_name,
  password_hash,
  role,
  preferred_track,
  course_level,
  cohort_code,
  is_active,
  admin_notes,
  last_login_at,
  created_at,
  updated_at
)
SELECT
  id,
  email,
  display_name,
  password_hash,
  role,
  COALESCE(preferred_track, 'paes-m1'),
  COALESCE(preferred_track, 'paes-m1'),
  NULL,
  1,
  '',
  NULL,
  created_at,
  updated_at
FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);
CREATE INDEX IF NOT EXISTS idx_users_cohort ON users(cohort_code);

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS cohorts (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  track_id TEXT NOT NULL DEFAULT 'paes-m1',
  description TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS module_overrides (
  module_id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  unit_number INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 100,
  code TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  oas_json TEXT NOT NULL DEFAULT '[]',
  kind TEXT NOT NULL DEFAULT 'module',
  estimated_minutes INTEGER NOT NULL DEFAULT 35,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'draft', 'coming_soon', 'hidden')),
  is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1)),
  lesson_json TEXT,
  practice_meta_json TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_module_overrides_track_order ON module_overrides(track_id, sort_order);

CREATE TABLE IF NOT EXISTS module_revisions (
  id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL,
  version INTEGER NOT NULL,
  snapshot_json TEXT NOT NULL,
  change_note TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_module_revisions_module_version ON module_revisions(module_id, version DESC);

CREATE TABLE IF NOT EXISTS exercise_bank (
  id TEXT PRIMARY KEY,
  module_id TEXT,
  track_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  oa_codes_json TEXT NOT NULL DEFAULT '[]',
  skill TEXT NOT NULL DEFAULT 'Resolver problemas',
  question_type TEXT NOT NULL DEFAULT 'multiple_choice' CHECK (question_type IN ('multiple_choice', 'data_sufficiency', 'graph_choice', 'open_ended')),
  difficulty TEXT NOT NULL DEFAULT 'media' CHECK (difficulty IN ('basica', 'media', 'alta')),
  question_number INTEGER,
  section_label TEXT NOT NULL DEFAULT '',
  prompt_latex TEXT NOT NULL DEFAULT '',
  prompt_blocks_json TEXT NOT NULL DEFAULT '[]',
  options_json TEXT NOT NULL DEFAULT '[]',
  correct_answer TEXT,
  solution_summary_latex TEXT NOT NULL DEFAULT '',
  solution_blocks_json TEXT NOT NULL DEFAULT '[]',
  distractor_errors_json TEXT NOT NULL DEFAULT '{}',
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_origin TEXT NOT NULL DEFAULT 'seed' CHECK (source_origin IN ('seed', 'admin_manual', 'ingested', 'ai_isomorphic', 'agent_verified')),
  source_label TEXT NOT NULL DEFAULT '',
  parent_exercise_id TEXT REFERENCES exercise_bank(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  verified_by_python INTEGER NOT NULL DEFAULT 0 CHECK (verified_by_python IN (0, 1)),
  search_text TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_exercise_bank_module_status_num ON exercise_bank(module_id, status, question_number);
CREATE INDEX IF NOT EXISTS idx_exercise_bank_track_axis_status ON exercise_bank(track_id, axis_id, status);
CREATE INDEX IF NOT EXISTS idx_exercise_bank_parent ON exercise_bank(parent_exercise_id);

CREATE TABLE IF NOT EXISTS ingestion_batches (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  input_format TEXT NOT NULL CHECK (input_format IN ('latex', 'json', 'markdown', 'text', 'pdf', 'image')),
  raw_excerpt TEXT NOT NULL DEFAULT '',
  items_created INTEGER NOT NULL DEFAULT 0,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_ingestion_batches_created ON ingestion_batches(created_at DESC);
