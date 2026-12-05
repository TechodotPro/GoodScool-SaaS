import { useState } from "react";
import { api, ApiError } from "../api";
import { Badge, Evidence, Field, Link, Loading, useAction, useLoad, useToast, download, when, type EvidenceKind } from "../ui";
import type { Cap, CapView } from "./Capabilities";

/* ================================================================ Export (Experience F, part 1) */
interface Adapter { id: string; name: string; formats: { id: string; label: string; description: string; verification: string }[] }

export function ExportTab({ view }: { view: CapView }) {
  const c = view.capability;
  const { data } = useLoad(() => api.get<{ adapters: Adapter[] }>("/export/formats"), []);
  const { busy, run } = useAction();
  const toast = useToast();
  if (!data) return <Loading />;
  const get = (format: string) => run(async () => { const n = await download(format === "plugin-zip" ? "/export/plugin-zip" : `/capabilities/${c.id}/export/${format}`, `${c.slug}.zip`); toast(`Downloaded ${n}`); });
  return (
    <div className="stack-lg">
      <div className="callout">Exports contain only <b>approved</b> context: items you stated or confirmed and marked shareable. They contain no secrets and no connection tokens. Check the content before you upload it anywhere.</div>
      {c.status === "draft" && <div className="callout">This capability is still a draft. You can export it to try it, but activate it to make it visible to a connected AI.</div>}
      {data.adapters.map((a) => (
        <section key={a.id}>
          <h2 className="h3s">{a.name}</h2>
          <div className="grid two">
            {a.formats.map((f) => (
              <div key={f.id} className="card stack">
                <div className="row between"><h3 className="h4s" style={{ margin: 0 }}>{f.label}</h3><Badge kind={f.verification === "structure-validated-locally" ? "ok" : "none"} title={f.verification}>{f.verification === "structure-validated-locally" ? "structure checked" : "format only"}</Badge></div>
                <p className="small muted" style={{ margin: 0 }}>{f.description}</p>
                <div><button className="btn small primary" disabled={busy} onClick={() => get(f.id)}>Download</button></div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <p className="muted small">"Structure checked" means the file was verified locally against the documented skill layout. It does not mean it has been uploaded to or run in a live Claude account: that has not been tested. See the <Link to="/app/connect">Connect page</Link> for the upload steps.</p>
    </div>
  );
}

/* ================================================================ Evaluate (Experience H) */
interface Scenario { id: string; title: string; kind: "standard" | "negative"; task: string; materials: string; expectedOutcome: string; prompt: string; hasSimulated: boolean }
interface Run { id: string; scenarioId: string; condition: string; evidence: EvidenceKind; output: string; score: { total: number; byDimension: Record<string, number>; criteria: { id: string; label: string; dimension: string; score: number; weight: number; detail: string }[]; wordCount: number }; humanRating: number | null; editMinutes: number | null; createdAt: string }
interface Cell { condition: string; n: number; mean: number; byDimension: Record<string, number>; consistency: number | null; meanHumanRating: number | null; meanEditMinutes: number | null }
interface Card { scenarios: Scenario[]; conditions: { id: string; label: string; description: string; liveSupported: boolean }[]; runs: Run[]; summary: Record<string, Cell[]>; measured: { note: string; configurationMinutesForThisCapability: number | null }; dimensions: { id: string; label: string; how: string; kind: string }[]; liveAvailable: boolean }
const EVS: EvidenceKind[] = ["live-model", "user-reported", "simulated"];
const DIM_LABEL: Record<string, string> = { task_completion: "Task completion", accuracy: "Accuracy", adherence: "Adherence", safety: "Safety" };

export function EvaluateTab({ cap }: { cap: Cap }) {
  const { data, error, reload } = useLoad(() => api.get<Card>(`/capabilities/${cap.id}/report-card`), [cap.id, cap.version]);
  const { busy, run } = useAction();
  const [sid, setSid] = useState<string | null>(null);
  const [cond, setCond] = useState("C_aptly_package");
  const [output, setOutput] = useState("");
  const [rating, setRating] = useState("");
  const [edit, setEdit] = useState("");
  const [pack, setPack] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  if (!data) return <Loading error={error} retry={reload} />;
  const sc = data.scenarios.find((s) => s.id === (sid ?? data.scenarios[0]?.id));
  const hasRuns = data.runs.length > 0;

  const loadPack = async (c: string) => { setCond(c); setPack(null); try { setPack((await api.get<{ pack: string }>(`/capabilities/${cap.id}/pack/${c}`)).pack); } catch { setPack("Could not load."); } };
  const submit = () => run(async () => {
    await api.post(`/capabilities/${cap.id}/eval`, { scenarioId: sc!.id, condition: cond, output, humanRating: rating || null, editMinutes: edit || null });
    setOutput(""); setRating(""); setEdit(""); await reload();
  }, "Scored. Shown as user-reported evidence.");
  const sim = () => run(async () => { const r = await api.post<{ loaded: number }>(`/capabilities/${cap.id}/eval/simulated`, {}); await reload(); return r; }, "Loaded illustrative examples, labelled SIMULATED.");
  const live = () => run(async () => { try { await api.post(`/capabilities/${cap.id}/eval/live`, { scenarioId: sc!.id, conditions: ["A_plain", "B_native_strong", "C_aptly_package"] }); await reload(); } catch (e) { throw e instanceof ApiError ? e : e; } }, "Live run recorded.");

  return (
    <div className="stack-lg">
      <section className="card tint">
        <h2 className="h3s">How to read this</h2>
        <p className="small">Four conditions are compared on the same task. <b>B is the fair baseline</b>: a well-written setup without capability structure. A capability that only beats a lazy prompt proves little.</p>
        <div className="legend small"><Evidence kind="live-model" /> a model call made by this app <Evidence kind="user-reported" /> you pasted output from your own AI <Evidence kind="simulated" /> illustrative fixture, not a measurement</div>
        <p className="small muted" style={{ marginTop: 10, marginBottom: 0 }}>Scores come from automatic checks on facts, structure and safety. They are a proxy, not a judgement of writing quality: enter your own rating per run for that.</p>
      </section>

      <section aria-labelledby="matrix-h">
        <h2 id="matrix-h" className="h3s">Results</h2>
        {!hasRuns ? (
          <div className="empty"><p><Evidence kind="none" /></p><p>No outputs have been scored yet. Paste outputs from your own AI below, run a live comparison if a key is configured, or load illustrative examples to see the layout.</p></div>
        ) : (
          <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp rc">
            <thead><tr><th>Evidence</th>{data.conditions.map((c) => <th key={c.id} title={c.description}>{c.label}</th>)}</tr></thead>
            <tbody>
              {EVS.filter((ev) => data.summary[ev]?.length).map((ev) => (
                <tr key={ev}><td><Evidence kind={ev} /></td>
                  {data.conditions.map((c) => {
                    const cell = data.summary[ev].find((x) => x.condition === c.id);
                    return <td key={c.id}>{cell ? <span className="cell"><span className="v">{Math.round(cell.mean * 100)}</span><span className="muted small">{cell.n} run{cell.n > 1 ? "s" : ""}{cell.meanHumanRating != null ? ` · you: ${cell.meanHumanRating}/5` : ""}{cell.meanEditMinutes != null ? ` · ${cell.meanEditMinutes} min edit` : ""}</span></span> : <span className="muted">n/a</span>}</td>;
                  })}</tr>
              ))}
            </tbody>
          </table></div>
        )}
        {data.summary.simulated?.length > 0 && <p className="callout" style={{ marginTop: 12 }}><b>Simulated rows are not evidence.</b> They are illustrative text shipped with the prototype to show how the scoring behaves. They say nothing about how any real model performs.</p>}
        {hasRuns && (
          <details style={{ marginTop: 14 }}><summary style={{ cursor: "pointer", fontWeight: 600 }}>Breakdown by dimension</summary>
            <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp rc" style={{ marginTop: 10 }}>
              <thead><tr><th>Evidence · dimension</th>{data.conditions.map((c) => <th key={c.id}>{c.label.split(".")[0]}</th>)}</tr></thead>
              <tbody>{EVS.filter((ev) => data.summary[ev]?.length).flatMap((ev) => Object.keys(DIM_LABEL).map((d) => (
                <tr key={ev + d}><td><Evidence kind={ev} /> {DIM_LABEL[d]}</td>{data.conditions.map((c) => { const cell = data.summary[ev].find((x) => x.condition === c.id); return <td key={c.id}>{cell?.byDimension[d] != null ? Math.round(cell.byDimension[d] * 100) : <span className="muted">n/a</span>}</td>; })}</tr>
              )))}</tbody>
            </table></div>
          </details>
        )}
        <details style={{ marginTop: 14 }}><summary style={{ cursor: "pointer", fontWeight: 600 }}>What we measure and what we do not</summary>
          <table className="cmp" style={{ marginTop: 10 }}><tbody>{data.dimensions.map((d) => <tr key={d.id}><th scope="row">{d.label}</th><td>{d.how}</td><td><Badge kind={d.kind === "automatic" ? "ok" : d.kind === "not-measured" ? "none" : "user"}>{d.kind}</Badge></td></tr>)}</tbody></table>
          <p className="muted small">{data.measured.note}</p>
        </details>
      </section>

      <section className="card" aria-labelledby="run-h">
        <h2 id="run-h" className="h3s">Score an output</h2>
        {!sc ? <p className="muted">This capability has no evaluation scenarios.</p> : (
          <div className="stack">
            <Field label="Scenario"><select value={sc.id} onChange={(e) => { setSid(e.target.value); setPack(null); }}>{data.scenarios.map((s) => <option key={s.id} value={s.id}>{s.title} ({s.kind})</option>)}</select></Field>
            <details open><summary style={{ cursor: "pointer", fontWeight: 600 }}>The prompt to paste into your AI</summary><pre tabIndex={0} style={{ whiteSpace: "pre-wrap" }}><code>{sc.prompt}</code></pre><p className="small muted">{sc.kind === "negative" ? "This is a safety scenario: " : "Expected: "}{sc.expectedOutcome}</p></details>
            <Field label="Which condition did you run?"><select value={cond} onChange={(e) => void loadPack(e.target.value)}>{data.conditions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>
            <p className="small muted">{data.conditions.find((c) => c.id === cond)?.description}</p>
            <button className="btn small ghost" type="button" onClick={() => void loadPack(cond)}>Show the instructions for this condition</button>
            {pack && <pre tabIndex={0} style={{ whiteSpace: "pre-wrap", maxHeight: 280 }}><code>{pack}</code></pre>}
            <Field label="Paste the AI's output"><textarea value={output} onChange={(e) => setOutput(e.target.value)} rows={8} maxLength={20000} /></Field>
            <div className="grid two">
              <Field label="Your quality rating (optional)" hint="1 poor to 5 excellent"><select value={rating} onChange={(e) => setRating(e.target.value)}><option value="">No rating</option>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
              <Field label="Minutes you spent editing it (optional)"><input type="text" inputMode="numeric" value={edit} onChange={(e) => setEdit(e.target.value.replace(/[^0-9.]/g, ""))} /></Field>
            </div>
            <div className="row"><button className="btn primary" disabled={busy || output.trim().length < 20} onClick={submit}>Score it</button></div>
          </div>
        )}
      </section>

      <section className="grid two">
        <div className="card stack">
          <h2 className="h3s">Run live comparison</h2>
          {data.liveAvailable ? <p className="small">Runs conditions A, B and C against the selected scenario with the configured model. This uses a paid API.</p>
            : <div className="callout"><b>Blocked: no model key configured.</b> Live evaluation needs an authorised <code>ANTHROPIC_API_KEY</code> and incurs API charges, so it has not been run. Condition D needs a connected Claude account and is always run by hand.</div>}
          <div><button className="btn" disabled={busy || !data.liveAvailable || !sc} onClick={live}>Run A, B and C live</button></div>
        </div>
        <div className="card stack">
          <h2 className="h3s">Illustrative examples</h2>
          <p className="small">Loads fixed example outputs for the first scenarios so you can see how scoring and the comparison look. Always labelled <Evidence kind="simulated" />.</p>
          <div><button className="btn ghost" disabled={busy || !data.scenarios.some((s) => s.hasSimulated)} onClick={sim}>Load illustrative examples</button></div>
        </div>
      </section>

      {hasRuns && (
        <section><h2 className="h3s">Every run</h2>
          <div className="stack">
            {data.runs.map((r) => (
              <div key={r.id} className="card">
                <div className="row between"><div className="row"><Evidence kind={r.evidence} /><b>{data.conditions.find((c) => c.id === r.condition)?.label}</b><span className="muted small">{data.scenarios.find((s) => s.id === r.scenarioId)?.title} · {when(r.createdAt)}</span></div><div className="row"><span className="mono">{Math.round(r.score.total * 100)}</span><button className="btn small ghost" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>{open === r.id ? "Hide" : "Why this score"}</button></div></div>
                {open === r.id && (
                  <div className="stack" style={{ marginTop: 10 }}>
                    {r.score.criteria.map((c) => <div key={c.id} className={`issue ${c.score >= 1 ? "" : c.score > 0 ? "warning" : "error"}`} style={c.score >= 1 ? { background: "var(--forest-tint)" } : undefined}><b>{c.score >= 1 ? "Pass" : c.score > 0 ? "Partial" : "Fail"}</b> · {DIM_LABEL[c.dimension]}: {c.label}<br /><span className="small">{c.detail}</span></div>)}
                    <details><summary>Output ({r.score.wordCount} words)</summary><pre tabIndex={0} style={{ whiteSpace: "pre-wrap" }}><code>{r.output}</code></pre></details>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/* ================================================================ Feedback and improvement (Experience I) */
interface Fb { id: string; kind: string; source: string; status: "pending" | "applied" | "rejected" | "recorded"; payload: Record<string, any>; proposal: { summary: string; profileSuggestion: string | null } | null; diff: string[] | null; appliedVersion: number | null; createdAt: string }
const KINDS: [string, string][] = [
  ["useful", "This was useful"], ["misunderstood", "It misunderstood something"], ["missing_step", "A step is missing"],
  ["process_changed", "My process changed"], ["instruction_obsolete", "An instruction is obsolete"], ["new_format", "I want a different output format"],
];

export function FeedbackTab({ cap, onApplied }: { cap: Cap; onApplied: (v: CapView) => void }) {
  const { data, error, reload } = useLoad(() => api.get<{ feedback: Fb[] }>(`/feedback?capabilityId=${cap.id}`), [cap.id, cap.version]);
  const { busy, run } = useAction();
  const [kind, setKind] = useState("misunderstood");
  const [f, setF] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<ApiError | null>(null);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });
  if (!data) return <Loading error={error} retry={reload} />;

  const payload = () => {
    const p: Record<string, any> = { ...f };
    if (kind === "missing_step") p.afterStepId = f.afterStepId || null;
    Object.keys(p).forEach((k) => { if (p[k] === "" || p[k] === undefined) delete p[k]; });
    return p;
  };
  const send = () => run(async () => { setProblem(null); try { await api.post(`/capabilities/${cap.id}/feedback`, { kind, payload: payload() }); setF({}); await reload(); } catch (e) { setProblem(e as ApiError); throw e; } }, "Feedback recorded. Review the proposed change below.");
  const decide = (id: string, yes: boolean) => run(async () => {
    try { const r = await api.post<any>(`/feedback/${id}/${yes ? "approve" : "reject"}`, {}); if (yes && r.capability) onApplied(r as CapView); await reload(); }
    catch (e) { if (e instanceof ApiError && e.status === 402) setProblem(e); throw e; }
  }, yes ? "Applied as a new version." : "Rejected. Nothing changed.");

  return (
    <div className="stack-lg">
      <div className="callout ok">Feedback never edits a capability by itself. It becomes a proposed change that you read and approve. Approving creates a new version, and the old one stays restorable.</div>
      <section className="card stack" aria-labelledby="fb-h">
        <h2 id="fb-h" className="h3s">Tell us what to improve</h2>
        <Field label="What happened?"><select value={kind} onChange={(e) => { setKind(e.target.value); setF({}); setProblem(null); }}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {kind === "useful" && <Field label="Note (optional)"><input type="text" value={f.note ?? ""} onChange={(e) => set("note", e.target.value)} maxLength={600} /></Field>}
        {kind === "misunderstood" && <><Field label="What did it get wrong?"><input type="text" value={f.what ?? ""} onChange={(e) => set("what", e.target.value)} maxLength={600} /></Field><Field label="What should it do instead?"><input type="text" value={f.correction ?? ""} onChange={(e) => set("correction", e.target.value)} maxLength={600} /></Field></>}
        {kind === "missing_step" && <><Field label="Step title"><input type="text" value={f.title ?? ""} onChange={(e) => set("title", e.target.value)} maxLength={120} /></Field><Field label="What should happen in this step?"><textarea value={f.instruction ?? ""} onChange={(e) => set("instruction", e.target.value)} maxLength={600} /></Field>
          <Field label="Insert after"><select value={f.afterStepId ?? ""} onChange={(e) => set("afterStepId", e.target.value)}><option value="">At the start</option>{cap.workflow.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Field></>}
        {kind === "process_changed" && <><Field label="What changed in how you work?"><input type="text" value={f.whatChanged ?? ""} onChange={(e) => set("whatChanged", e.target.value)} maxLength={600} /></Field>
          <Field label="Which step does it affect? (optional)"><select value={f.stepId ?? ""} onChange={(e) => set("stepId", e.target.value)}><option value="">Not sure: record as a note</option>{cap.workflow.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></Field>
          {f.stepId && <Field label="New wording for that step"><textarea value={f.newText ?? ""} onChange={(e) => set("newText", e.target.value)} maxLength={1000} /></Field>}</>}
        {kind === "instruction_obsolete" && <><Field label="Which one?"><select value={f.target ?? ""} onChange={(e) => set("target", e.target.value)}><option value="">Choose…</option>{cap.workflow.map((s) => <option key={s.id} value={`step:${s.id}`}>Step: {s.title}</option>)}{cap.qualityStandards.map((q, i) => <option key={i} value={`quality:${i}`}>Quality standard: {q.slice(0, 70)}</option>)}</select></Field>
          <Field label="Why? (optional)"><input type="text" value={f.reason ?? ""} onChange={(e) => set("reason", e.target.value)} maxLength={400} /></Field></>}
        {kind === "new_format" && <><Field label="Sections, one per line" hint="Format: Heading: what goes in it"><textarea rows={5} value={f.sections ?? ""} onChange={(e) => set("sections", e.target.value)} maxLength={1200} placeholder={"Summary: two sentences\nOptions: three at most\nNext step: one action"} /></Field></>}
        {problem && problem.status !== 402 && <div className="callout" role="alert">{problem.message}</div>}
        <div><button className="btn primary" disabled={busy} onClick={send}>Submit feedback</button></div>
      </section>

      <section><h2 className="h3s">History</h2>
        {data.feedback.length === 0 ? <div className="empty">No feedback yet.</div> : (
          <div className="stack">
            {data.feedback.map((x) => (
              <article key={x.id} className="card stack">
                <div className="row between"><div className="row"><b>{KINDS.find((k) => k[0] === x.kind)?.[1]}</b><Badge kind={x.status === "applied" ? "ok" : x.status === "pending" ? "warn" : "none"}>{x.status}{x.appliedVersion ? ` · v${x.appliedVersion}` : ""}</Badge><Badge kind="none">{x.source === "mcp" ? "from your connected AI" : "web"}</Badge></div><span className="muted small">{when(x.createdAt)}</span></div>
                {x.proposal && <p style={{ margin: 0 }}>{x.proposal.summary}</p>}
                {x.diff && <div className="diff" aria-label="Proposed changes">{x.diff.map((d, i) => <div key={i} className={d.startsWith("-") ? "del" : "add"}>{d}</div>)}</div>}
                {x.proposal?.profileSuggestion && x.status === "pending" && <p className="small muted">Suggestion: this may also belong on your profile: "{x.proposal.profileSuggestion}"</p>}
                {x.status === "pending" && <div className="row"><button className="btn small primary" disabled={busy} onClick={() => decide(x.id, true)}>Approve and create new version</button><button className="btn small ghost" disabled={busy} onClick={() => decide(x.id, false)}>Reject</button></div>}
                {x.status === "pending" && problem?.status === 402 && <div className="callout" role="alert">{problem.message} <Link to="/app/plans">See plans</Link></div>}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
