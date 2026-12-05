import { useState } from "react";
import { Badge, Link, Loading, go, useAction, useLoad, useSession } from "../ui";
import { Logo } from "../components/Logo";
import { api } from "../api";
import { InterviewPage } from "./Interview";
import { ProfilePage } from "./Profile";
import { OpportunitiesPage } from "./Opportunities";
import { CapabilitiesPage, CapabilityPage } from "./Capabilities";
import { ConnectPage } from "./Connect";
import { PlansPage } from "./Plans";
import { SettingsPage } from "./Settings";
import { GrowthPage } from "./Growth";

const NAV: [string, string][] = [
  ["/app/profile", "Profile"], ["/app/opportunities", "Opportunities"], ["/app/capabilities", "My AI capabilities"],
  ["/app/connect", "Connect"], ["/app/plans", "Plans"], ["/app/growth", "Growth"], ["/app/settings", "Settings"],
];

export function Shell({ path, query }: { path: string; query: string }) {
  const { me, refresh, setMe } = useSession();
  const { busy, run } = useAction();
  const [menu, setMenu] = useState(false);
  const { data: demos } = useLoad(() => api.get<{ demos: { key: string; label: string }[] }>("/meta"), []);
  if (!me) return <Loading />;
  const ready = me.profileStatus === "ready";
  const needInterview = !ready && path !== "/app/interview" && path !== "/app/settings" && path !== "/app/plans";

  const switchTo = async (demo: string) => { await run(async () => { await api.post("/session", { demo }); await refresh(); go("/app/capabilities"); }); setMenu(false); };
  const ownWorkspace = async () => { await run(async () => { await api.post("/session", {}); await refresh(); go("/app/interview"); }); setMenu(false); };
  const logout = async () => { await run(async () => { await api.post("/logout"); setMe(null); go("/"); }); };

  let body;
  if (needInterview) body = <InterviewPage />;
  else if (path === "/app/interview") body = <InterviewPage />;
  else if (path === "/app/profile") body = <ProfilePage />;
  else if (path === "/app/opportunities") body = <OpportunitiesPage />;
  else if (path === "/app/capabilities") body = <CapabilitiesPage />;
  else if (path.startsWith("/app/capabilities/")) body = <CapabilityPage id={path.split("/")[3]} tab={new URLSearchParams(query).get("tab") ?? "overview"} key={path.split("/")[3]} />;
  else if (path === "/app/connect") body = <ConnectPage />;
  else if (path === "/app/plans") body = <PlansPage />;
  else if (path === "/app/growth") body = <GrowthPage />;
  else if (path === "/app/settings") body = <SettingsPage />;
  else body = ready ? <CapabilitiesPage /> : <InterviewPage />;

  return (
    <>
      <aside className="banner" aria-label="Prototype notice"><b>Prototype.</b> Synthetic demo data. Billing is simulated. Nothing here is a live Claude integration yet.</aside>
      <header className="topbar">
        <div className="wrap inner">
          <Link to="/" className="brand"><Logo /> Aptly</Link>
          <div className="spacer" />
          <div style={{ position: "relative" }}>
            <button className="btn ghost small" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} disabled={busy}>
              {me.user.kind === "demo" ? "Demo: " : ""}{me.user.name}
            </button>
            {menu && (
              <div role="menu" className="card raised" style={{ position: "absolute", right: 0, top: 44, width: 290, zIndex: 30 }}>
                <div className="eyebrow">Switch workspace</div>
                <div className="stack">
                  {(demos?.demos ?? []).map((d) => <button role="menuitem" key={d.key} className="btn ghost small" style={{ width: "100%" }} onClick={() => switchTo(d.key)}>Demo: {d.label}</button>)}
                  <button role="menuitem" className="btn ghost small" style={{ width: "100%" }} onClick={ownWorkspace}>My own workspace (blank)</button>
                  <button role="menuitem" className="btn ghost small" style={{ width: "100%" }} onClick={logout}>Close workspace</button>
                </div>
              </div>
            )}
          </div>
          <Badge kind="none" title="Your current plan. Billing is simulated.">{me.plan} plan</Badge>
        </div>
      </header>
      <div className="appnav">
        <div className="wrap">
          <nav className="nav" aria-label="Workspace">
            {!ready && <Link to="/app/interview" aria-current={path === "/app/interview" ? "page" : undefined}>Interview</Link>}
            {NAV.map(([to, label]) => <Link key={to} to={to} aria-current={path === to || (to === "/app/capabilities" && path.startsWith("/app/capabilities/")) ? "page" : undefined}>{label}</Link>)}
          </nav>
        </div>
      </div>
      <main id="main" tabIndex={-1}><div className="wrap">{body}</div></main>
      <footer className="site"><div className="wrap">Aptly is a prototype. Demo businesses are fictional. Evidence labels on every score say where it came from.</div></footer>
    </>
  );
}
