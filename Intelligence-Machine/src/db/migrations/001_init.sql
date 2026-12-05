CREATE TABLE users (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, demo_key TEXT, created_at TEXT NOT NULL);
CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE profiles (id TEXT PRIMARY KEY, user_id TEXT NOT NULL UNIQUE, json TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE capabilities (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, profile_id TEXT NOT NULL, slug TEXT NOT NULL, status TEXT NOT NULL, version INTEGER NOT NULL, json TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX idx_caps_user ON capabilities(user_id);
CREATE TABLE capability_versions (capability_id TEXT NOT NULL, version INTEGER NOT NULL, json TEXT NOT NULL, note TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (capability_id, version));
CREATE TABLE api_tokens (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, scopes TEXT NOT NULL, created_at TEXT NOT NULL, revoked_at TEXT, last_used_at TEXT);
CREATE TABLE feedback (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, capability_id TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX idx_fb_user ON feedback(user_id);
CREATE TABLE eval_runs (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, capability_id TEXT NOT NULL, scenario_id TEXT NOT NULL, condition TEXT NOT NULL, evidence TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX idx_eval_user ON eval_runs(user_id, capability_id);
-- Audit log stores WHAT happened, never the content of profiles, capabilities or tokens.
CREATE TABLE audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL, action TEXT NOT NULL, subject TEXT, meta TEXT, created_at TEXT NOT NULL);
CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE TABLE entitlements (user_id TEXT PRIMARY KEY, plan TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE billing_events (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, provider TEXT NOT NULL, kind TEXT NOT NULL, plan TEXT NOT NULL, amount_cents INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE shares (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, json TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE events (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, name TEXT NOT NULL, ref TEXT, created_at TEXT NOT NULL);
CREATE INDEX idx_events_name ON events(name);
