import { useState } from "react";
import { api, ApiError } from "../api";
import { Badge, Link, Loading, PageHead, go, pct, useLoad, useToast } from "../ui";

interface Opp {
  id: string; title: string; source: "stated-task" | "suggested-from-role"; task: string; howAiHelps: string; inputsRequired: string[]; output: string; benefit: string;
  addressableHoursPerMonth: number | null; assumptions: string[]; effort: "low" | "medium" | "high"; effortNote: string; risks: string[];
  humanApproval: { required: boolean; reason: string }; measures: string[];
  score: { impact: number; frequency: number; feasibility: number; preference: number; total: number }; rationale: string[]; rank: number; capabilityId: string | null;
}
interface Modes { "template-demo": { available: boolean; label: string }; llm: { available: boolean; label: string } }

export function OpportunitiesPage() {
  const { data, error, reload } = useLoad(() => api.get<{ opportunities: Opp[]; modes: Modes }>("/opportunities"), []);
  const [mode, setMode] = useState<"template-demo" | "llm">("template-demo");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [problem, setProblem] = useState<{ id: string; message: string; upgrade?: boolean } | null>(null);
  const toast = useToast();
  if (!data) return <Loading error={error} retry={reload} />;
  const { opportunities, modes } = data;

  const generate = async (o: Opp) => {
    setBusyId(o.id); setProblem(null);
    try {
      const r = await api.post<{ capability: { id: string } }>(`/opportunities/${o.id}/generate`, { mode });
      toast("Capability created as a draft. Review it before activating.");
      go(`/app/capabilities/${r.capability.id}`);
    } catch (e) {
      const ae = e as ApiError;
      if (ae.code === "ALREADY_GENERATED" && ae.details?.capabilityId) { go(`/app/capabilities/${ae.details.capabilityId}`); return; }
      setProblem({ id: o.id, message: ae.message, upgrade: ae.status === 402 });
    } finally { setBusyId(null); }
  };

  const stated = opportunities.filter((o) => o.source === "stated-task");
  const suggested = opportunities.filter((o) => o.source !== "stated-task");

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Experience D" title="Your AI opportunity map">
        <p>Ranked from your own answers. The score shows which inputs drove each rank. Time figures are your numbers multiplied out, not predictions of savings.</p>
      </PageHead>

      <section className="card" aria-labelledby="mode-h">
        <h2 id="mode-h" className="h3s">How capabilities are generated</h2>
        <div className="stack">
          <label className="check"><input type="radio" name="mode" checked={mode === "template-demo"} onChange={() => setMode("template-demo")} /><span><b>Demonstration mode</b> <Badge kind="warn">template-based</Badge><br /><span className="muted small">{modes["template-demo"].label}. Fills a proven pattern with your facts. No AI model is called.</span></span></label>
          <label className="check"><input type="radio" name="mode" checked={mode === "llm"} disabled={!modes.llm.available} onChange={() => setMode("llm")} /><span><b>Live model</b> <Badge kind={modes.llm.available ? "real" : "none"}>{modes.llm.available ? "configured" : "not configured"}</Badge><br /><span className="muted small">{modes.llm.label}. Uses a paid API, so it only runs with a key you add.</span></span></label>
        </div>
      </section>

      <section aria-labelledby="stated-h">
        <h2 id="stated-h">From your responsibilities</h2>
        <div className="stack" style={{ marginTop: 12 }}>{stated.map((o) => <OppCard key={o.id} o={o} busy={busyId === o.id} onGenerate={() => generate(o)} problem={problem?.id === o.id ? problem : null} />)}</div>
        {!stated.length && <div className="empty">Add responsibilities on your profile to see opportunities.</div>}
      </section>

      {suggested.length > 0 && (
        <section aria-labelledby="sug-h">
          <h2 id="sug-h">Suggested from your role <Badge kind="none">lower confidence</Badge></h2>
          <p className="muted small">You did not tell us about these. They are typical for your kind of role, so no time figure is shown.</p>
          <div className="stack" style={{ marginTop: 12 }}>{suggested.map((o) => <OppCard key={o.id} o={o} busy={busyId === o.id} onGenerate={() => generate(o)} problem={problem?.id === o.id ? problem : null} />)}</div>
        </section>
      )}
    </div>
  );
}

