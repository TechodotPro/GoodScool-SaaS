import { api } from "../api";
import { Loading, PageHead, useLoad } from "../ui";

interface Data { stages: { key: string; label: string; definition: string; unit: string; count: number }[]; note: string; loop: string }

export function GrowthPage() {
  const { data, error, reload } = useLoad(() => api.get<Data>("/growth"), []);
  if (!data) return <Loading error={error} retry={reload} />;
  const max = Math.max(1, ...data.stages.map((s) => s.count));
  return (
    <div className="stack-lg">
      <PageHead eyebrow="Acquisition loop" title="Funnel metrics">
        <p className="mono small">{data.loop}</p>
      </PageHead>
      <div className="callout">{data.note}</div>
      <section className="card funnel" aria-label="Funnel">
        {data.stages.map((s) => (
          <div key={s.key} className="f">
            <div><b>{s.label}</b><div className="muted small">{s.definition}</div></div>
            <i aria-hidden><b style={{ width: `${(s.count / max) * 100}%` }} /></i>
            <span className="mono" style={{ textAlign: "right" }}>{s.count} <span className="muted small">{s.unit}</span></span>
          </div>
        ))}
      </section>
      <p className="muted small">An all-zero table is the honest state of a fresh prototype. Demo workspaces are excluded, so exploring a demo will not move these numbers. Create your own workspace and complete the flow to see them populate.</p>
    </div>
  );
}
