import { StrictMode, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";
import { api, ApiError } from "./api";
import { Link, Loading, Session, ToastProvider, useHash, type Me } from "./ui";
import { Landing } from "./pages/Landing";
import { Shell } from "./pages/Shell";
import { SharePage } from "./pages/Share";

function App() {
  const hash = useHash();
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async () => {
    try { const m = await api.get<Me>("/me"); setMe(m); return m; }
    catch (e) { if (!(e instanceof ApiError && e.status === 401)) console.error("me failed"); setMe(null); return null; }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  const path = hash.split("?")[0];
  let page;
  if (path.startsWith("/share/")) page = <SharePage id={path.slice(7)} />;
  else if (path.startsWith("/app")) page = loading ? <Loading /> : me ? <Shell path={path} query={hash.split("?")[1] ?? ""} /> : <NoWorkspace />;
  else page = <Landing />;

  return (
    <Session.Provider value={{ me, loading, refresh, setMe }}>
      <ToastProvider>
        <a className="skip" href="#main">Skip to content</a>
        {page}
      </ToastProvider>
    </Session.Provider>
  );
}

function NoWorkspace() {
  return (
    <div className="wrap narrow" style={{ padding: "80px 0" }}>
      <h1>No workspace open</h1>
      <p>Your session has ended or this is a new browser. Start from the home page to open a demo workspace or begin your own assessment.</p>
      <Link to="/" className="btn primary">Go to the home page</Link>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
