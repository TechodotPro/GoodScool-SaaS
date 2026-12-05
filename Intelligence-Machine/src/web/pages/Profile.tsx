import { useState } from "react";
import { api } from "../api";
import { Badge, Field, Link, Loading, Modal, PageHead, useAction, useLoad, useSession } from "../ui";

interface Statement { id: string; section: string; text: string; basis: "stated" | "assumed" | "inferred"; evidence?: string; status: "active" | "dismissed"; confirmed: boolean; shareWithAI: boolean }
interface Task { id: string; title: string; frequency: string; hoursPerOccurrence: number | null; pain: number; painPoints: string[]; inputs: string; deliverable: string; details: Record<string, string>; libraryId: string | null }
interface Profile { role: string; industry: string; business: string; archetype: string; tasks: Task[]; statements: Statement[]; aiPlatforms: string[]; version: number; status: string }

const SECTIONS: [string, string, string][] = [
  ["objective", "Objectives", "What you are trying to achieve."],
  ["constraint", "Rules the AI must follow", "Become safety boundaries in capabilities."],
  ["preference", "Style and preferences", "How you want your AI to work."],
  ["tool", "Tools", "Used so workflows refer to tools you have. Not connected to anything."],
  ["knowledge", "Business knowledge", "Facts, prices and policies you gave us. Treat these as the source of truth."],
  ["ai", "About your AI use", "What frustrates you today."],
];
const FREQ = ["daily", "weekly", "monthly", "per-project", "ad-hoc"];

export function ProfilePage() {
  const { me } = useSession();
  const { busy, run } = useAction();
  const { data, error, reload, setData } = useLoad(() => api.get<{ profile: Profile; interviewMinutes: number | null }>("/profile"), []);
  const [editTask, setEditTask] = useState<Task | "new" | null>(null);
  const [editCore, setEditCore] = useState(false);
  if (!data) return <Loading error={error} retry={reload} />;
  const p = data.profile;
  const upd = async (fn: () => Promise<{ profile: Profile }>, ok?: string) => { const r = await run(fn, ok); if (r) setData({ ...data, profile: r.profile }); };
  const review = p.statements.filter((s) => s.status === "active" && s.basis !== "stated" && !s.confirmed);
  const demo = me?.user.kind === "demo";

  return (
    <div className="stack-lg">
      <PageHead eyebrow="Experience C" title="Your professional profile">
        <p>Everything here is editable. Items are labelled by where they came from, and only items you have stated or confirmed, and marked shareable, can ever reach an AI.</p>
        {data.interviewMinutes != null && <p className="muted small">Interview time measured: {data.interviewMinutes} minutes.</p>}
      </PageHead>

      <section className="card" aria-labelledby="core-h">
        <div className="row between"><h2 id="core-h" className="h3s">Role and business <span className="basis stated">stated</span></h2><button className="btn small ghost" onClick={() => setEditCore(true)}>Edit</button></div>
        <dl className="kv">
          <dt>Role</dt><dd>{p.role || <span className="muted">Not provided</span>}</dd>
          <dt>Business</dt><dd>{p.business || <span className="muted">Not provided</span>}</dd>
          <dt>Detected type</dt><dd>{p.archetype} <span className="muted small">(chooses which responsibilities and examples we show)</span></dd>
          <dt>AI you use</dt><dd>{p.aiPlatforms.length ? p.aiPlatforms.join(", ") : <span className="muted">None listed</span>}</dd>
        </dl>
      </section>

      {review.length > 0 && (
        <section className="card warn" aria-labelledby="rev-h">
          <h3 id="rev-h">{review.length} item{review.length === 1 ? "" : "s"} need your confirmation</h3>
          <p className="small">These are assumptions or inferences, not things you told us. Until you confirm them they are not exported and not served to any AI.</p>
          {review.map((s) => <StatementRow key={s.id} s={s} busy={busy} upd={upd} />)}
        </section>
      )}

      <section aria-labelledby="tasks-h">
        <div className="row between"><h2 id="tasks-h">Responsibilities <span className="basis stated">stated</span></h2><button className="btn small" onClick={() => setEditTask("new")} disabled={p.tasks.length >= 12}>Add a responsibility</button></div>
        <div className="grid two" style={{ marginTop: 12 }}>
          {p.tasks.map((t) => (
            <article key={t.id} className="card">
              <div className="row between"><h3>{t.title}</h3><button className="btn small ghost" onClick={() => setEditTask(t)} aria-label={`Edit ${t.title}`}>Edit</button></div>
              <p className="muted small">{t.frequency}{t.hoursPerOccurrence != null ? `, about ${t.hoursPerOccurrence}h each time` : ", time not given"}. Difficulty {t.pain}/5.</p>
              {t.painPoints.length > 0 && <p className="small">Hard because: {t.painPoints.join("; ")}</p>}
              {t.deliverable && <p className="small"><b>Good looks like:</b> {t.deliverable}</p>}
            </article>
          ))}
          {!p.tasks.length && <div className="empty">No responsibilities yet. Add one to generate opportunities.</div>}
        </div>
      </section>

      {SECTIONS.map(([key, label, hint]) => {
        const items = p.statements.filter((s) => s.section === key);
        return (
          <section key={key} className="card" aria-labelledby={`s-${key}`}>
            <div className="row between"><div><h3 id={`s-${key}`}>{label}</h3><p className="muted small" style={{ marginBottom: 0 }}>{hint}</p></div><AddStatement section={key} busy={busy} onAdd={(text) => upd(() => api.post("/profile/statements", { section: key, text }), "Added")} /></div>
            {items.length ? items.map((s) => <StatementRow key={s.id} s={s} busy={busy} upd={upd} />) : <p className="muted small" style={{ marginTop: 12 }}>Nothing here.</p>}
          </section>
        );
      })}

      <div className="row"><Link to="/app/opportunities" className="btn primary">See my opportunity map</Link>{demo && <Badge kind="warn">Demo data: edits persist until the workspace is reset</Badge>}</div>

      {editCore && <CoreModal p={p} onClose={() => setEditCore(false)} onSave={(v) => upd(() => api.patch("/profile", v), "Saved").then(() => setEditCore(false))} />}
      {editTask && <TaskModal task={editTask === "new" ? null : editTask} onClose={() => setEditTask(null)}
        onSave={(v) => upd(() => (editTask === "new" ? api.post("/profile/tasks", v) : api.patch(`/profile/tasks/${(editTask as Task).id}`, v)), "Saved").then(() => setEditTask(null))}
        onDelete={editTask !== "new" ? () => upd(() => api.del(`/profile/tasks/${(editTask as Task).id}`), "Removed").then(() => setEditTask(null)) : undefined} />}
    </div>
  );
}