function Bar({ label, v }: { label: string; v: number }) {
  return <div className="bar"><span>{label}</span><i><b style={{ width: pct(v) }} /></i><span className="mono">{Math.round(v * 100)}</span></div>;
}

function OppCard({ o, busy, onGenerate, problem }: { o: Opp; busy: boolean; onGenerate: () => void; problem: { message: string; upgrade?: boolean } | null }) {
  const [open, setOpen] = useState(o.rank <= 1);
  return (
    <article className="card opp" aria-labelledby={`o-${o.id}`}>
      <header>
        <div className="rank" aria-label={`Rank ${o.rank}`}>{o.rank}</div>
        <div style={{ flex: 1 }}>
          <h3 id={`o-${o.id}`} style={{ marginBottom: 4 }}>{o.title}</h3>
          <div className="row">
            <Badge kind={o.effort === "low" ? "ok" : o.effort === "medium" ? "warn" : "bad"}>{o.effort} effort</Badge>
            {o.humanApproval.required && <Badge kind="user" title={o.humanApproval.reason}>needs your approval</Badge>}
            {o.addressableHoursPerMonth != null ? <span className="small muted">Your numbers: about {o.addressableHoursPerMonth} h/month on this task</span> : <span className="small muted">No time figure</span>}
          </div>
        </div>
        <div style={{ textAlign: "right" }}><div className="eyebrow" style={{ marginBottom: 0 }}>Priority</div><div className="mono" style={{ fontSize: "1.2rem" }}>{Math.round(o.score.total * 100)}</div></div>
      </header>
      <p style={{ margin: 0 }}>{o.howAiHelps}</p>
      <div className="row">
        {o.capabilityId
          ? <Link to={`/app/capabilities/${o.capabilityId}`} className="btn primary">Open capability</Link>
          : <button className="btn primary" onClick={onGenerate} disabled={busy}>{busy ? "Generating…" : "Generate capability"}</button>}
        <button className="btn ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Hide detail" : "Show detail and reasoning"}</button>
      </div>
      {problem && (
        <div className={`callout`} role="alert">{problem.message}{problem.upgrade && <> <Link to="/app/plans">See plans (simulated checkout)</Link></>}</div>
      )}
      {open && (
        <div className="grid two" style={{ marginTop: 4 }}>
          <div className="stack">
            <dl className="kv">
              <dt>Task</dt><dd>{o.task}</dd>
              <dt>You provide</dt><dd>{o.inputsRequired.join(", ") || "Nothing specific"}</dd>
              <dt>AI produces</dt><dd>{o.output}</dd>
              <dt>Benefit</dt><dd>{o.benefit}</dd>
              <dt>Effort</dt><dd>{o.effortNote}</dd>
              <dt>Measure it by</dt><dd>{o.measures.join("; ")}</dd>
            </dl>
            {o.risks.length > 0 && <div><h4>Risks</h4><ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>{o.risks.map((r) => <li key={r}>{r}</li>)}</ul></div>}
          </div>
          <div className="stack">
            <div><h4>Why this rank</h4><div className="bars"><Bar label="Impact" v={o.score.impact} /><Bar label="Frequency" v={o.score.frequency} /><Bar label="Feasibility" v={o.score.feasibility} /><Bar label="Fit" v={o.score.preference} /></div>
              <p className="muted small" style={{ marginTop: 8 }}>Weights: impact 40%, feasibility 25%, frequency 20%, fit 15%.</p></div>
            <ul className="small" style={{ margin: 0, paddingLeft: 20 }}>{o.rationale.map((r) => <li key={r}>{r}</li>)}</ul>
            {o.assumptions.length > 0 && <div className="callout"><b>Assumptions we made:</b><ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>{o.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></div>}
          </div>
        </div>
      )}
    </article>
  );
}
