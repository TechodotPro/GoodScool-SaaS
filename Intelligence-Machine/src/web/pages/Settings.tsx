import { useState } from "react";
import { api } from "../api";
import { Badge, Field, Link, Loading, PageHead, download, go, useAction, useLoad, useSession, useToast, when } from "../ui";

interface Share { id: string; path: string; snapshot: { headline: string; opportunities: { title: string; effort: string; needsApproval: boolean }[]; note: string }; includes: string[]; excludes: string[]; note: string }
interface Preview { snapshot: Share["snapshot"]; includes: string[]; excludes: string[] }

export function SettingsPage() {
  const { me, refresh, setMe } = useSession();
  const { busy, run } = useAction();
  const toast = useToast();
  const ready = me?.profileStatus === "ready";
  const { data: audit } = useLoad(() => api.get<{ audit: { id: string; action: string; subject: string | null; meta: Record<string, unknown>; at: string }[] }>("/audit"), []);
  const [confirm, setConfirm] = useState("");
  const [shared, setShared] = useState<Share | null>(null);
  const [pv, setPv] = useState<Preview | null>(null);

  const exportData = () => run(async () => { const n = await download("/workspace/export", "aptly-workspace-export.json"); toast(`Downloaded ${n}`); });
  const wipe = () => run(async () => {
    const r = await api.post<{ deleted?: boolean }>("/workspace/delete", { confirm });
    setConfirm("");
    if (r.deleted) { setMe(null); toast("Workspace deleted"); go("/"); } else { await refresh(); toast("Demo workspace reset to its original state"); go("/app/capabilities"); }
  });
  const preview = () => run(async () => setPv(await api.get<Preview>("/sharing/preview")));
  const create = () => run(async () => setShared(await api.post<Share>("/sharing", {})), "Local share preview created");

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Privacy, sharing and data" title="Settings" />

      <section className="card stack" aria-labelledby="share-h">
        <h2 id="share-h" className="h3s">Share what you found</h2>
        <p className="small" style={{ margin: 0 }}>A share preview is a small, anonymous card: your role category and the names of your top opportunity types. You see exactly what is included before it exists. This prototype only creates a local link; nothing is published to the internet.</p>
        {!ready ? <p className="muted small">Finish your interview to create a share preview.</p> : (
          <>
            <div className="row"><button className="btn ghost" onClick={preview} disabled={busy}>Preview what would be shared</button>{pv && <button className="btn primary" onClick={create} disabled={busy}>Create local share link</button>}</div>
            {pv && (
              <div className="grid two">
                <div className="card tint"><h4>{pv.snapshot.headline}</h4><ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>{pv.snapshot.opportunities.map((o) => <li key={o.title}>{o.title} <span className="muted small">({o.effort} effort{o.needsApproval ? ", needs approval" : ""})</span></li>)}</ul></div>
                <div className="stack small"><div><b>Included:</b><ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>{pv.includes.map((x) => <li key={x}>{x}</li>)}</ul></div><div><b>Never included:</b><ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>{pv.excludes.map((x) => <li key={x}>{x}</li>)}</ul></div></div>
              </div>
            )}
            {shared && <div className="callout ok" role="status">Created: <Link to={`/share/${shared.id}`}>{location.origin}/#/share/{shared.id}</Link><br /><span className="small">{shared.note}</span></div>}
          </>
        )}
      </section>

      <section className="card stack" aria-labelledby="data-h">
        <h3 id="data-h">Your data</h3>
        <p className="small" style={{ margin: 0 }}>Export everything we hold about this workspace as JSON, or delete it. Deletion removes your profile, capabilities, versions, tokens, feedback, evaluation runs and audit log.</p>
        <div className="row"><button className="btn ghost" onClick={exportData} disabled={busy}>Export my data (JSON)</button></div>
        <div className="card bad stack">
          <h4>{me?.user.kind === "demo" ? "Reset this demo workspace" : "Delete this workspace"}</h4>
          <Field label='Type DELETE to confirm'><input type="text" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" /></Field>
          <div><button className="btn danger" disabled={busy || confirm !== "DELETE"} onClick={wipe}>{me?.user.kind === "demo" ? "Reset demo" : "Delete everything"}</button></div>
        </div>
      </section>

      <section className="card" aria-labelledby="audit-h">
        <h3 id="audit-h">Activity log</h3>
        <p className="muted small">What happened in your workspace. It records actions, never the content of your profile, capabilities or tokens.</p>
        {!audit ? <Loading /> : audit.audit.length === 0 ? <p className="muted">Nothing yet.</p> : (
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp"><thead><tr><th>When</th><th>Action</th><th>Detail</th></tr></thead>
            <tbody>{audit.audit.slice(0, 60).map((a) => <tr key={a.id}><td className="small">{when(a.at)}</td><td className="mono">{a.action}</td><td className="small muted">{Object.entries(a.meta ?? {}).map(([k, v]) => `${k}: ${v}`).join(", ")}</td></tr>)}</tbody></table></div>
        )}
      </section>
      <p className="muted small">Prototype notice: sessions are cookie-based and tied to this browser. There is no email login yet, so clearing your cookies loses access to a non-demo workspace. Export first. <Badge kind="warn">prototype-grade auth</Badge></p>
    </div>
  );
}
