/** Local stdio transport for the same MCP server: APTLY_TOKEN=<token> npm run mcp:stdio (for desktop MCP clients that spawn local servers). */
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { loadConfig } from "../app/config.js";
import { Service } from "../app/service.js";
import { Store } from "../db/store.js";
import { buildMcpServer } from "./server.js";

const config = loadConfig();
const store = new Store(config.dbPath);
const token = process.env.APTLY_TOKEN ?? "";
const auth = token ? store.verifyToken(token) : null;
if (!auth) { console.error("APTLY_TOKEN is missing or invalid. Create a token in the app (Connect page)."); process.exit(1); }
const server = buildMcpServer(new Service(store, config), auth);
await server.connect(new StdioServerTransport());
console.error("aptly-intelligence MCP server running on stdio");
