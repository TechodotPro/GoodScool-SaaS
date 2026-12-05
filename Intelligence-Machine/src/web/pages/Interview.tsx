import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import { Chips, Field, Loading, go, useAction, useLoad, useSession } from "../ui";

interface FollowUp { key: string; question: string; options: string[]; multi?: boolean; showIfPain?: string[] }
interface Step {
  id: string; kind: "text" | "tasks" | "taskDetail" | "multi" | "style" | "consent"; prompt: string; why: string; optional: boolean; sensitive?: boolean;
  placeholder?: string; suggestions?: string[]; options?: string[]; allowCustom?: boolean; index: number; total: number;
  catalog?: { id: string; title: string; blurb: string }[];
  task?: { key: string; title: string; pains: string[]; followUps: FollowUp[] };
  consent?: { collected: string[]; purposes: string[] };
}
interface State { status: "draft" | "ready"; step: Step | null; answered: number; insight: { titles: string[]; message: string } | null }
interface Meta { frequencies: { value: string; label: string }[]; hours: { value: string; label: string }[]; tones: string[]; formats: string[]; lengths: string[] }

export function InterviewPage() {
  const { me, refresh } = useSession();
  const { busy, run } = useAction();
  const { data: meta } = useLoad(() => api.get<Meta>("/meta"), []);
  const { data: st, reload, setData } = useLoad(() => api.get<State>("/interview"), []);
  const head = useRef<HTMLHeadingElement>(null);

  useEffect(() => { head.current?.focus(); }, [st?.step?.id]);

  // When every step is answered, build the profile.
  useEffect(() => {
    if (st && !st.step && st.status === "draft") {
      void run(async () => { await api.post("/interview/finish"); await refresh(); go("/app/opportunities"); }, "Profile created. Here are your opportunities.");
    }
  }, [st, run, refresh]);

  if (!st || !meta) return <Loading />;
  if (st.status === "ready") {
    return (
      <div className="card stack" style={{ maxWidth: 640 }}>
        <h1 style={{ fontSize: "clamp(1.5rem, 3vw, 2.15rem)" }}>Your interview is complete</h1>
        <p className="muted">You can edit everything on your profile. Starting over replaces your profile and deletes any capabilities built on it.</p>
        <div className="row">
          <button className="btn primary" onClick={() => go("/app/profile")}>Open my profile</button>
          <button className="btn danger" disabled={busy || me?.user.kind === "demo"} onClick={() => { if (confirm("Start the interview over? This replaces your profile.")) void run(async () => { await api.post("/interview/restart"); await refresh(); await reload(); }); }}>Start over</button>
        </div>
        {me?.user.kind === "demo" && <p className="muted small">Demo workspaces cannot be restarted. Open a blank workspace from the menu to try the interview.</p>}
      </div>
    );
  }
  const step = st.step;
  if (!step) return <Loading />;

  const submit = async (value: unknown, skip = false) => {
    const r = await run(() => api.post<State>("/interview/answer", { stepId: step.id, value, skip }));
    if (r) setData(r);
  };
  const pctDone = Math.round((step.index / step.total) * 100);

  return (
    <div style={{ maxWidth: 760, margin: "0 auto" }} className="stack-lg">
      <div>
        <div className="row between small muted"><span>Question {step.index + 1} of about {step.total}</span><span>About 10 minutes in total. Most questions are optional.</span></div>
        <div className="progress" role="progressbar" aria-valuenow={pctDone} aria-valuemin={0} aria-valuemax={100} aria-label="Interview progress"><i style={{ width: `${pctDone}%` }} /></div>
      </div>
      <section className="card raised qcard" aria-labelledby="q-title">
        <h1 id="q-title" ref={head} tabIndex={-1} style={{ outline: "none", fontSize: "clamp(1.5rem, 3vw, 2.15rem)" }}>{step.prompt}</h1>
        <p className="why"><b>Why we ask:</b> {step.why}{step.sensitive ? " This one can be sensitive. Share only what you are comfortable with." : ""}</p>
        <StepForm key={step.id} step={step} meta={meta} busy={busy} onSubmit={submit} />
      </section>
      {st.insight && <div className="insight" role="status">{st.insight.message} <span className="muted">{st.insight.titles.join(" · ")}</span></div>}
    </div>
  );
}

