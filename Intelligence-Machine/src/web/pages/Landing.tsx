import { useEffect, useState } from "react";
import { api } from "../api";
import { Badge, Link, go, useAction, useLoad, useSession } from "../ui";
import { Logo } from "../components/Logo";

interface Preview { archetype: string | null; items: { title: string; blurb: string }[]; note: string }

function Jump({ to, children }: { to: string; children: React.ReactNode }) {
  return <a href={`#/`} onClick={(e) => { e.preventDefault(); document.getElementById(to)?.scrollIntoView({ behavior: "smooth" }); }}>{children}</a>;
}

export function Landing() {
  const { me, refresh } = useSession();
  const { busy, run } = useAction();
  const { data: meta } = useLoad(() => api.get<{ demos: { key: string; label: string; tagline: string }[] }>("/meta"), []);
  const [role, setRole] = useState("");
  const [prev, setPrev] = useState<Preview | null>(null);
  const ref = new URLSearchParams(location.hash.split("?")[1] ?? "").get("ref");

  useEffect(() => {
    if (role.trim().length < 3) { setPrev(null); return; }
    const t = setTimeout(() => { api.get<Preview>(`/preview?role=${encodeURIComponent(role.trim())}`).then(setPrev).catch(() => setPrev(null)); }, 350);
    return () => clearTimeout(t);
  }, [role]);

  const start = () => run(async () => {
    await api.post("/session", ref ? { ref } : {});
    await refresh();
    go("/app/interview");
  });
  const demo = (key: string) => run(async () => { await api.post("/session", { demo: key }); await refresh(); go("/app/capabilities"); });

  return (
    <>
      <aside className="banner" aria-label="Prototype notice"><b>Prototype.</b> Fictional demo businesses. Billing is simulated. Not yet connected to a live Claude account.</aside>
      <header className="topbar">
        <div className="wrap inner">
          <Link to="/" className="brand"><Logo /> Aptly</Link>
          <div className="spacer" />
          <nav className="nav" aria-label="Site">
            <Jump to="how">How it works</Jump><Jump to="honest">Honest comparison</Jump><Jump to="demos">Demos</Jump><Jump to="pricing">Pricing</Jump>
          </nav>
          {me && <Link to="/app" className="btn small ghost">Open workspace</Link>}
        </div>
      </header>
      <main id="main" tabIndex={-1} style={{ paddingBlock: 0 }}>
        <div className="wrap">
          <section className="hero">
            <div className="eyebrow">Capability factory for your AI</div>
            <h1>Your AI is smart. It just doesn't <em>know your job.</em></h1>
            <p className="lede">Aptly interviews you for about ten minutes, maps where AI could save you real hours, then builds structured skills and context your AI can use. You review and approve everything.</p>
            <div className="row" style={{ marginTop: 22 }}>
              <button className="btn primary" onClick={start} disabled={busy}>Start the free assessment</button>
              <button className="btn ghost" onClick={() => document.getElementById("demos")?.scrollIntoView({ behavior: "smooth" })}>Explore a demo workspace</button>
            </div>

            <div className="card raised try" aria-live="polite">
              <div className="eyebrow">Try it. Nothing is saved.</div>
              <div className="iam">
                <span className="pre">I'm a</span>
                <input type="text" aria-label="Your role" value={role} onChange={(e) => setRole(e.target.value)} placeholder="creative agency owner, landscaper, consultant…" maxLength={120} />
              </div>
              {prev && prev.items.length > 0 && (
                <>
                  <ul className="preview-list">
                    {prev.items.map((it, i) => <li key={it.title}><span className="n">{String(i + 1).padStart(2, "0")}</span><span><b>{it.title}</b><br /><span className="muted small">{it.blurb}</span></span></li>)}
                  </ul>
                  <p className="muted small" style={{ marginTop: 12, marginBottom: 0 }}>{prev.note}</p>
                </>
              )}
            </div>
          </section>
        </div>

        <section className="section" id="how">
          <div className="wrap">
            <h2>From a conversation to a working capability</h2>
            <div className="steps" style={{ marginTop: 20 }}>
              <div className="step"><h3>Discovery interview</h3><p className="muted">Adaptive questions about your actual responsibilities. You choose what to share and can skip most steps.</p></div>
              <div className="step"><h3>Editable profile</h3><p className="muted">Facts you stated, assumptions we made and inferences we drew are kept apart. Only what you approve is ever shared with an AI.</p></div>
              <div className="step"><h3>Opportunity map</h3><p className="muted">Ranked, explainable. The score shows which of your own answers drove each rank, and where we are guessing.</p></div>
              <div className="step"><h3>Capabilities you can inspect</h3><p className="muted">A skill with a workflow, quality standards, edge cases and safety rules. Exported as a Claude skill, or served through an MCP connector.</p></div>
            </div>
            <p className="muted small" style={{ marginTop: 16 }}>Then: scored report card, feedback that becomes a new reviewed version, and a staleness warning when your profile changes.</p>
          </div>
        </section>

        <section className="section" id="honest">
          <div className="wrap">
            <h2>Why not just use Claude's own memory, projects or skill creator?</h2>
            <p className="muted" style={{ maxWidth: "70ch" }}>You can, and a prepared user gets a lot from them. This is where we think the gap is, and what we have not proven.</p>
            <div className="tablewrap" tabIndex={0} role="region" aria-label="Table (scrolls sideways on small screens)"><table className="cmp">
              <thead><tr><th><span className="sr-only">Capability</span></th><th>Claude on its own</th><th>With Aptly</th></tr></thead>
              <tbody>
                <tr><th scope="row">Knowing what to build</th><td>You decide which workflows deserve a skill.</td><td>An interview and a ranked opportunity map decide, using your hours and pain scores.</td></tr>
                <tr><th scope="row">Context</th><td>Memory and project files you write and maintain yourself.</td><td>A profile with provenance. Stated, assumed and inferred items are separated. Stale capabilities are flagged.</td></tr>
                <tr><th scope="row">Quality control</th><td>Your own judgement.</td><td>A deterministic validator blocks unsafe or malformed capabilities. Optional expert review is labelled as such.</td></tr>
                <tr><th scope="row">Improvement</th><td>You edit the instructions.</td><td>Feedback becomes a proposed change you approve. Every version is kept and restorable.</td></tr>
                <tr><th scope="row">Evidence it works</th><td>None built in.</td><td>A report card against a strong plain-prompt baseline, with every score labelled real, user-reported or simulated.</td></tr>
              </tbody>
            </table></div>
            <div className="callout" style={{ marginTop: 16 }}><b>Not yet proven:</b> that Aptly capabilities beat a strong native setup on real tasks with a live model. The harness is built; the live comparison has not been run in this prototype.</div>
          </div>
        </section>

        <section className="section">
          <div className="wrap grid two">
            <div>
              <h2>Privacy by default</h2>
              <ul className="muted" style={{ paddingLeft: 20, margin: 0 }}>
                <li>We never ask for your AI account password.</li>
                <li>Unconfirmed assumptions and inferences are never exported or served.</li>
                <li>Draft capabilities stay private until you activate them.</li>
                <li>Export or delete your whole workspace in one click.</li>
                <li>Nothing you enter trains a model.</li>
              </ul>
            </div>
            <div className="card tint">
              <h3>What is real in this prototype</h3>
              <p className="small" style={{ marginBottom: 8 }}>Interview, profile, scoring, validation, versioning, skill export and a protocol-tested MCP server all run here.</p>
              <p className="small" style={{ marginBottom: 0 }}>Capability text is generated from templates unless a model key is configured, and every capability says which. Live Claude connection is not tested yet.</p>
            </div>
          </div>
        </section>

        <section className="section" id="demos">
          <div className="wrap">
            <h2>Explore a worked example</h2>
            <p className="muted">Fictional businesses with a finished profile, so you can see the whole product in a minute.</p>
            <div className="grid three" style={{ marginTop: 16 }}>
              {(meta?.demos ?? []).map((d) => (
                <button key={d.key} className="card demo-card" onClick={() => demo(d.key)} disabled={busy}>
                  <div className="eyebrow">Demo workspace</div>
                  <h3>{d.label}</h3>
                  <p className="muted small" style={{ marginBottom: 0 }}>{d.tagline}</p>
                </button>
              ))}
              <button className="card demo-card" onClick={start} disabled={busy}>
                <div className="eyebrow">Your own</div>
                <h3>Start blank</h3>
                <p className="muted small" style={{ marginBottom: 0 }}>Same engine, no pre-filled data. Takes about ten minutes.</p>
              </button>
            </div>
          </div>
        </section>

        <section className="section" id="pricing">
          <div className="wrap">
            <h2>Pricing <Badge kind="warn" title="Hypotheses to test with real customers">hypothesis</Badge></h2>
            <div className="grid three" style={{ marginTop: 16 }}>
              <div className="card"><div className="eyebrow">Assessment</div><h3>$0</h3><p className="muted small">Interview, full opportunity map, one capability, skill download.</p></div>
              <div className="card"><div className="eyebrow">Implementation</div><h3>$299 one-time</h3><p className="muted small">Three capabilities, plugin bundle, live connector, 30 days of improvements.</p></div>
              <div className="card"><div className="eyebrow">Continuous</div><h3>$19 / month</h3><p className="muted small">Keeps capabilities current as your business changes.</p></div>
            </div>
            <p className="muted small">These numbers are untested hypotheses. Checkout in this prototype is simulated: no payment details are collected.</p>
          </div>
        </section>
        {busy && <div className="sr-only" role="status">Working</div>}
      </main>
      <footer className="site"><div className="wrap">Aptly prototype. Built to be tested with real professionals before anything is sold.</div></footer>
    </>
  );
}
