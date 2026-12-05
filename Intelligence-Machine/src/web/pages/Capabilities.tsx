import { useState } from "react";
import { api, ApiError } from "../api";
import { Badge, ErrorList, Field, Link, Loading, Modal, PageHead, go, useAction, useLoad, useToast, when } from "../ui";
import { EvaluateTab, ExportTab, FeedbackTab } from "./CapTabs";

export interface Finding { code: string; level: "error" | "warning"; message: string; path?: string }
export interface Cap {
  id: string; name: string; slug: string; description: string; useCase: string; outputAudience: "internal" | "external"; version: number; status: "draft" | "active" | "disabled";
  invocation: { whenToUse: string[]; whenNotToUse: string[]; triggerPhrases: string[] };
  inputs: { name: string; description: string; required: boolean; example?: string }[];
  workflow: { id: string; title: string; instruction: string; checkpoint: boolean }[];
  decisionCriteria: { criterion: string; guidance: string }[];
  outputFormat: { description: string; sections: { heading: string; guidance: string }[] };
  qualityStandards: string[]; examples: { title: string; input: string; output: string }[]; edgeCases: { situation: string; handling: string }[];
  safetyBoundaries: string[]; humanApproval: { required: boolean; reason: string }; customNotes: string[];
  provenance: { generation: { mode: "template-demo" | "llm"; model: string | null; at: string }; review: { status: "machine-generated" | "user-edited" | "expert-reviewed"; reviewer: string | null; at: string | null }; sources: { ref: string }[] };
  updatedAt: string;
}
export interface CapView { capability: Cap; validation: { ok: boolean; errors: Finding[]; warnings: Finding[] }; staleness: { stale: boolean; changed: string[] }; context: string }

export const statusBadge = (s: Cap["status"]) => <Badge kind={s === "active" ? "ok" : s === "draft" ? "warn" : "none"}>{s}</Badge>;
export const genBadge = (c: Cap) => c.provenance.generation.mode === "llm" ? <Badge kind="real" title={`Written by ${c.provenance.generation.model}`}>live model</Badge> : <Badge kind="warn" title="Filled from a template with your facts. No AI model was called.">template demo</Badge>;
export const reviewBadge = (c: Cap) => <Badge kind={c.provenance.review.status === "expert-reviewed" ? "ok" : c.provenance.review.status === "user-edited" ? "user" : "none"} title={c.provenance.review.reviewer ? `Reviewer: ${c.provenance.review.reviewer}` : undefined}>{c.provenance.review.status.replace("-", " ")}</Badge>;

