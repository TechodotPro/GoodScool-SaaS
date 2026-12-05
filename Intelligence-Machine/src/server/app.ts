/** HTTP API (Hono). Prototype-grade auth: cookie session bound to a workspace. See ARCHITECTURE.md for production gaps. */
import { createMcpHandler } from "@modelcontextprotocol/server";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { ZodError, z } from "zod";
import { AppError, Service } from "../app/service.js";
import type { User } from "../db/store.js";
import { Condition } from "../engine/schemas.js";
import { buildMcpServer } from "../mcp/server.js";

type Env = { Variables: { user: User } };
const COOKIE = "aptly_session";

export function createApp(svc: Service, opts: { staticRoot?: string } = {}) {
  const app = new Hono<Env>();
  const prod = process.env.NODE_ENV === "production";

  app.use("*", async (c, next) => {
    await next();
    c.header("X-Content-Type-Options", "nosniff");
    c.header("Referrer-Policy", "no-referrer");
    c.header("X-Frame-Options", "DENY");
    if (prod) c.header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; frame-ancestors 'none'");
  });
  app.use("/api/*", bodyLimit({ maxSize: 512 * 1024, onError: (c) => c.json({ error: { code: "TOO_LARGE", message: "Request too large" } }, 413) }));
  // State-changing API calls must be JSON: blocks cross-site form posts (cookie is also SameSite=Lax).
  app.use("/api/*", async (c, next) => {
    if (["POST", "PUT", "PATCH", "DELETE"].includes(c.req.method) && c.req.header("content-length") !== "0" && c.req.raw.body && !(c.req.header("content-type") ?? "").includes("application/json"))
      return c.json({ error: { code: "UNSUPPORTED_MEDIA", message: "JSON required" } }, 415);
    await next();
  });

  app.onError((e, c) => {
    if (e instanceof AppError) return c.json({ error: { code: e.code, message: e.message, details: e.details } }, e.status as any);
    if (e instanceof ZodError) return c.json({ error: { code: "BAD_REQUEST", message: "Some fields are invalid.", details: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) } }, 400);
    if (e instanceof SyntaxError) return c.json({ error: { code: "BAD_JSON", message: "Request body is not valid JSON" } }, 400);
    console.error("Unhandled error:", e.name); // name only: messages may contain user content
    return c.json({ error: { code: "INTERNAL", message: "Something went wrong on our side." } }, 500);
  });

  const sessionUser = (c: Context): User | null => { const t = getCookie(c, COOKIE); return t ? svc.store.userForSession(t) : null; };
  const auth = async (c: Context<Env>, next: () => Promise<void>) => {
    const u = sessionUser(c);
    if (!u) return c.json({ error: { code: "UNAUTHENTICATED", message: "Open a workspace first." } }, 401);
    c.set("user", u);
    await next();
  };
  const body = async (c: Context) => (c.req.header("content-type")?.includes("json") ? await c.req.json() : {});
  const startSession = (c: Context, r: { user: User; token: string }) => {
    setCookie(c, COOKIE, r.token, { httpOnly: true, sameSite: "Lax", path: "/", secure: /^https:/.test(svc.config.baseUrl), maxAge: 60 * 60 * 24 * 30 });
    return c.json({ user: publicUser(r.user) });
  };
  const publicUser = (u: User) => ({ id: u.id, name: u.name, kind: u.kind, demoKey: u.demoKey });

  // ---------------------------------------------------------------- public
  app.get("/api/health", (c) => c.json({ ok: true, version: "0.1.0" }));
  app.get("/api/meta", (c) => c.json({ ...svc.meta(), demos: svc.demoList() }));
  app.post("/api/session", async (c) => {
    const b: any = await body(c);
    if (b.demo) return startSession(c, svc.openDemo(String(b.demo)));
    const cur = sessionUser(c);
    if (cur && cur.kind === "user") return c.json({ user: publicUser(cur) });
    return startSession(c, svc.createWorkspace(typeof b.ref === "string" ? b.ref.slice(0, 40) : null));
  });
  app.get("/api/preview", (c) => c.json(svc.rolePreview(c.req.query("role") ?? "")));
  app.get("/api/share/:id", (c) => c.json(svc.viewShare(c.req.param("id"), sessionUser(c))));

  // ---------------------------------------------------------------- authenticated
  const api = new Hono<Env>();
  api.use("*", auth);
  api.get("/me", (c) => { const u = c.get("user"); const p = svc.store.getProfile(u.id); return c.json({ user: publicUser(u), plan: svc.store.getPlan(u.id), profileStatus: p?.status ?? "draft", capabilityCount: svc.store.capabilityCount(u.id) }); });
  api.post("/logout", (c) => { const t = getCookie(c, COOKIE); if (t) svc.store.deleteSession(t); deleteCookie(c, COOKIE, { path: "/" }); return c.json({ ok: true }); });

  api.get("/interview", (c) => c.json(svc.interview(c.get("user").id)));
  api.post("/interview/answer", async (c) => { const b: any = await body(c); return c.json(svc.answerInterview(c.get("user"), String(b.stepId), b.value, b.skip === true)); });
  api.post("/interview/finish", (c) => c.json({ profile: svc.finishInterview(c.get("user")) }));
  api.post("/interview/restart", (c) => { svc.restartInterview(c.get("user")); return c.json({ ok: true }); });

  api.get("/profile", (c) => { const p = svc.getProfile(c.get("user").id); return c.json({ profile: p, interviewMinutes: svc.interviewDuration(p) }); });
  api.patch("/profile", async (c) => c.json({ profile: svc.updateCore(c.get("user"), await body(c)) }));
  api.post("/profile/tasks", async (c) => c.json({ profile: svc.upsertTask(c.get("user"), null, await body(c)) }));
  api.patch("/profile/tasks/:id", async (c) => c.json({ profile: svc.upsertTask(c.get("user"), c.req.param("id"), await body(c)) }));
  api.delete("/profile/tasks/:id", (c) => c.json({ profile: svc.deleteTask(c.get("user"), c.req.param("id")) }));
  api.post("/profile/statements", async (c) => { const b: any = await body(c); return c.json({ profile: svc.addProfileStatement(c.get("user"), String(b.section), String(b.text ?? "")) }); });
  api.patch("/profile/statements/:id", async (c) => c.json({ profile: svc.updateStatement(c.get("user"), c.req.param("id"), await body(c)) }));
  api.delete("/profile/statements/:id", (c) => c.json({ profile: svc.deleteStatement(c.get("user"), c.req.param("id")) }));

  api.get("/opportunities", (c) => c.json({ opportunities: svc.opportunities(c.get("user")), modes: svc.generationModes() }));
  api.post("/opportunities/:id/generate", async (c) => { const b: any = await body(c); return c.json(await svc.generate(c.get("user"), c.req.param("id"), b.mode === "llm" ? "llm" : "template-demo")); });

  api.get("/capabilities", (c) => c.json({ capabilities: svc.listCapabilities(c.get("user").id) }));
  api.get("/capabilities/:id", (c) => c.json(svc.capabilityView(c.get("user").id, c.req.param("id"))));
  api.put("/capabilities/:id", async (c) => c.json(svc.editCapability(c.get("user"), c.req.param("id"), await body(c))));
  api.delete("/capabilities/:id", (c) => { svc.deleteCapability(c.get("user"), c.req.param("id")); return c.json({ ok: true }); });
  api.post("/capabilities/:id/activate", (c) => c.json(svc.activate(c.get("user"), c.req.param("id"))));
  api.post("/capabilities/:id/disable", (c) => c.json(svc.disable(c.get("user"), c.req.param("id"))));
  api.get("/capabilities/:id/versions", (c) => c.json({ versions: svc.versions(c.get("user").id, c.req.param("id")) }));
  api.post("/capabilities/:id/versions/:v/restore", (c) => c.json(svc.restoreVersion(c.get("user"), c.req.param("id"), Number(c.req.param("v")))));

  api.get("/export/formats", (c) => c.json({ adapters: svc.exportFormats() }));
  const download = (c: Context<Env>, capId: string | null, format: string) => {
    const a = svc.exportArtifact(c.get("user"), capId, format);
    return new Response(a.data as BodyInit, { headers: { "content-type": a.mime, "content-disposition": `attachment; filename="${a.filename}"`, "x-content-type-options": "nosniff" } });
  };
  api.get("/capabilities/:id/export/:format", (c) => download(c, c.req.param("id"), c.req.param("format")));
  api.get("/export/plugin-zip", (c) => download(c, null, "plugin-zip"));

  api.get("/connect", (c) => c.json(svc.connectInfo(c.get("user"))));
  api.post("/tokens", async (c) => { const b: any = await body(c); return c.json(svc.createToken(c.get("user"), String(b.name ?? ""), Array.isArray(b.scopes) ? b.scopes : ["read"])); });
  api.delete("/tokens/:id", (c) => { svc.revokeToken(c.get("user"), c.req.param("id")); return c.json({ ok: true }); });

  api.get("/capabilities/:id/report-card", (c) => c.json(svc.reportCard(c.get("user").id, c.req.param("id"))));
  api.get("/capabilities/:id/pack/:condition", (c) => c.json({ pack: svc.conditionPack(c.get("user").id, c.req.param("id"), Condition.parse(c.req.param("condition"))) }));
  api.post("/capabilities/:id/eval", async (c) => {
    const b: any = await body(c);
    const num = (x: unknown) => (x == null || x === "" ? null : z.number().min(0).max(100000).parse(Number(x)));
    const rating = b.humanRating == null || b.humanRating === "" ? null : z.number().int().min(1).max(5).parse(Number(b.humanRating));
    return c.json({ run: svc.scoreRun(c.get("user"), c.req.param("id"), String(b.scenarioId), Condition.parse(b.condition), String(b.output ?? ""), { humanRating: rating, editMinutes: num(b.editMinutes), configMinutes: num(b.configMinutes) }) });
  });
  api.post("/capabilities/:id/eval/simulated", (c) => c.json(svc.loadSimulated(c.get("user"), c.req.param("id"))));
  api.post("/capabilities/:id/eval/live", async (c) => { const b: any = await body(c); return c.json({ runs: await svc.liveEval(c.get("user"), c.req.param("id"), String(b.scenarioId), (b.conditions ?? ["A_plain", "B_native_strong", "C_aptly_package"]).map((x: string) => Condition.parse(x))) }); });

  api.get("/feedback", (c) => c.json({ feedback: svc.listFeedback(c.get("user").id, c.req.query("capabilityId")) }));
  api.post("/capabilities/:id/feedback", async (c) => { const b: any = await body(c); return c.json({ feedback: svc.submitFeedback(c.get("user"), c.req.param("id"), String(b.kind), b.payload ?? {}) }); });
  api.post("/feedback/:id/approve", (c) => c.json(svc.decideFeedback(c.get("user"), c.req.param("id"), true)));
  api.post("/feedback/:id/reject", (c) => c.json(svc.decideFeedback(c.get("user"), c.req.param("id"), false)));

  api.get("/plans", (c) => c.json(svc.plans(c.get("user"))));
  api.post("/billing/simulate-checkout", async (c) => { const b: any = await body(c); return c.json(svc.simulateCheckout(c.get("user"), String(b.plan))); });
  api.get("/sharing/preview", (c) => c.json(svc.sharePreview(c.get("user"))));
  api.post("/sharing", (c) => c.json(svc.createShare(c.get("user"))));
  api.get("/growth", (c) => c.json(svc.growth()));
  api.get("/audit", (c) => c.json({ audit: svc.auditLog(c.get("user").id) }));
  api.get("/workspace/export", (c) => { const d = svc.exportWorkspace(c.get("user")); return new Response(JSON.stringify(d, null, 2), { headers: { "content-type": "application/json", "content-disposition": 'attachment; filename="aptly-workspace-export.json"' } }); });
  api.post("/workspace/delete", async (c) => {
    const b: any = await body(c);
    const r = svc.deleteWorkspace(c.get("user"), String(b.confirm ?? ""));
    if (r) return startSession(c, r);
    deleteCookie(c, COOKIE, { path: "/" });
    return c.json({ deleted: true });
  });
  // (operator route is registered before the authenticated sub-app so the session middleware does not shadow it)
  // operator-only: marks a capability as expert-reviewed (disabled unless APTLY_OPERATOR_KEY is set)
  app.post("/api/operator/capabilities/:id/review", async (c) => {
    const key = svc.config.operatorKey;
    if (!key) return c.json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
    if (c.req.header("x-operator-key") !== key) return c.json({ error: { code: "FORBIDDEN", message: "Invalid operator key" } }, 403);
    const b: any = await body(c);
    return c.json({ capability: svc.operatorReview(c.req.param("id"), String(b.reviewer ?? "")) });
  });

  app.route("/api", api);

  // ---------------------------------------------------------------- MCP (Streamable HTTP, stateless, bearer token)
  const rate = new Map<string, { n: number; t: number }>();
  const baseHost = new URL(svc.config.baseUrl).host;
  app.all("/mcp", async (c) => {
    const origin = c.req.header("origin");
    if (origin) {
      let host = "";
      try { host = new URL(origin).host; } catch { /* invalid */ }
      if (!(host === baseHost || host === "claude.ai" || /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))) return c.json({ error: "Forbidden origin" }, 403);
    }
    const h = c.req.header("authorization") ?? "";
    const m = h.match(/^Bearer\s+(aptly_pat_[a-f0-9]{48})$/);
    const info = m ? svc.store.verifyToken(m[1]) : null;
    if (!info) return new Response(JSON.stringify({ error: "invalid_token" }), { status: 401, headers: { "content-type": "application/json", "www-authenticate": 'Bearer realm="aptly", error="invalid_token"' } });
    const now = Date.now(), r = rate.get(info.tokenId) ?? { n: 0, t: now };
    if (now - r.t > 60_000) { r.n = 0; r.t = now; }
    r.n++; rate.set(info.tokenId, r);
    if (r.n > 120) return new Response(JSON.stringify({ error: "rate_limited" }), { status: 429, headers: { "content-type": "application/json", "retry-after": "30" } });
    const handler = createMcpHandler(() => buildMcpServer(svc, info), { onerror: () => { /* reporting only; never log payloads */ } });
    return handler.fetch(c.req.raw);
  });

  return app;
}