function Actions({ step, busy, canSubmit, onSkip, label = "Continue" }: { step: Step; busy: boolean; canSubmit: boolean; onSkip: () => void; label?: string }) {
  return (
    <div className="row" style={{ marginTop: 22 }}>
      <button className="btn primary" type="submit" disabled={busy || !canSubmit}>{label}</button>
      {step.optional && <button className="btn ghost" type="button" onClick={onSkip} disabled={busy}>Skip this question</button>}
    </div>
  );
}

function StepForm({ step, meta, busy, onSubmit }: { step: Step; meta: Meta; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  switch (step.kind) {
    case "text": return <TextStep step={step} busy={busy} onSubmit={onSubmit} />;
    case "tasks": return <TasksStep step={step} busy={busy} onSubmit={onSubmit} />;
    case "taskDetail": return <TaskDetailStep step={step} meta={meta} busy={busy} onSubmit={onSubmit} />;
    case "multi": return <MultiStep step={step} busy={busy} onSubmit={onSubmit} />;
    case "style": return <StyleStep step={step} meta={meta} busy={busy} onSubmit={onSubmit} />;
    case "consent": return <ConsentStep step={step} busy={busy} onSubmit={onSubmit} />;
  }
}

function TextStep({ step, busy, onSubmit }: { step: Step; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  const [v, setV] = useState("");
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(v.trim()); }}>
      <Field label="Your answer"><textarea value={v} onChange={(e) => setV(e.target.value)} placeholder={step.placeholder} rows={3} maxLength={step.id === "role" ? 160 : 800} autoFocus={false} /></Field>
      {step.suggestions && <div style={{ marginTop: 12 }}><div className="small muted" style={{ marginBottom: 6 }}>Or pick one to start from:</div><div className="chips">{step.suggestions.map((s) => <button type="button" key={s} className="chip" onClick={() => setV(s)}>{s}</button>)}</div></div>}
      <Actions step={step} busy={busy} canSubmit={step.optional || v.trim().length > 1} onSkip={() => onSubmit("", true)} />
    </form>
  );
}

function TasksStep({ step, busy, onSubmit }: { step: Step; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const total = sel.length + (custom.trim() ? 1 : 0);
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit({ selected: sel, custom: custom.trim() ? [custom.trim()] : [] }); }}>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="sr-only">Responsibilities</legend>
        <div className="taskpick">
          {(step.catalog ?? []).map((t) => {
            const on = sel.includes(t.id);
            return (
              <label key={t.id} className={`pick${on ? " on" : ""}`}>
                <input type="checkbox" checked={on} onChange={() => setSel(on ? sel.filter((x) => x !== t.id) : [...sel, t.id])} />
                <span><b>{t.title}</b><br /><span className="muted small">{t.blurb}</span></span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div style={{ marginTop: 16 }}><Field label="Something else that takes your time" hint="Optional. Describe it in your own words."><input type="text" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={160} placeholder="e.g. Preparing monthly board packs" /></Field></div>
      <p className="muted small" style={{ marginTop: 10 }}>{total} selected. We go deep on up to four, so pick what matters most.{total > 4 ? " Only the first four will be explored in detail." : ""}</p>
      <Actions step={step} busy={busy} canSubmit={total > 0} onSkip={() => {}} />
    </form>
  );
}

function TaskDetailStep({ step, meta, busy, onSubmit }: { step: Step; meta: Meta; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  const t = step.task!;
  const [frequency, setFrequency] = useState("weekly");
  const [hours, setHours] = useState<string>("1-2");
  const [pain, setPain] = useState(3);
  const [painPoints, setPainPoints] = useState<string[]>([]);
  const [details, setDetails] = useState<Record<string, string[]>>({});
  const [inputs, setInputs] = useState("");
  const [deliverable, setDeliverable] = useState("");
  const follow = t.followUps.filter((f) => !f.showIfPain || f.showIfPain.some((p) => painPoints.includes(p)));
  return (
    <form className="stack-lg" onSubmit={(e) => {
      e.preventDefault();
      const d: Record<string, string> = {};
      for (const f of follow) if (details[f.key]?.length) d[f.key] = details[f.key].join(", ");
      onSubmit({ frequency, hours, pain, painPoints, details: d, inputs, deliverable });
    }}>
      <div className="grid two">
        <Field label="How often?"><select value={frequency} onChange={(e) => setFrequency(e.target.value)}>{meta.frequencies.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}</select></Field>
        <Field label="Time each time you do it"><select value={hours} onChange={(e) => setHours(e.target.value)}>{meta.hours.map((h) => <option key={h.value} value={h.value}>{h.label}</option>)}</select></Field>
      </div>
      <div>
        <div className="lbl" style={{ fontWeight: 600, fontSize: "0.92rem", marginBottom: 6 }} id="pain-l">How much do you struggle with it? (1 easy, 5 painful)</div>
        <div className="scale" role="group" aria-labelledby="pain-l">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} aria-pressed={pain === n} onClick={() => setPain(n)} aria-label={`${n} of 5`}>{n}</button>)}</div>
      </div>
      <div><div className="lbl" style={{ fontWeight: 600, fontSize: "0.92rem", marginBottom: 6 }}>What makes it hard?</div><Chips options={t.pains} value={painPoints} onChange={setPainPoints} max={6} /></div>
      {follow.map((f) => (
        <div key={f.key}><div className="lbl" style={{ fontWeight: 600, fontSize: "0.92rem", marginBottom: 6 }}>{f.question}</div>
          <Chips options={f.options} multi={!!f.multi} value={details[f.key] ?? []} onChange={(v) => setDetails({ ...details, [f.key]: v })} /></div>
      ))}
      <Field label="What do you usually start from?" hint="Optional. Briefs, emails, spreadsheets, call notes…"><input type="text" value={inputs} onChange={(e) => setInputs(e.target.value)} maxLength={600} /></Field>
      <Field label="What does a good result look like?" hint="Optional."><input type="text" value={deliverable} onChange={(e) => setDeliverable(e.target.value)} maxLength={600} /></Field>
      <Actions step={step} busy={busy} canSubmit onSkip={() => {}} />
    </form>
  );
}

