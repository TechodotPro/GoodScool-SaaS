import { api } from "../api";
import { Badge, Link, Loading, go, useAction, useLoad, useSession } from "../ui";
import { Logo } from "../components/Logo";

interface Snap { snapshot: { headline: string; opportunities: { title: string; effort: string; needsApproval: boolean }[]; generatedWith: string; note: string } }

export function SharePage({ id }: { id: string }) {
  const { data, error, reload } = useLoad(() => api.get<Snap>(`/share/${id}`), [id]);
  const { refresh } = useSession();
  const { busy, run } = useAction();
  const start = () => run(async () => { await api.post("/session", { ref: id }); await refresh(); go("/app/interview"); });
  return (
    <>
      <aside className="banner" aria-label="Prototype notice"><b>Prototype.</b> This is a local share preview.</aside>
      <header className="topbar"><div className="wrap inner"><Link to="/" className="brand"><Logo /> Aptly</Link></div></header>
      <main id="main" tabIndex={-1}>
        <div className="wrap narrow">
          {!data ? <Loading error={error} retry={reload} /> : (
            <div className="stack-lg">
              <div>
                <div className="eyebrow">Shared assessment</div>
                <h1>{data.snapshot.headline}</h1>
                <p className="muted">Someone used Aptly to find where AI could help with their work. Here are their top opportunity types. No personal or business details are included.</p>
              </div>
              <ol className="wf">{data.snapshot.opportunities.map((o) => <li key={o.title}><div><b>{o.title}</b><div className="row small" style={{ marginTop: 4 }}><Badge kind={o.effort === "low" ? "ok" : o.effort === "medium" ? "warn" : "bad"}>{o.effort} effort</Badge>{o.needsApproval && <Badge kind="user">needs human approval</Badge>}</div></div></li>)}</ol>
              <div className="card tint stack">
                <h3>See what AI could do for your job</h3>
                <p style={{ margin: 0 }}>A ten-minute interview, a ranked opportunity map and one capability, free.</p>
                <div><button className="btn primary" onClick={start} disabled={busy}>Start my free assessment</button></div>
              </div>
              <p className="muted small">{data.snapshot.note}</p>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
