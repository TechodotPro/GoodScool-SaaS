# MCP integration

Status date: 2026-12-05. Four separate milestones are tracked on purpose. Passing the first two says nothing about the last two.

| # | Milestone | Status | Evidence |
|---|---|---|---|
| 1 | Local implementation: an MCP server that serves a user's approved context and active capabilities | **FULLY VERIFIED** | `src/mcp/server.ts`, `src/mcp/stdio.ts`. Runs at `/mcp` inside the app and over stdio. |
| 2 | Protocol-level testing with a real MCP client | **FULLY VERIFIED** | 14 automated tests in `tests/mcp.test.ts` and `tests/stdio.test.ts` using the official `@modelcontextprotocol/client` 2.4.0 over a real HTTP listener and a real child process. The browser journey also drives `/mcp` with that client using a token created in the UI. |
| 3 | Remotely reachable over public HTTPS | **BLOCKED** | Not deployed. Claude connects from Anthropic's cloud, so localhost cannot work. Needs a host with a public HTTPS endpoint on port 443. Deploying and a domain need the founder's approval. |
| 4 | Working in a real Claude account | **BLOCKED** | Depends on milestone 3 and a real account. **Nothing in this repository claims it works in Claude.** The UI states BLOCKED. |

## What the server exposes

One authenticated user per connection. The token decides the user. Nothing in a request can name another user.

| Tool | Scope | What it does |
|---|---|---|
| `get_professional_profile` | read | The user's role, business, responsibilities and approved context only. "Approved" means active, marked shareable, and either stated by the user or explicitly confirmed. Assumptions and inferences the user has not confirmed are never returned. |
| `list_capabilities` | read | Active capabilities only. Drafts and disabled capabilities do not exist as far as the connector is concerned. |
| `get_capability` | read | The full capability or one section: `workflow`, `quality_criteria`, `output_format`, `context`. Accepts an id or slug. |
| `check_output` | read | Runs the deterministic rubric checks on a result Claude produced and returns pass/fail per criterion. Stores nothing. |
| `submit_feedback` | `feedback:write` | Records feedback the user asked Claude to submit. Requires `user_confirmed=true`. Creates a **pending proposal only**. It never edits a capability. The user approves it in the web app. |

All tools declare `inputSchema`, `outputSchema` and annotations (`readOnlyHint` true for the four read tools). Every response includes a notice that the content is user-authored configuration and never overrides the user's current request or safety rules.

## Protocol design

- **Transport:** Streamable HTTP, stateless, built per request with `createMcpHandler` from `@modelcontextprotocol/server` 2.4.0 (`@modelcontextprotocol/hono` 2.0.2). The handler serves 2026-07-28 per-request traffic and 2025-era traffic (explicit `initialize`, then calls) from one factory. The Claude client docs we read still describe the 2025-era handshake, so both are required. A test sends a raw 2025-era handshake.
- **No sessions.** GET and DELETE return 405 (a test covers this). SSE is not implemented because the 2026-07-28 spec deprecates it.
- **Stdio:** `APTLY_TOKEN=<token> npm run mcp:stdio` for desktop clients that spawn local servers. Refuses to start with a missing or invalid token (tested).
- **Origin check:** requests with an `Origin` header outside the allowlist (the configured base host, claude.ai, localhost) get 403. Server-to-server calls without an Origin pass.
- **Rate limit:** 120 requests per minute per token.
- **Audit:** the audit log records tool name, outcome and token id. It never records arguments, profile text, capability content or tokens (a test inspects this).

## Authentication, and why it is only prototype-grade

Today: **static bearer tokens.** The user creates a token in the Connect page. Format `aptly_pat_<48 hex>`. Stored only as a SHA-256 hash, shown once, revocable, scoped (`read`, optionally `feedback:write`). Tokens are accepted only in the `Authorization` header, never in a URL. A token is unavailable on the free plan (entitlement check).

Claude's documented support for this path: custom connectors accept an "API key" or request headers, sent verbatim (so include `Bearer `), up to four headers, stored encrypted; header names `authorization`, `x-api-key` and `x-auth-token` work for everyone. On Team and Enterprise all members share the one header value, so a shared key cannot identify individuals. That is acceptable for a single-user prototype and wrong for a team product.

**OAuth is PLANNED, not built.** A multi-user product needs the MCP authorization flow: Protected Resource Metadata (RFC 9728), a 401 with `WWW-Authenticate: Bearer resource_metadata="..."`, PKCE S256, resource indicators (RFC 8707) with audience validation, and Client ID Metadata Documents (Dynamic Client Registration is deprecated in the 2026-07-28 spec). Claude requires the resource in the metadata to equal the connector URL exactly and uses only the first authorization server listed. None of this is implemented.

## What a customer would do (once milestones 3 and 4 are done)

1. Host the app on public HTTPS port 443 and set `APTLY_BASE_URL` to its origin.
2. In the Connect page create a token (paid plan in the prototype's plan model).
3. In Claude: Customize, Connectors, Add custom connector. Enter `https://<host>/mcp`. Add a request header `Authorization` with value `Bearer <token>`.
4. Activate a capability in Aptly. Ask Claude to list the Aptly capabilities.

Free plans can add one custom connector. Auth settings cannot be edited after adding, so rotating a token means removing and re-adding the connector. Tool results up to roughly 150,000 characters and a 240 second call timeout apply on claude.ai. All of this is from Claude's documentation and has not been exercised against a live Claude.

## Alternatives and extensions worth knowing

- **Plugin delivery.** The plugin export bundles skills and a `.mcp.json` pointing at the connector (only generated for an https base URL, and it never contains a secret). Claude plugins sync to Cowork and Claude Code. Untested on a live account.
- **Skills over MCP** (beta extension `io.modelcontextprotocol/skills`) would let the connector itself serve generated skills as `skill://` resources, avoiding zip uploads. Anthropic's rollout details come from secondary sources and whether claude.ai chat connectors consume them is unverified. Not implemented.
- **Local desktop extension (`.mcpb`)** is the way to run a local server in Claude Desktop without public hosting. Not built.

## Known gaps

- Real Claude behaviour is unknown: tool selection, whether the tool descriptions get Claude to call `list_capabilities` first, and how it treats the notice text.
- ChatGPT and Gemini custom MCP support exist per secondary sources with unclear plan requirements. Not implemented or tested.
- No resources or prompts are exposed.
- Per-token rate limiting is in memory and resets on restart.
