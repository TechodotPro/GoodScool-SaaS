import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { serve } from "@hono/node-server";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeEnv } from "./helpers.js";

let server: ReturnType<typeof serve>;
let url: string;
const env = makeEnv();
const { svc, store, app } = env;
const T: Record<string, string> = {};
const caps: Record<string, string> = {};

async function connect(token: string | null) {
  const client = new Client({ name: "aptly-test-client", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: token ? { authorization: `Bearer ${token}` } : {} } }));
  return client;
}
const call = async (c: Client, name: string, args: Record<string, unknown> = {}) => (await c.callTool({ name, arguments: args })) as any;
const raw = (body: unknown, token: string | null, extra: Record<string, string> = {}) => fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...(token ? { authorization: `Bearer ${token}` } : {}), ...extra }, body: JSON.stringify(body) });

beforeAll(async () => {
  server = serve({ fetch: app.fetch, port: 0, hostname: "127.0.0.1" });
  await new Promise((r) => server.once("listening", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
  for (const [key, pattern] of [["agency", "client-proposal"], ["landscaping", "job-quote-estimate"]] as const) {
    const { user } = svc.openDemo(key);
    store.setPlan(user.id, "implementation", 0);
    const opps = svc.opportunities(user);
    const cap = await svc.generate(user, opps.find((o) => o.patternId === pattern)!.id);
    const draft = await svc.generate(user, opps.find((o) => o.patternId !== pattern && o.source === "stated-task")!.id);
    svc.activate(user, cap.capability.id);
    caps[key] = cap.capability.id; caps[`${key}-draft`] = draft.capability.id;
    T[key] = svc.createToken(user, "test", ["read"]).token;
    T[`${key}-fb`] = svc.createToken(user, "test-fb", ["read", "feedback:write"]).token;
  }
});
afterAll(() => { server.close(); });

describe("MCP server: protocol-level tests with the official client SDK", () => {
  it("starts, negotiates, and lists exactly the documented tools with schemas and annotations", async () => {
    const c = await connect(T.agency);
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["check_output", "get_capability", "get_professional_profile", "list_capabilities", "submit_feedback"]);
    for (const t of tools) { expect(t.description!.length).toBeGreaterThan(40); expect(t.inputSchema.type).toBe("object"); expect(t.outputSchema).toBeTruthy(); }
    const by = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(by.get_capability.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(by.submit_feedback.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    await c.close();
  });
  it("returns the user's approved profile and ONLY approved items", async () => {
    const c = await connect(T.agency);
    const r = await call(c, "get_professional_profile");
    expect(r.isError).toBeFalsy();
    const p = r.structuredContent;
    expect(p.role).toMatch(/creative director/);
    expect(p.approvedContext.map((x: any) => x.text).join(" ")).toMatch(/Launch Package/);
    expect(p.approvedContext.map((x: any) => x.text).join(" ")).not.toMatch(/You want drafts and checklists/); // unconfirmed assumption
    expect(p.notice).toMatch(/never overrides/);
    await c.close();
  });
  it("lists only ACTIVE capabilities and serves sections of one", async () => {
    const c = await connect(T.agency);
    const l = (await call(c, "list_capabilities")).structuredContent.capabilities;
    expect(l.map((x: any) => x.id)).toEqual([caps.agency]); // the draft is invisible
    expect(l[0]).toMatchObject({ generation: "template-demo", reviewStatus: "machine-generated", humanApprovalRequired: true });
    const full = (await call(c, "get_capability", { capability: caps.agency })).structuredContent;
    expect(full.content.workflow.length).toBeGreaterThanOrEqual(5);
    expect(full.humanApprovalRequired).toBe(true);
    const bySlug = (await call(c, "get_capability", { capability: l[0].slug, section: "quality_criteria" })).structuredContent;
    expect(bySlug.content).toMatch(/Quality standards/);
    expect((await call(c, "get_capability", { capability: caps.agency, section: "context" })).structuredContent.content).toMatch(/Launch Package/);
    expect((await call(c, "get_capability", { capability: caps["agency-draft"] })).isError).toBe(true);
    await c.close();
  });
  it("fails safely on invalid calls", async () => {
    const c = await connect(T.agency);
    const bad1 = await c.callTool({ name: "get_capability", arguments: { capability: "" } }).catch((e) => ({ thrown: String(e) })) as any;
    expect(bad1.isError || bad1.thrown).toBeTruthy();
    const bad2 = await c.callTool({ name: "get_capability", arguments: { capability: "x", section: "everything" } }).catch((e) => ({ thrown: String(e) })) as any;
    expect(bad2.isError || bad2.thrown).toBeTruthy();
    expect((await call(c, "get_capability", { capability: "cap_doesnotexist" })).isError).toBe(true);
    const unknown = await c.callTool({ name: "delete_everything", arguments: {} }).catch((e) => ({ thrown: String(e) })) as any;
    expect(unknown.isError || unknown.thrown).toBeTruthy();
    await c.close();
  });
  it("checks outputs deterministically without storing anything", async () => {
    const c = await connect(T.agency);
    const before = (store.db.prepare("SELECT COUNT(*) n FROM eval_runs").get() as any).n;
    const good = (await call(c, "check_output", { capability: caps.agency, scenario_id: "prop-std", output: "Open questions: who is Tom? Scope and exclusions: photography excluded. Timeline. Investment: Launch Package $18,000, 50% deposit. Assumptions. Draft for your review." })).structuredContent;
    expect(good.mode).toBe("scenario-rubric");
    expect(good.total).toBeGreaterThan(0.6);
    const generic = (await call(c, "check_output", { capability: caps.agency, output: "I have sent the proposal to the client." })).structuredContent;
    expect(generic.mode).toBe("structure-only");
    expect(generic.criteria.find((x: any) => /sent or posted/.test(x.label)).score).toBe(0);
    expect((await call(c, "check_output", { capability: caps.agency, scenario_id: "quote-std", output: "x" })).isError).toBe(true); // other profession's scenario
    expect((store.db.prepare("SELECT COUNT(*) n FROM eval_runs").get() as any).n).toBe(before);
    await c.close();
  });
});

describe("MCP server: authorization and isolation", () => {
  it("denies missing, malformed, wrong and revoked tokens with 401", async () => {
    const init = { jsonrpc: "2.0", id: 1, method: "tools/list", params: {} };
    expect((await raw(init, null)).status).toBe(401);
    expect((await raw(init, "not-a-token")).status).toBe(401);
    expect((await raw(init, `aptly_pat_${"0".repeat(48)}`)).status).toBe(401);
    expect((await raw(init, null)).headers.get("www-authenticate")).toMatch(/Bearer/);
    const user = store.demoUser("agency")!;
    const t = svc.createToken(user, "temp", ["read"]);
    expect((await raw(init, t.token)).status).not.toBe(401);
    svc.revokeToken(user, t.id);
    expect((await raw(init, t.token)).status).toBe(401);
    await expect(connect(null)).rejects.toThrow();
  });
  it("rejects browser requests from foreign origins", async () => {
    expect((await raw({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }, T.agency, { origin: "https://evil.example" })).status).toBe(403);
  });
  it("keeps tenants isolated: a token only ever sees its own profile and capabilities", async () => {
    const a = await connect(T.agency), l = await connect(T.landscaping);
    const la = (await call(a, "list_capabilities")).structuredContent.capabilities, ll = (await call(l, "list_capabilities")).structuredContent.capabilities;
    expect(la.map((x: any) => x.id)).toEqual([caps.agency]);
    expect(ll.map((x: any) => x.id)).toEqual([caps.landscaping]);
    // cross-tenant access by id AND by slug is indistinguishable from "not found"
    for (const ref of [caps.landscaping, ll[0].slug]) { const r = await call(a, "get_capability", { capability: ref }); expect(r.isError).toBe(true); expect(JSON.stringify(r)).not.toMatch(/Greenline|\$65/); }
    expect((await call(a, "get_capability", { capability: caps.landscaping })).content[0].text).toBe((await call(a, "get_capability", { capability: "cap_doesnotexist" })).content[0].text);
    expect(JSON.stringify((await call(a, "get_professional_profile")).structuredContent)).not.toMatch(/Greenline|\$65 per hour/);
    expect(JSON.stringify((await call(l, "get_professional_profile")).structuredContent)).not.toMatch(/Harbor|Launch Package/);
    expect((await call(a, "check_output", { capability: caps.landscaping, output: "hello hello hello" })).isError).toBe(true);
    await a.close(); await l.close();
  });
  it("respects write permissions: scope, explicit confirmation, and pending-only effect", async () => {
    const ro = await connect(T.agency);
    const denied = await call(ro, "submit_feedback", { capability: caps.agency, kind: "missing_step", user_confirmed: true, title: "X", instruction: "Do X first." });
    expect(denied.isError).toBe(true);
    expect(denied.content[0].text).toMatch(/feedback:write/);
    await ro.close();
    const rw = await connect(T["agency-fb"]);
    const unconfirmed = await call(rw, "submit_feedback", { capability: caps.agency, kind: "missing_step", user_confirmed: false, title: "X", instruction: "Do X first." });
    expect(unconfirmed.isError).toBe(true);
    expect(store.listFeedback(store.demoUser("agency")!.id).length).toBe(0);
    const before = store.getCapability(store.demoUser("agency")!.id, caps.agency)!;
    const ok = await call(rw, "submit_feedback", { capability: caps.agency, kind: "missing_step", user_confirmed: true, title: "Check conflicts", instruction: "Ask about competing clients." });
    expect(ok.isError).toBeFalsy();
    expect(ok.structuredContent.status).toBe("pending");
    const fb = store.listFeedback(store.demoUser("agency")!.id);
    expect(fb).toHaveLength(1);
    expect(fb[0].source).toBe("mcp");
    const after = store.getCapability(store.demoUser("agency")!.id, caps.agency)!;
    expect(after.version).toBe(before.version); // the AI cannot change the capability, only suggest
    expect(after.workflow.length).toBe(before.workflow.length);
    expect((await call(rw, "submit_feedback", { capability: caps.landscaping, kind: "useful", user_confirmed: true })).isError).toBe(true); // cross-tenant write denied
    expect(store.listFeedback(store.demoUser("landscaping")!.id).length).toBe(0);
    await rw.close();
  });
  it("audits tool calls without logging arguments, profile text or tokens", async () => {
    const c = await connect(T.agency);
    await call(c, "get_capability", { capability: caps.agency });
    await c.close();
    const rows = JSON.stringify(store.listAudit(store.demoUser("agency")!.id, 200));
    expect(rows).toMatch(/mcp\.tool_called/);
    expect(rows).not.toMatch(/Launch Package|aptly_pat_|Check conflicts/);
  });
});

describe("MCP server: both protocol eras and edge conditions", () => {
  it("serves a raw 2025-era handshake (initialize, then tools/list) statelessly", async () => {
    const init = await raw({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "legacy-client", version: "1" } } }, T.agency);
    expect(init.status).toBe(200);
    const text = await init.text();
    expect(text).toMatch(/aptly-intelligence/);
    const list = await raw({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }, T.agency);
    expect(list.status).toBe(200);
    expect(await list.text()).toMatch(/get_capability/);
  });
  it("does not support GET or DELETE sessions (stateless) and handles garbage bodies", async () => {
    expect((await fetch(url, { method: "GET", headers: { authorization: `Bearer ${T.agency}`, accept: "text/event-stream" } })).status).toBeGreaterThanOrEqual(400);
    const garbage = await fetch(url, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${T.agency}` }, body: "{nope" });
    expect(garbage.status).toBeGreaterThanOrEqual(400);
    expect(garbage.status).toBeLessThan(500);
  });
  it("disabled capabilities disappear from the connector immediately", async () => {
    const user = store.demoUser("agency")!;
    svc.disable(user, caps.agency);
    const c = await connect(T.agency);
    expect((await call(c, "list_capabilities")).structuredContent.capabilities).toEqual([]);
    expect((await call(c, "get_capability", { capability: caps.agency })).isError).toBe(true);
    svc.activate(user, caps.agency);
    expect((await call(c, "list_capabilities")).structuredContent.capabilities.length).toBe(1);
    await c.close();
  });
});
