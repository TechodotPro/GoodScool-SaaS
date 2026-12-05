/** SQLite persistence (node:sqlite). Every read of user data takes the owning userId: ownership is enforced here, not only in routes. */
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { newId, nowIso } from "../engine/profile.js";
import type { Capability, Feedback, PlanId, Profile } from "../engine/schemas.js";
import type { RunRecord } from "../engine/evaluation.js";

export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
export interface User { id: string; name: string; kind: "demo" | "user"; demoKey: string | null; createdAt: string }
export interface TokenInfo { id: string; name: string; scopes: string[]; createdAt: string; revokedAt: string | null; lastUsedAt: string | null }
export type StoredRun = RunRecord & { userId: string; output: string };

export class Store {
  readonly db: DatabaseSync;
  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    this.migrate();
  }
  private migrate() {
    this.db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)");
    const dir = new URL("./migrations/", import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      if (this.db.prepare("SELECT 1 FROM schema_migrations WHERE name = ?").get(f)) continue;
      this.db.exec(readFileSync(new URL(f, dir), "utf8"));
      this.db.prepare("INSERT INTO schema_migrations VALUES (?, ?)").run(f, nowIso());
    }
  }
  close() { this.db.close(); }
  private tx<T>(fn: () => T): T { this.db.exec("BEGIN"); try { const r = fn(); this.db.exec("COMMIT"); return r; } catch (e) { this.db.exec("ROLLBACK"); throw e; } }

  // ---- users & sessions
  createUser(name: string, kind: User["kind"], demoKey: string | null = null): User {
    const u: User = { id: newId("usr"), name, kind, demoKey, createdAt: nowIso() };
    this.db.prepare("INSERT INTO users VALUES (?,?,?,?,?)").run(u.id, u.name, u.kind, u.demoKey, u.createdAt);
    this.db.prepare("INSERT INTO entitlements VALUES (?,?,?)").run(u.id, "free", nowIso());
    return u;
  }
  private toUser = (r: any): User => ({ id: r.id, name: r.name, kind: r.kind, demoKey: r.demo_key, createdAt: r.created_at });
  getUser(id: string): User | null { const r = this.db.prepare("SELECT * FROM users WHERE id=?").get(id); return r ? this.toUser(r) : null; }
  demoUser(key: string): User | null { const r = this.db.prepare("SELECT * FROM users WHERE demo_key=?").get(key); return r ? this.toUser(r) : null; }
  createSession(userId: string): string { const t = randomBytes(24).toString("hex"); this.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(sha(t), userId, nowIso()); return t; }
  userForSession(token: string): User | null {
    const r: any = this.db.prepare("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=?").get(sha(token));
    return r ? this.toUser(r) : null;
  }
  deleteSession(token: string) { this.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(sha(token)); }

  // ---- profile
  getProfile(userId: string): Profile | null { const r: any = this.db.prepare("SELECT json FROM profiles WHERE user_id=?").get(userId); return r ? JSON.parse(r.json) : null; }
  saveProfile(p: Profile) {
    this.db.prepare("INSERT INTO profiles(id,user_id,json,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET json=excluded.json, updated_at=excluded.updated_at").run(p.id, p.userId, JSON.stringify(p), p.updatedAt);
  }

  // ---- capabilities
  insertCapability(c: Capability, note: string, source: string) {
    this.tx(() => {
      this.db.prepare("INSERT INTO capabilities VALUES (?,?,?,?,?,?,?,?)").run(c.id, c.userId, c.profileId, c.slug, c.status, c.version, JSON.stringify(c), c.updatedAt);
      this.db.prepare("INSERT INTO capability_versions VALUES (?,?,?,?,?,?)").run(c.id, c.version, JSON.stringify(c), note, source, c.updatedAt);
    });
  }
  /** Persist a new version of an existing capability. Version number must be exactly previous + 1. */
  saveNewVersion(c: Capability, note: string, source: string) {
    this.tx(() => {
      const cur: any = this.db.prepare("SELECT version FROM capabilities WHERE id=? AND user_id=?").get(c.id, c.userId);
      if (!cur) throw new Error("Capability not found");
      if (c.version !== cur.version + 1) throw new Error("Version conflict");
      this.db.prepare("UPDATE capabilities SET slug=?, status=?, version=?, json=?, updated_at=? WHERE id=? AND user_id=?").run(c.slug, c.status, c.version, JSON.stringify(c), c.updatedAt, c.id, c.userId);
      this.db.prepare("INSERT INTO capability_versions VALUES (?,?,?,?,?,?)").run(c.id, c.version, JSON.stringify(c), note, source, c.updatedAt);
    });
  }
  /** Status change without a content change (activate / disable). Keeps the version number. */
  setStatus(userId: string, id: string, status: Capability["status"]): Capability | null {
    const c = this.getCapability(userId, id);
    if (!c) return null;
    c.status = status; c.updatedAt = nowIso();
    this.db.prepare("UPDATE capabilities SET status=?, json=?, updated_at=? WHERE id=? AND user_id=?").run(status, JSON.stringify(c), c.updatedAt, id, userId);
    return c;
  }
  setReview(userId: string, id: string, reviewer: string): Capability | null {
    const c = this.getCapability(userId, id);
    if (!c) return null;
    c.provenance.review = { status: "expert-reviewed", reviewer, at: nowIso() };
    this.db.prepare("UPDATE capabilities SET json=? WHERE id=? AND user_id=?").run(JSON.stringify(c), id, userId);
    return c;
  }
  getCapability(userId: string, idOrSlug: string): Capability | null {
    const r: any = this.db.prepare("SELECT json FROM capabilities WHERE user_id=? AND (id=? OR slug=?)").get(userId, idOrSlug, idOrSlug);
    return r ? JSON.parse(r.json) : null;
  }
  listCapabilities(userId: string): Capability[] { return (this.db.prepare("SELECT json FROM capabilities WHERE user_id=? ORDER BY updated_at DESC").all(userId) as any[]).map((r) => JSON.parse(r.json)); }
  capabilityCount(userId: string): number { return (this.db.prepare("SELECT COUNT(*) n FROM capabilities WHERE user_id=?").get(userId) as any).n; }
  deleteCapability(userId: string, id: string): boolean {
    return this.tx(() => {
      const r = this.db.prepare("DELETE FROM capabilities WHERE id=? AND user_id=?").run(id, userId);
      if (!r.changes) return false;
      for (const t of ["capability_versions", "feedback", "eval_runs"]) this.db.prepare(`DELETE FROM ${t} WHERE capability_id=?`).run(id);
      return true;
    });
  }
  versions(userId: string, capId: string) {
    if (!this.getCapability(userId, capId)) return [];
    return (this.db.prepare("SELECT version,note,source,created_at,json FROM capability_versions WHERE capability_id=? ORDER BY version DESC").all(capId) as any[]).map((r) => ({ version: r.version, note: r.note, source: r.source, createdAt: r.created_at, capability: JSON.parse(r.json) as Capability }));
  }

  // ---- tokens (hashed at rest; the secret is shown once)
  createToken(userId: string, name: string, scopes: string[]): { id: string; token: string } {
    const token = `aptly_pat_${randomBytes(24).toString("hex")}`;
    const id = newId("tok");
    this.db.prepare("INSERT INTO api_tokens VALUES (?,?,?,?,?,?,NULL,NULL)").run(id, userId, name, sha(token), scopes.join(","), nowIso());
    return { id, token };
  }
  verifyToken(token: string): { userId: string; scopes: string[]; tokenId: string } | null {
    const r: any = this.db.prepare("SELECT id,user_id,scopes,revoked_at FROM api_tokens WHERE token_hash=?").get(sha(token));
    if (!r || r.revoked_at) return null;
    this.db.prepare("UPDATE api_tokens SET last_used_at=? WHERE id=?").run(nowIso(), r.id);
    return { userId: r.user_id, scopes: r.scopes.split(",").filter(Boolean), tokenId: r.id };
  }
  listTokens(userId: string): TokenInfo[] {
    return (this.db.prepare("SELECT * FROM api_tokens WHERE user_id=? ORDER BY created_at DESC").all(userId) as any[]).map((r) => ({ id: r.id, name: r.name, scopes: r.scopes.split(",").filter(Boolean), createdAt: r.created_at, revokedAt: r.revoked_at, lastUsedAt: r.last_used_at }));
  }
  revokeToken(userId: string, id: string): boolean { return this.db.prepare("UPDATE api_tokens SET revoked_at=? WHERE id=? AND user_id=? AND revoked_at IS NULL").run(nowIso(), id, userId).changes > 0; }

  // ---- feedback
  insertFeedback(f: Feedback) { this.db.prepare("INSERT INTO feedback VALUES (?,?,?,?,?)").run(f.id, f.userId, f.capabilityId, JSON.stringify(f), f.createdAt); }
  updateFeedback(f: Feedback) { this.db.prepare("UPDATE feedback SET json=? WHERE id=? AND user_id=?").run(JSON.stringify(f), f.id, f.userId); }
  getFeedback(userId: string, id: string): Feedback | null { const r: any = this.db.prepare("SELECT json FROM feedback WHERE id=? AND user_id=?").get(id, userId); return r ? JSON.parse(r.json) : null; }
  listFeedback(userId: string, capId?: string): Feedback[] {
    const rows = capId ? this.db.prepare("SELECT json FROM feedback WHERE user_id=? AND capability_id=? ORDER BY created_at DESC").all(userId, capId) : this.db.prepare("SELECT json FROM feedback WHERE user_id=? ORDER BY created_at DESC").all(userId);
    return (rows as any[]).map((r) => JSON.parse(r.json));
  }

  // ---- evaluation runs
  insertRun(r: StoredRun) { this.db.prepare("INSERT INTO eval_runs VALUES (?,?,?,?,?,?,?,?)").run(r.id, r.userId, r.capabilityId, r.scenarioId, r.condition, r.evidence, JSON.stringify(r), r.createdAt); }
  listRuns(userId: string, capId: string): StoredRun[] { return (this.db.prepare("SELECT json FROM eval_runs WHERE user_id=? AND capability_id=? ORDER BY created_at DESC").all(userId, capId) as any[]).map((r) => JSON.parse(r.json)); }

  // ---- audit, entitlements, billing, shares, events
  audit(userId: string, action: string, subject: string | null = null, meta: Record<string, string | number | boolean> | null = null) {
    this.db.prepare("INSERT INTO audit_log(user_id,action,subject,meta,created_at) VALUES (?,?,?,?,?)").run(userId, action, subject, meta ? JSON.stringify(meta) : null, nowIso());
  }
  listAudit(userId: string, limit = 100) { return (this.db.prepare("SELECT action,subject,meta,created_at FROM audit_log WHERE user_id=? ORDER BY id DESC LIMIT ?").all(userId, limit) as any[]).map((r) => ({ action: r.action, subject: r.subject, meta: r.meta ? JSON.parse(r.meta) : null, at: r.created_at })); }
  getPlan(userId: string): PlanId { return ((this.db.prepare("SELECT plan FROM entitlements WHERE user_id=?").get(userId) as any)?.plan ?? "free") as PlanId; }
  setPlan(userId: string, plan: PlanId, amountCents: number) {
    this.tx(() => {
      this.db.prepare("INSERT INTO entitlements VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET plan=excluded.plan, updated_at=excluded.updated_at").run(userId, plan, nowIso());
      this.db.prepare("INSERT INTO billing_events VALUES (?,?,?,?,?,?,?)").run(newId("bill"), userId, "simulated", "checkout", plan, amountCents, nowIso());
    });
  }
  insertShare(userId: string, snapshot: unknown): string { const id = randomBytes(6).toString("hex"); this.db.prepare("INSERT INTO shares VALUES (?,?,?,?)").run(id, userId, JSON.stringify(snapshot), nowIso()); return id; }
  getShare(id: string): { snapshot: any; createdAt: string } | null { const r: any = this.db.prepare("SELECT json,created_at FROM shares WHERE id=?").get(id); return r ? { snapshot: JSON.parse(r.json), createdAt: r.created_at } : null; }
  track(userId: string | null, name: string, ref: string | null = null) { this.db.prepare("INSERT INTO events(user_id,name,ref,created_at) VALUES (?,?,?,?)").run(userId, name, ref, nowIso()); }
  funnel(): { name: string; users: number; events: number }[] {
    return (this.db.prepare("SELECT name, COUNT(DISTINCT user_id) users, COUNT(*) events FROM events GROUP BY name").all() as any[]).map((r) => ({ name: r.name, users: r.users, events: r.events }));
  }

  // ---- data portability and deletion
  exportUser(userId: string) {
    const caps = this.listCapabilities(userId);
    return {
      exportedAt: nowIso(), user: this.getUser(userId), plan: this.getPlan(userId), profile: this.getProfile(userId), capabilities: caps,
      versions: Object.fromEntries(caps.map((c) => [c.id, this.versions(userId, c.id).map(({ capability, ...v }) => ({ ...v, capabilityVersion: capability.version }))])),
      feedback: this.listFeedback(userId), evaluationRuns: caps.flatMap((c) => this.listRuns(userId, c.id)), tokens: this.listTokens(userId), audit: this.listAudit(userId, 1000),
    };
  }
  /** Removes all of a user's data. Anonymised counters in `events` keep no user id afterwards. */
  deleteUserData(userId: string, removeUser: boolean) {
    this.tx(() => {
      for (const t of ["sessions", "profiles", "capabilities", "api_tokens", "feedback", "eval_runs", "shares", "billing_events"]) this.db.prepare(`DELETE FROM ${t} WHERE user_id=?`).run(userId);
      this.db.prepare("DELETE FROM capability_versions WHERE capability_id NOT IN (SELECT id FROM capabilities)").run();
      this.db.prepare("UPDATE events SET user_id=NULL WHERE user_id=?").run(userId);
      this.db.prepare("DELETE FROM audit_log WHERE user_id=?").run(userId);
      this.db.prepare("UPDATE entitlements SET plan='free', updated_at=? WHERE user_id=?").run(nowIso(), userId);
      if (removeUser) { this.db.prepare("DELETE FROM entitlements WHERE user_id=?").run(userId); this.db.prepare("DELETE FROM users WHERE id=?").run(userId); }
    });
  }
}