function MultiStep({ step, busy, onSubmit }: { step: Step; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [custom, setCustom] = useState("");
  const out = [...sel, ...(custom.trim() ? [custom.trim()] : [])];
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(step.id === "ai" ? { platforms: out } : out); }}>
      <Chips options={step.options ?? []} value={sel} onChange={setSel} />
      {step.allowCustom && <div style={{ marginTop: 14 }}><Field label="Add your own"><input type="text" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={200} /></Field></div>}
      <Actions step={step} busy={busy} canSubmit={out.length > 0 || step.optional} label={out.length ? "Continue" : "Continue with none"} onSkip={() => onSubmit(null, true)} />
    </form>
  );
}

function StyleStep({ step, meta, busy, onSubmit }: { step: Step; meta: Meta; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  const [tone, setTone] = useState(meta.tones[0]);
  const [format, setFormat] = useState(meta.formats[0]);
  const [length, setLength] = useState(meta.lengths[1]);
  const Row = ({ label, opts, v, set }: { label: string; opts: string[]; v: string; set: (s: string) => void }) => (
    <div><div className="lbl" style={{ fontWeight: 600, fontSize: "0.92rem", marginBottom: 6 }}>{label}</div><Chips options={opts} multi={false} value={[v]} onChange={(x) => set(x[0])} /></div>
  );
  return (
    <form className="stack-lg" onSubmit={(e) => { e.preventDefault(); onSubmit({ tone, format, length }); }}>
      <Row label="Tone" opts={meta.tones} v={tone} set={setTone} />
      <Row label="Format" opts={meta.formats} v={format} set={setFormat} />
      <Row label="Length" opts={meta.lengths} v={length} set={setLength} />
      <Actions step={step} busy={busy} canSubmit onSkip={() => onSubmit(null, true)} />
    </form>
  );
}

function ConsentStep({ step, busy, onSubmit }: { step: Step; busy: boolean; onSubmit: (v: unknown, skip?: boolean) => void }) {
  const [ok, setOk] = useState(false);
  const c = step.consent!;
  return (
    <form className="stack-lg" onSubmit={(e) => { e.preventDefault(); onSubmit({ accepted: true }); }}>
      <div><h4>What we will store</h4><ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>{c.collected.map((x) => <li key={x}>{x}</li>)}</ul></div>
      <div><h4>How it is used</h4><ul style={{ margin: "6px 0 0", paddingLeft: 20 }}>{c.purposes.map((x) => <li key={x}>{x}</li>)}</ul></div>
      <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} /><span>I understand, and I want to build my profile. I can edit, export or delete everything later.</span></label>
      <div className="row"><button className="btn primary" type="submit" disabled={busy || !ok}>Build my profile</button></div>
    </form>
  );
}
