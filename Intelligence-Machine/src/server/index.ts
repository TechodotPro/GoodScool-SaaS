import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { existsSync, readFileSync } from "node:fs";
import { loadConfig } from "../app/config.js";
import { Service } from "../app/service.js";
import { Store } from "../db/store.js";
import { createApp } from "./app.js";

try { process.loadEnvFile?.(".env"); } catch { /* optional */ }
const config = loadConfig();
const store = new Store(config.dbPath);
const svc = new Service(store, config);
const app = createApp(svc);

if (existsSync("dist/index.html")) {
  app.use("/assets/*", serveStatic({ root: "./dist" }));
  app.use("/favicon.svg", serveStatic({ root: "./dist" }));
  app.get("*", (c) => c.html(readFileSync("dist/index.html", "utf8")));
} else {
  app.get("/", (c) => c.text("API running. Start the web UI with `npm run dev`, or run `npm run build && npm start`."));
}
const host = process.env.HOST || "127.0.0.1";
serve({ fetch: app.fetch, port: config.port, hostname: host }, (i) => {
  console.log(`Aptly prototype listening on http://${host}:${i.port}  (MCP endpoint: /mcp)`);
  console.log(config.anthropicKey ? `Live model generation: ENABLED (${config.model}) - API charges apply` : "Live model generation: not configured (demonstration mode)");
});
