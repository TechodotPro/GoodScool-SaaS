import { useState } from "react";
import { api } from "../api";
import { Badge, Loading, Modal, PageHead, useAction, useLoad, useSession } from "../ui";

interface Plan { id: string; name: string; price: string; cadence: string; hypothesis: boolean; summary: string; includes: string[]; limits: { capabilities: number } }
interface Data { current: string; plans: Plan[]; billing: { mode: string; note: string }; economics: { assumption: string; rows: { model: string; perCapabilityUsd: number; threeCapabilitiesUsd: number; tenXRetriesUsd: number }[]; note: string } }

export function PlansPage() {
  const { refresh } = useSession();
  const { data, error, reload, setData } = useLoad(() => api.get<Data>("/plans"), []);
  const { busy, run } = useAction();
  const [pick, setPick] = useState<Plan | null>(null);
  if (!data) return <Loading error={error} retry={reload} />;
  const buy = async (p: Plan) => { const r = await run(() => api.post<Data>("/billing/simulate-checkout", { plan: p.id }), `Plan set to ${p.name} (simulated)`); if (r) { setData(r); await refresh(); } setPick(null); };
  return (
    <div className="stack-lg">
      <PageHead eyebrow="Pricing and billing" title="Plans">
        <div className="callout"><b>Simulated billing.</b> {data.billing.note} Prices are hypotheses to test with real customers, not validated numbers.</div>
      </PageHead>
      <div className="grid three">
        {data.plans.map((p) => (
          <article key={p.id} className={`card stack${data.current === p.id ? " tint" : ""}`}>
            <div className="row between"><div className="eyebrow" style={{ margin: 0 }}>{p.name}</div>{p.hypothesis && <Badge kind="warn">hypothesis</Badge>}</div>
            <h2 style={{ margin: 0 }}>{p.price}<span className="muted small" style={{ fontFamily: "var(--sans)", fontWeight: 400 }}> {p.cadence === "monthly" ? "/ month" : p.cadence === "one-time" ? "one-time" : ""}</span></h2>
            <p className="muted small" style={{ margin: 0 }}>{p.summary}</p>
            <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>{p.includes.map((i) => <li key={i}>{i}</li>)}</ul>
            <div style={{ marginTop: "auto" }}>{data.current === p.id ? <Badge kind="ok">current plan</Badge> : <button className="btn" disabled={busy} onClick={() => setPick(p)}>{p.price === "$0" ? "Switch to this plan" : "Try simulated checkout"}</button>}</div>
          </article>
        ))}
      </div>
      <section className="card">
        <h3>What a capability costs us to generate</h3>
        <p className="small">{data.economics.assumption}</p>
        <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp"><thead><tr><th>Model</th><th>One capability</th><th>Three capabilities</th><th>Three at 10x retries</th></tr></thead>
          <tbody>{data.economics.rows.map((r) => <tr key={r.model}><td className="mono">{r.model}</td><td>${r.perCapabilityUsd}</td><td>${r.threeCapabilitiesUsd}</td><td>${r.tenXRetriesUsd}</td></tr>)}</tbody></table></div>
        <p className="small muted" style={{ marginBottom: 0 }}>{data.economics.note}</p>
      </section>
      {pick && (
        <Modal title={`Simulated checkout: ${pick.name}`} onClose={() => setPick(null)}>
          <div className="callout" style={{ marginBottom: 14 }}><b>Test mode.</b> No card details are requested and no money moves. This only changes your plan in this prototype.</div>
          <p>{pick.name}: <b>{pick.price}</b> {pick.cadence === "monthly" ? "per month" : pick.cadence === "one-time" ? "one-time" : ""}</p>
          <div className="row"><button className="btn primary" disabled={busy} onClick={() => buy(pick)}>Confirm (simulated)</button><button className="btn ghost" onClick={() => setPick(null)}>Cancel</button></div>
        </Modal>
      )}
    </div>
  );
}
