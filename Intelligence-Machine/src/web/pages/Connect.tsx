import { useState } from "react";
import { api, ApiError } from "../api";
import { Badge, Field, Link, Loading, PageHead, STATUS_BADGE, useAction, useLoad, useToast, when } from "../ui";

interface Info {
  mcpUrl: string; publicHttps: boolean; tokensAllowed: { allowed: boolean; reason?: string };
  shares: { activeCapabilities: number; approvedContextItems: number }; neverShared: string[];
  tokens: { id: string; name: string; scopes: string[]; createdAt: string; revokedAt: string | null; lastUsedAt: string | null }[];
  milestones: { id: string; label: string; status: string; note: string }[];
  steps: { title: string; detail: string }[]; skillSteps: { title: string; detail: string }[];
  compatibility: { platform: string; skills: string; connector: string; status: string }[];
}

export function ConnectPage() {
  const { data, error, reload } = useLoad(() => api.get<Info>("/connect"), []);
  const { busy, run } = useAction();
  const toast = useToast();
  const [name, setName] = useState("Claude");
  const [write, setWrite] = useState(false);
  const [fresh, setFresh] = useState<string | null>(null);
  const [problem, setProblem] = useState<ApiError | null>(null);
  if (!data) return <Loading error={error} retry={reload} />;

  const create = () => run(async () => {
    setProblem(null);
    try { const r = await api.post<{ id: string; token: string }>("/tokens", { name, scopes: write ? ["read", "feedback:write"] : ["read"] }); setFresh(r.token); await reload(); }
    catch (e) { setProblem(e as ApiError); throw e; }
  }, "Token created. Copy it now: it is shown once.");
  const copy = async (t: string) => { try { await navigator.clipboard.writeText(t); toast("Copied"); } catch { toast("Copy failed. Select the text and copy it manually.", true); } };

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Experience F" title="Connection centre">
        <p>Two ways to put a capability in front of your AI: upload it as a skill, or connect your live profile and capabilities through an MCP connector. We never ask for your AI password.</p>
      </PageHead>

      <section className="card" aria-labelledby="ms-h">
        <h2 id="ms-h" className="h3s">Connection status, stated plainly</h2>
        <div className="stack">
          {data.milestones.map((m) => (
            <div key={m.id} className="row" style={{ alignItems: "flex-start", flexWrap: "nowrap" }}>
              <div style={{ minWidth: 150 }}><Badge kind={STATUS_BADGE[m.status] ?? "none"}>{m.status}</Badge></div>
              <div><b>{m.label}</b><br /><span className="small muted">{m.note}</span></div>
            </div>
          ))}
        </div>
        <p className="muted small" style={{ marginTop: 12, marginBottom: 0 }}>We will not say "connected to Claude" until the last row says FULLY VERIFIED.</p>
      </section>

      <div className="grid two">
        <section className="card" aria-labelledby="sh-h">
          <h3 id="sh-h">What a connected AI can see</h3>
          <p>{data.shares.activeCapabilities} active capabilit{data.shares.activeCapabilities === 1 ? "y" : "ies"} and {data.shares.approvedContextItems} approved context items.</p>
          <h4>Never shared</h4>
          <ul style={{ margin: "4px 0 0", paddingLeft: 20 }} className="small">{data.neverShared.map((x) => <li key={x}>{x}</li>)}</ul>
        </section>
        <section className="card stack" aria-labelledby="url-h">
          <h3 id="url-h">Connector endpoint</h3>
          <div className="row"><code style={{ wordBreak: "break-all" }}>{data.mcpUrl}</code><button className="btn small ghost" onClick={() => copy(data.mcpUrl)}>Copy</button></div>
          {!data.publicHttps && <div className="callout"><b>This is a local address.</b> Claude connects from Anthropic's cloud, so it cannot reach localhost. The server needs to be hosted on public HTTPS first. That has not been done and needs your approval.</div>}
          <p className="small muted" style={{ margin: 0 }}>Tools: get_professional_profile, list_capabilities, get_capability, check_output, submit_feedback (creates a proposal only, never edits).</p>
        </section>
      </div>

      <section className="card stack" aria-labelledby="tok-h">
        <h3 id="tok-h">Connection tokens</h3>
        {!data.tokensAllowed.allowed ? (
          <div className="callout">{data.tokensAllowed.reason} <Link to="/app/plans">See plans (simulated checkout)</Link></div>
        ) : (
          <>
            <div className="grid two">
              <Field label="Token name" hint="So you can recognise it later"><input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} /></Field>
              <div style={{ alignSelf: "end" }}><label className="check"><input type="checkbox" checked={write} onChange={(e) => setWrite(e.target.checked)} /><span>Allow it to submit feedback proposals<br /><span className="muted small">Read-only by default. Proposals still need your approval.</span></span></label></div>
            </div>
            <div><button className="btn primary" onClick={create} disabled={busy || !name.trim()}>Create token</button></div>
            {problem && <div className="callout" role="alert">{problem.message}</div>}
            {fresh && (
              <div className="card warn" role="status"><p style={{ marginBottom: 6 }}><b>Copy this token now.</b> It is stored only as a hash, so we cannot show it again.</p>
                <div className="row"><code style={{ wordBreak: "break-all" }}>{fresh}</code><button className="btn small" onClick={() => copy(fresh)}>Copy</button><button className="btn small ghost" onClick={() => setFresh(null)}>I have saved it</button></div></div>
            )}
          </>
        )}
        {data.tokens.length > 0 && (
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp"><thead><tr><th>Name</th><th>Scopes</th><th>Created</th><th>Last used</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{data.tokens.map((t) => (
              <tr key={t.id}><td>{t.name}</td><td>{t.scopes.join(", ")}</td><td>{when(t.createdAt)}</td><td>{t.lastUsedAt ? when(t.lastUsedAt) : "never"}</td>
                <td>{t.revokedAt ? <Badge kind="none">revoked</Badge> : <button className="btn small danger" disabled={busy} onClick={() => run(async () => { await api.del(`/tokens/${t.id}`); await reload(); }, "Revoked")}>Revoke</button>}</td></tr>
            ))}</tbody></table></div>
        )}
      </section>

      <div className="grid two">
        <section className="card"><h3>Option 1: upload as a skill</h3><ol style={{ paddingLeft: 20, margin: 0 }} className="stack">{data.skillSteps.map((s) => <li key={s.title}><b>{s.title}</b><br /><span className="small muted">{s.detail}</span></li>)}</ol><p style={{ marginTop: 14, marginBottom: 0 }}><Link to="/app/capabilities">Open a capability to download its skill</Link></p></section>
        <section className="card"><h3>Option 2: live connector</h3><ol style={{ paddingLeft: 20, margin: 0 }} className="stack">{data.steps.map((s) => <li key={s.title}><b>{s.title}</b><br /><span className="small muted">{s.detail}</span></li>)}</ol></section>
      </div>

      <section aria-labelledby="comp-h">
        <h3 id="comp-h">Platform compatibility</h3>
        <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp"><thead><tr><th>Platform</th><th>Skills</th><th>Connector</th><th>Status</th></tr></thead>
          <tbody>{data.compatibility.map((c) => <tr key={c.platform}><th scope="row">{c.platform}</th><td>{c.skills}</td><td>{c.connector}</td><td>{c.status}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}