/* ---------------------------------------------------------------- list (Experience G) */
export function CapabilitiesPage() {
  const { data, error, reload } = useLoad(() => api.get<{ capabilities: (Cap & { validation: CapView["validation"]; staleness: CapView["staleness"] })[] }>("/capabilities"), []);
  if (!data) return <Loading error={error} retry={reload} />;
  const caps = data.capabilities;
  return (
    <div className="stack-lg">
      <PageHead eyebrow="Experience G" title="My AI capabilities">
        <p>Everything your AI has been taught about your work. Draft and disabled capabilities are never visible to a connected AI.</p>
      </PageHead>
      {caps.length === 0 ? (
        <div className="empty"><h2 className="h3s">No capabilities yet</h2><p>Pick an opportunity and generate your first capability.</p><Link to="/app/opportunities" className="btn primary">Open the opportunity map</Link></div>
      ) : (
        <div className="grid two">
          {caps.map((c) => (
            <article key={c.id} className="card stack">
              <div className="row between"><h2 className="h3s" style={{ margin: 0 }}><Link to={`/app/capabilities/${c.id}`}>{c.name}</Link></h2>{statusBadge(c.status)}</div>
              <p className="muted small" style={{ margin: 0 }}>{c.useCase}</p>
              <div className="row">{genBadge(c)}{reviewBadge(c)}<Badge kind="none">v{c.version}</Badge>
                {c.staleness.stale && <Badge kind="warn" title="Your profile changed since this was built">may be out of date</Badge>}
                {!c.validation.ok && <Badge kind="bad">{c.validation.errors.length} error{c.validation.errors.length > 1 ? "s" : ""}</Badge>}</div>
              <div className="row"><Link to={`/app/capabilities/${c.id}`} className="btn small">Open</Link><Link to={`/app/capabilities/${c.id}?tab=evaluate`} className="btn small ghost">Report card</Link></div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- detail */
const TABS: [string, string][] = [["overview", "Overview"], ["edit", "Edit workflow"], ["context", "Context"], ["export", "Export"], ["evaluate", "Report card"], ["feedback", "Improve"], ["versions", "Versions"]];

export function CapabilityPage({ id, tab }: { id: string; tab: string }) {
  const { data, error, reload, setData } = useLoad(() => api.get<CapView>(`/capabilities/${id}`), [id]);
  const { busy, run } = useAction();
  const toast = useToast();
  const [problem, setProblem] = useState<any>(null);
  if (!data) return <Loading error={error} retry={reload} />;
  const { capability: c, validation, staleness } = data;
  const set = (v: CapView) => setData(v);

  const act = async (path: string, ok: string) => {
    setProblem(null);
    try { set(await api.post<CapView>(path, {})); toast(ok); } catch (e) { const ae = e as ApiError; setProblem(ae); toast(ae.message, true); }
  };
  const del = async () => { if (!confirm(`Delete "${c.name}" and all its versions? This cannot be undone.`)) return; await run(async () => { await api.del(`/capabilities/${c.id}`); go("/app/capabilities"); }, "Deleted"); };

  return (
    <div className="stack-lg">
      <div>
        <Link to="/app/capabilities" className="small">&larr; All capabilities</Link>
        <h1 style={{ fontSize: "clamp(1.6rem, 4vw, 2.3rem)", marginTop: 8 }}>{c.name}</h1>
        <div className="row">{statusBadge(c.status)}{genBadge(c)}{reviewBadge(c)}<Badge kind="none">version {c.version}</Badge><span className="muted small">Updated {when(c.updatedAt)}</span></div>
      </div>

      {staleness.stale && <div className="callout" role="status"><b>Your profile has changed since this capability was built.</b> It may use outdated facts: {staleness.changed.join(", ")}. Review it, then use the Improve tab or edit the workflow.</div>}
      {c.provenance.generation.mode === "template-demo" && <div className="callout"><b>Demonstration mode.</b> This capability was assembled from a template with your facts. It was not written by an AI model. Treat it as a structured draft.</div>}

      <div className="row">
        {c.status !== "active" ? <button className="btn primary" disabled={busy || !validation.ok} onClick={() => act(`/capabilities/${c.id}/activate`, "Activated. Connected AIs can now see it.")}>Activate</button>
          : <button className="btn ghost" disabled={busy} onClick={() => act(`/capabilities/${c.id}/disable`, "Disabled")}>Disable</button>}
        <button className="btn danger" onClick={del} disabled={busy}>Delete</button>
        {!validation.ok && <span className="small" style={{ color: "var(--red)" }}>Fix {validation.errors.length} validation error{validation.errors.length > 1 ? "s" : ""} to activate.</span>}
      </div>
      {problem && <div className="card bad" role="alert"><p style={{ marginBottom: 4 }}>{problem.message}</p><ErrorList details={{ issues: problem.details?.errors ?? [] }} /></div>}

      <div className="tabs" role="tablist" aria-label="Capability sections">
        {TABS.map(([k, label]) => <button key={k} role="tab" aria-selected={tab === k} id={`tab-${k}`} aria-controls="tabpanel" onClick={() => go(`/app/capabilities/${c.id}?tab=${k}`)}>{label}</button>)}
      </div>
      <div role="tabpanel" id="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "overview" && <Overview view={data} />}
        {tab === "edit" && <EditTab view={data} onSaved={set} />}
        {tab === "context" && <ContextTab view={data} />}
        {tab === "export" && <ExportTab view={data} />}
        {tab === "evaluate" && <EvaluateTab cap={c} />}
        {tab === "feedback" && <FeedbackTab cap={c} onApplied={(v) => { set(v); }} />}
        {tab === "versions" && <VersionsTab view={data} onRestored={set} />}
      </div>
    </div>
  );
}

function List({ items }: { items: string[] }) { return items.length ? <ul style={{ margin: 0, paddingLeft: 20 }}>{items.map((i, k) => <li key={k}>{i}</li>)}</ul> : <span className="muted">None</span>; }

function Overview({ view }: { view: CapView }) {
  const { capability: c, validation } = view;
  return (
    <div className="stack-lg">
      <section className="card">
        <h2 className="h3s">What it does</h2>
        <p>{c.description}</p>
        <dl className="kv">
          <dt>Use case</dt><dd>{c.useCase}</dd>
          <dt>Output goes to</dt><dd>{c.outputAudience === "external" ? "Someone outside your business, so a human must review it first" : "You or your team"}</dd>
          <dt>Human approval</dt><dd>{c.humanApproval.required ? `Required. ${c.humanApproval.reason}` : "Not required"}</dd>
        </dl>
      </section>
      <div className="grid two">
        <section className="card"><h2 className="h3s">Use it when</h2><List items={c.invocation.whenToUse} /><h3 className="h4s" style={{ marginTop: 14 }}>Do not use it when</h3><List items={c.invocation.whenNotToUse} /></section>
        <section className="card"><h2 className="h3s">What you give it</h2>{c.inputs.map((i) => <p key={i.name} className="small" style={{ marginBottom: 6 }}><b>{i.name}</b>{i.required ? "" : " (optional)"}: {i.description}</p>)}</section>
      </div>
      <section className="card"><h2 className="h3s">Workflow</h2>
        <ol className="wf">{c.workflow.map((s) => <li key={s.id}><div><b>{s.title}</b>{s.checkpoint && <> <Badge kind="user">pauses for you</Badge></>}<div className="small" style={{ marginTop: 4, whiteSpace: "pre-wrap" }}>{s.instruction}</div></div></li>)}</ol>
      </section>
      <div className="grid two">
        <section className="card"><h2 className="h3s">Quality standards</h2><List items={c.qualityStandards} /></section>
        <section className="card"><h2 className="h3s">Safety boundaries</h2><List items={c.safetyBoundaries} /></section>
      </div>
      <section className="card"><h2 className="h3s">Edge cases</h2>{c.edgeCases.map((e, k) => <p key={k} className="small"><b>{e.situation}</b><br />{e.handling}</p>)}</section>
      {c.customNotes.length > 0 && <section className="card"><h2 className="h3s">Your corrections</h2><List items={c.customNotes} /></section>}
      <section className="card"><h2 className="h3s">Output format</h2><p className="small">{c.outputFormat.description}</p>{c.outputFormat.sections.map((s) => <p key={s.heading} className="small" style={{ marginBottom: 4 }}><b>{s.heading}</b>: {s.guidance}</p>)}</section>
      {c.examples.length > 0 && <section className="card"><h2 className="h3s">Worked example <Badge kind="none">synthetic</Badge></h2>{c.examples.map((e) => <div key={e.title}><h3 className="h4s">{e.title}</h3><p className="small"><b>Input:</b> {e.input}</p><pre tabIndex={0}><code>{e.output}</code></pre></div>)}</section>}
      <section className="card"><h2 className="h3s">Validation</h2>
        {validation.ok ? <p><Badge kind="ok">passed</Badge> No blocking issues.</p> : <p><Badge kind="bad">blocked</Badge> This cannot be activated or exported until the errors are fixed.</p>}
        {[...validation.errors, ...validation.warnings].map((f, k) => <div key={k} className={`issue ${f.level === "error" ? "error" : "warning"}`}><b>{f.level === "error" ? "Error" : "Warning"}</b> ({f.code}): {f.message}</div>)}
        <p className="muted small" style={{ marginTop: 10, marginBottom: 0 }}>This is a deterministic structural and safety check. It does not prove the capability produces good work. See the report card for evidence.</p>
      </section>
    </div>
  );
}

function ContextTab({ view }: { view: CapView }) {
  return (
    <div className="stack-lg">
      <div className="callout ok">These are the profile items this capability reads. They are rendered from your current profile each time you export, so editing your profile updates them. Unconfirmed assumptions and items you marked unshareable never appear here.</div>
      <pre tabIndex={0} style={{ whiteSpace: "pre-wrap" }}><code>{view.context}</code></pre>
      <p className="muted small">Built from {view.capability.provenance.sources.length} profile items: {view.capability.provenance.sources.map((s) => s.ref).join(", ")}.</p>
    </div>
  );
}

/* ---------------------------------------------------------------- editor */
function EditTab({ view, onSaved }: { view: CapView; onSaved: (v: CapView) => void }) {
  const c = view.capability;
  const [name, setName] = useState(c.name);
  const [description, setDescription] = useState(c.description);
  const [workflow, setWorkflow] = useState(c.workflow);
  const [quality, setQuality] = useState(c.qualityStandards);
  const [safety, setSafety] = useState(c.safetyBoundaries);
  const [err, setErr] = useState<ApiError | null>(null);
  const { busy, run } = useAction();
  const dirty = JSON.stringify([name, description, workflow, quality, safety]) !== JSON.stringify([c.name, c.description, c.workflow, c.qualityStandards, c.safetyBoundaries]);

  const save = async () => {
    setErr(null);
    try { const v = await api.put<CapView>(`/capabilities/${c.id}`, { name, description, workflow, qualityStandards: quality.filter((x) => x.trim()), safetyBoundaries: safety.filter((x) => x.trim()) }); onSaved(v); }
    catch (e) { setErr(e as ApiError); }
  };
  const move = (i: number, d: -1 | 1) => { const w = [...workflow]; const j = i + d; if (j < 0 || j >= w.length) return; [w[i], w[j]] = [w[j], w[i]]; setWorkflow(w); };
  const upd = (i: number, patch: Partial<Cap["workflow"][0]>) => setWorkflow(workflow.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  return (
    <div className="stack-lg">
      <p className="muted">Edits create a new version, change the review status to "user edited" and are checked by the same validator before saving. Your previous version stays in the Versions tab.</p>
      <Field label="Name"><input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></Field>
      <Field label="Description" hint="This is what the AI reads to decide when to use the skill. Keep it under 200 characters and say when it applies."><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={1024} /></Field>
      <div className="small muted" style={{ marginTop: -12 }}>{description.length} characters {description.length > 200 && <b style={{ color: "var(--amber-ink)" }}>(over 200: it will be shortened in the exported skill header)</b>}</div>
      <section>
        <h2 className="h3s">Workflow steps</h2>
        <ol className="wf">
          {workflow.map((s, i) => (
            <li key={s.id}><div className="stack">
              <input type="text" aria-label={`Step ${i + 1} title`} value={s.title} onChange={(e) => upd(i, { title: e.target.value })} maxLength={120} />
              <textarea aria-label={`Step ${i + 1} instruction`} value={s.instruction} onChange={(e) => upd(i, { instruction: e.target.value })} rows={4} maxLength={1500} />
              <div className="row">
                <label className="check small"><input type="checkbox" checked={s.checkpoint} onChange={(e) => upd(i, { checkpoint: e.target.checked })} /><span>Pause and ask me before continuing</span></label>
                <span className="spacer" />
                <button className="btn small ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move step ${i + 1} up`}>Up</button>
                <button className="btn small ghost" onClick={() => move(i, 1)} disabled={i === workflow.length - 1} aria-label={`Move step ${i + 1} down`}>Down</button>
                <button className="btn small danger" onClick={() => setWorkflow(workflow.filter((_, k) => k !== i))} aria-label={`Delete step ${i + 1}`}>Delete</button>
              </div>
            </div></li>
          ))}
        </ol>
        <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => { let n = workflow.length + 1; while (workflow.some((s) => s.id === `step-${n}`)) n++; setWorkflow([...workflow, { id: `step-${n}`, title: "New step", instruction: "Describe what the AI should do in this step.", checkpoint: false }]); }}>Add a step</button>
      </section>
      <StringList title="Quality standards" items={quality} onChange={setQuality} />
      <StringList title="Safety boundaries" items={safety} onChange={setSafety} note="Removing safety boundaries can make the capability fail validation. That is intentional." />
      {err && <div className="card bad" role="alert"><p style={{ marginBottom: 4 }}><b>{err.message}</b></p><ErrorList details={{ issues: [...(err.details?.errors ?? []), ...(Array.isArray(err.details) ? err.details : [])].map((f: any) => ({ message: f.message, path: f.path })) }} /></div>}
      <div className="row"><button className="btn primary" disabled={!dirty || busy} onClick={() => run(save)}>Save as version {c.version + 1}</button>{dirty && <span className="muted small">Unsaved changes</span>}</div>
    </div>
  );
}

function StringList({ title, items, onChange, note }: { title: string; items: string[]; onChange: (v: string[]) => void; note?: string }) {
  return (
    <section>
      <h2 className="h3s">{title}</h2>
      {note && <p className="muted small">{note}</p>}
      <div className="stack">
        {items.map((t, i) => (
          <div className="row" key={i} style={{ flexWrap: "nowrap" }}>
            <textarea rows={2} aria-label={`${title} ${i + 1}`} value={t} onChange={(e) => onChange(items.map((x, k) => (k === i ? e.target.value : x)))} maxLength={400} style={{ minHeight: 60 }} />
            <button className="btn small danger" onClick={() => onChange(items.filter((_, k) => k !== i))} aria-label={`Remove ${title} ${i + 1}`}>Remove</button>
          </div>
        ))}
      </div>
      <button className="btn ghost small" style={{ marginTop: 10 }} onClick={() => onChange([...items, ""])}>Add</button>
    </section>
  );
}

/* ---------------------------------------------------------------- versions */
interface Ver { version: number; note: string; source: string; createdAt: string; review: string; workflowSteps: number }
function VersionsTab({ view, onRestored }: { view: CapView; onRestored: (v: CapView) => void }) {
  const c = view.capability;
  const { data, error, reload } = useLoad(() => api.get<{ versions: Ver[] }>(`/capabilities/${c.id}/versions`), [c.id, c.version]);
  const { busy, run } = useAction();
  const [confirm, setConfirm] = useState<Ver | null>(null);
  if (!data) return <Loading error={error} retry={reload} />;
  return (
    <div className="stack">
      <p className="muted">Every change is kept. Restoring creates a new version, so history is never rewritten.</p>
      {data.versions.map((v) => (
        <div key={v.version} className="card row between">
          <div><b>Version {v.version}</b> {v.version === c.version && <Badge kind="ok">current</Badge>} <Badge kind="none">{v.source}</Badge><br /><span className="small">{v.note}</span><br /><span className="muted small">{when(v.createdAt)} · {v.workflowSteps} steps · {v.review.replace("-", " ")}</span></div>
          {v.version !== c.version && <button className="btn small ghost" disabled={busy} onClick={() => setConfirm(v)}>Restore</button>}
        </div>
      ))}
      {confirm && (
        <Modal title={`Restore version ${confirm.version}?`} onClose={() => setConfirm(null)}>
          <p>This creates version {c.version + 1} with the content of version {confirm.version}. The current version stays in history.</p>
          <div className="row"><button className="btn primary" onClick={() => run(async () => { const r = await api.post<CapView>(`/capabilities/${c.id}/versions/${confirm.version}/restore`, {}); onRestored(r); setConfirm(null); }, "Restored as a new version")}>Restore</button><button className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button></div>
        </Modal>
      )}
    </div>
  );
}
