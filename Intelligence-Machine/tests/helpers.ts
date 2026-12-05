import { loadConfig } from "../src/app/config.js";
import { Service } from "../src/app/service.js";
import { Store } from "../src/db/store.js";
import { DEMOS } from "../src/engine/demo.js";
import { createApp } from "../src/server/app.js";

export function makeEnv(over: Record<string, string | undefined> = {}, fetchImpl?: typeof fetch) {
  const config = { ...loadConfig({ APTLY_DB_PATH: ":memory:", APTLY_BASE_URL: "http://localhost:8787", ...over } as any) };
  const store = new Store(":memory:");
  const svc = new Service(store, config, fetchImpl);
  const app = createApp(svc);
  return { store, svc, app, config };
}

/** Minimal cookie-aware API client over Hono's in-process request(). */
export function apiClient(app: ReturnType<typeof createApp>) {
  let cookie = "";
  async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const res = await app.request(path, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body !== undefined ? JSON.stringify(body) : undefined });
    const sc = res.headers.get("set-cookie");
    if (sc) cookie = sc.split(";")[0];
    const ct = res.headers.get("content-type") ?? "";
    const data = ct.includes("json") ? await res.json() : new Uint8Array(await res.arrayBuffer());
    return { status: res.status, data: data as any, headers: res.headers };
  }
  return { call, get: (p: string) => call("GET", p), post: (p: string, b: unknown = {}) => call("POST", p, b), put: (p: string, b: unknown) => call("PUT", p, b), patch: (p: string, b: unknown) => call("PATCH", p, b), del: (p: string) => call("DELETE", p), clear: () => (cookie = "") };
}

/** Drive the real interview endpoints with a demo answer set. */
export async function completeInterview(c: ReturnType<typeof apiClient>, key: keyof typeof DEMOS = "agency") {
  const answers = DEMOS[key].answers;
  for (let i = 0; i < 40; i++) {
    const s = (await c.get("/api/interview")).data;
    if (!s.step) break;
    const has = s.step.id in answers;
    const r = await c.post("/api/interview/answer", { stepId: s.step.id, value: answers[s.step.id], skip: !has });
    if (r.status !== 200) throw new Error(`answer failed ${s.step.id}: ${JSON.stringify(r.data)}`);
  }
  return c.post("/api/interview/finish");
}
