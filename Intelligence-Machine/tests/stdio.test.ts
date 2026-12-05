import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/app/config.js";
import { Service } from "../src/app/service.js";
import { Store } from "../src/db/store.js";

describe("MCP stdio transport (spawned as a real child process, official client)", () => {
  it("serves the same tools to a local client and refuses to start without a valid token", async () => {
    const db = join(mkdtempSync(join(tmpdir(), "aptly-stdio-")), "t.db");
    const config = loadConfig({ APTLY_DB_PATH: db } as any);
    const store = new Store(db);
    const svc = new Service(store, config);
    const { user } = svc.openDemo("agency");
    const caps = await svc.generate(user, svc.opportunities(user)[0].id);
    svc.activate(user, caps.capability.id);
    const tok = store.createToken(user.id, "stdio-test", ["read"]);
    store.db.close?.();

    const env = { ...process.env, APTLY_DB_PATH: db, APTLY_TOKEN: tok.token } as Record<string, string>;
    const client = new Client({ name: "stdio-test", version: "1" });
    await client.connect(new StdioClientTransport({ command: "npx", args: ["tsx", "src/mcp/stdio.ts"], env }));
    const tools = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(["check_output", "get_capability", "get_professional_profile", "list_capabilities", "submit_feedback"]);
    const list: any = await client.callTool({ name: "list_capabilities", arguments: {} });
    expect(list.structuredContent.capabilities).toHaveLength(1);
    await client.close();

    const bad = new Client({ name: "stdio-bad", version: "1" });
    await expect(bad.connect(new StdioClientTransport({ command: "npx", args: ["tsx", "src/mcp/stdio.ts"], env: { ...env, APTLY_TOKEN: "aptly_pat_" + "0".repeat(48) } }))).rejects.toBeTruthy();
  }, 60000);
});