function StatementRow({ s, busy, upd }: { s: Statement; busy: boolean; upd: (fn: () => Promise<{ profile: Profile }>, ok?: string) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(s.text);
  const needsConfirm = s.basis !== "stated" && !s.confirmed;
  const patch = (b: object, ok?: string) => upd(() => api.patch(`/profile/statements/${s.id}`, b), ok);
  return (
    <div className={`stmt${s.status === "dismissed" ? " dismissed" : ""}`}>
      <div>
        <div className="txt">
          <span className={`basis ${s.basis}`}>{s.basis}{s.basis !== "stated" && s.confirmed ? " · confirmed" : ""}</span>
          {editing ? null : s.text}
        </div>
        {editing && <div className="row" style={{ marginTop: 6 }}><input type="text" value={text} onChange={(e) => setText(e.target.value)} aria-label="Edit statement" maxLength={600} /><button className="btn small primary" disabled={busy || !text.trim()} onClick={() => patch({ text }, "Saved").then(() => setEditing(false))}>Save</button><button className="btn small ghost" onClick={() => { setEditing(false); setText(s.text); }}>Cancel</button></div>}
        {s.evidence && <div className="muted small" style={{ marginTop: 4 }}>Evidence: {s.evidence}</div>}
        {!needsConfirm && s.status === "active" && (
          <label className="check small" style={{ marginTop: 6 }}><input type="checkbox" checked={s.shareWithAI} disabled={busy} onChange={(e) => patch({ shareWithAI: e.target.checked })} /><span>Share with my AI</span></label>
        )}
      </div>
      <div className="actions">
        {needsConfirm && s.status === "active" && <button className="btn small primary" disabled={busy} onClick={() => patch({ confirmed: true }, "Confirmed")}>Confirm</button>}
        {!editing && <button className="btn small ghost" disabled={busy} onClick={() => setEditing(true)}>Edit</button>}
        {s.status === "active" ? <button className="btn small ghost" disabled={busy} onClick={() => patch({ status: "dismissed" })}>Dismiss</button> : <button className="btn small ghost" disabled={busy} onClick={() => patch({ status: "active" })}>Restore</button>}
        <button className="btn small danger" disabled={busy} onClick={() => upd(() => api.del(`/profile/statements/${s.id}`), "Deleted")} aria-label="Delete statement">Delete</button>
      </div>
    </div>
  );
}

function AddStatement({ section, busy, onAdd }: { section: string; busy: boolean; onAdd: (t: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [t, setT] = useState("");
  if (!open) return <button className="btn small ghost" onClick={() => setOpen(true)}>Add</button>;
  return (
    <form className="row" onSubmit={(e) => { e.preventDefault(); void onAdd(t.trim()).then(() => { setT(""); setOpen(false); }); }} style={{ flex: "1 1 300px" }}>
      <input type="text" value={t} onChange={(e) => setT(e.target.value)} aria-label={`New ${section} item`} maxLength={600} style={{ flex: 1 }} autoFocus />
      <button className="btn small primary" type="submit" disabled={busy || !t.trim()}>Add</button>
      <button className="btn small ghost" type="button" onClick={() => setOpen(false)}>Cancel</button>
    </form>
  );
}

function CoreModal({ p, onClose, onSave }: { p: Profile; onClose: () => void; onSave: (v: object) => void }) {
  const [role, setRole] = useState(p.role); const [business, setBusiness] = useState(p.business); const [industry, setIndustry] = useState(p.industry);
  return (
    <Modal title="Edit role and business" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave({ role, business, industry }); }}>
        <Field label="Role"><input type="text" value={role} onChange={(e) => setRole(e.target.value)} maxLength={160} /></Field>
        <Field label="Industry"><input type="text" value={industry} onChange={(e) => setIndustry(e.target.value)} maxLength={160} /></Field>
        <Field label="Business"><textarea value={business} onChange={(e) => setBusiness(e.target.value)} maxLength={800} /></Field>
        <div className="row"><button className="btn primary" type="submit">Save</button><button className="btn ghost" type="button" onClick={onClose}>Cancel</button></div>
      </form>
    </Modal>
  );
}

function TaskModal({ task, onClose, onSave, onDelete }: { task: Task | null; onClose: () => void; onSave: (v: object) => void; onDelete?: () => void }) {
  const [title, setTitle] = useState(task?.title ?? "");
  const [frequency, setFrequency] = useState(task?.frequency ?? "weekly");
  const [hours, setHours] = useState(task?.hoursPerOccurrence != null ? String(task.hoursPerOccurrence) : "");
  const [pain, setPain] = useState(task?.pain ?? 3);
  const [inputs, setInputs] = useState(task?.inputs ?? "");
  const [deliverable, setDeliverable] = useState(task?.deliverable ?? "");
  return (
    <Modal title={task ? "Edit responsibility" : "Add a responsibility"} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); onSave({ title, frequency, hoursPerOccurrence: hours === "" ? null : Number(hours), pain, inputs, deliverable, ...(task ? { painPoints: task.painPoints, details: task.details } : {}) }); }}>
        <Field label="What is it?"><input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} /></Field>
        <div className="grid two">
          <Field label="How often"><select value={frequency} onChange={(e) => setFrequency(e.target.value)}>{FREQ.map((f) => <option key={f}>{f}</option>)}</select></Field>
          <Field label="Hours each time"><input type="text" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="e.g. 2" /></Field>
        </div>
        <Field label="Difficulty (1 to 5)"><select value={pain} onChange={(e) => setPain(Number(e.target.value))}>{[1, 2, 3, 4, 5].map((n) => <option key={n}>{n}</option>)}</select></Field>
        <Field label="What you start from"><input type="text" value={inputs} onChange={(e) => setInputs(e.target.value)} maxLength={600} /></Field>
        <Field label="What a good result looks like"><input type="text" value={deliverable} onChange={(e) => setDeliverable(e.target.value)} maxLength={600} /></Field>
        <div className="row"><button className="btn primary" type="submit">Save</button><button className="btn ghost" type="button" onClick={onClose}>Cancel</button>{onDelete && <button className="btn danger" type="button" onClick={onDelete}>Delete</button>}</div>
      </form>
    </Modal>
  );
}
