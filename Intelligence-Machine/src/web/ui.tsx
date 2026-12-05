import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api, errMessage } from "./api";

/* ---------------- hash router ---------------- */
export function useHash(): string {
  const [h, setH] = useState(() => location.hash.slice(1) || "/");
  useEffect(() => {
    const f = () => { setH(location.hash.slice(1) || "/"); window.scrollTo({ top: 0 }); };
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return h;
}
export const go = (path: string) => { location.hash = path; };
export function Link({ to, children, ...rest }: { to: string; children: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, "href">) {
  return <a href={`#${to}`} {...rest}>{children}</a>;
}

/* ---------------- toasts ---------------- */
type Toast = { id: number; text: string; err?: boolean };
const ToastCtx = createContext<(text: string, err?: boolean) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, err = false) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, text, err }].slice(-3));
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), err ? 7000 : 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {items.map((t) => <div key={t.id} className={`toast${t.err ? " err" : ""}`}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------------- session ---------------- */
export interface Me { user: { id: string; name: string; kind: "user" | "demo"; demoKey: string | null }; plan: string; profileStatus: "draft" | "ready"; capabilityCount: number }
interface SessionCtx { me: Me | null; loading: boolean; refresh: () => Promise<Me | null>; setMe: (m: Me | null) => void }
export const Session = createContext<SessionCtx>({ me: null, loading: true, refresh: async () => null, setMe: () => {} });
export const useSession = () => useContext(Session);

/* ---------------- async helper ---------------- */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try { const d = await fn(); if (my === seq.current) { setData(d); setError(null); } }
    catch (e) { if (my === seq.current) setError(errMessage(e)); }
    finally { if (my === seq.current) setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

export function useAction() {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const run = useCallback(async <T,>(fn: () => Promise<T>, ok?: string): Promise<T | undefined> => {
    setBusy(true);
    try { const r = await fn(); if (ok) toast(ok); return r; }
    catch (e) { toast(errMessage(e), true); return undefined; }
    finally { setBusy(false); }
  }, [toast]);
  return { busy, run };
}

/* ---------------- primitives ---------------- */
export function Spinner({ label = "Loading" }: { label?: string }) { return <span role="status" className="row muted"><span className="spinner" aria-hidden /> {label}</span>; }
export function Loading({ error, retry }: { error?: string | null; retry?: () => void }) {
  if (error) return <div className="card bad" role="alert"><p><b>Could not load this page.</b> {error}</p>{retry && <button className="btn small ghost" onClick={retry}>Try again</button>}</div>;
  return <div style={{ padding: 40 }}><Spinner /></div>;
}
export function PageHead({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: ReactNode }) {
  return <div className="pagehead">{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1 style={{ fontSize: "clamp(1.7rem, 4vw, 2.5rem)" }}>{title}</h1>{children}</div>;
}

export type EvidenceKind = "live-model" | "user-reported" | "simulated" | "none";
const EV: Record<EvidenceKind, { cls: string; label: string; title: string }> = {
  "live-model": { cls: "real", label: "Real model run", title: "Produced by a live model call in this app." },
  "user-reported": { cls: "user", label: "User-reported", title: "You pasted this output from your own AI and it was scored automatically." },
  simulated: { cls: "sim", label: "Simulated", title: "Illustrative fixture shipped with the prototype. Not a measurement of any model." },
  none: { cls: "none", label: "Not evaluated", title: "No evidence yet." },
};
export function Evidence({ kind }: { kind: EvidenceKind }) { const e = EV[kind]; return <span className={`badge ${e.cls}`} title={e.title}>{e.label}</span>; }

export function Badge({ kind, children, title }: { kind: "ok" | "warn" | "bad" | "none" | "proto" | "user" | "sim" | "real"; children: ReactNode; title?: string }) { return <span className={`badge ${kind}`} title={title}>{children}</span>; }
export const STATUS_BADGE: Record<string, "ok" | "warn" | "bad" | "none"> = { "FULLY VERIFIED": "ok", IMPLEMENTED: "ok", "DEMONSTRATION MODE": "warn", PLANNED: "none", BLOCKED: "bad" };

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => { window.removeEventListener("keydown", k); prev?.focus(); };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <h3>{title}</h3>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="field"><span className="lbl">{label}</span>{hint && <span className="hint">{hint}</span>}{children}</label>;
}

export function Chips({ options, value, onChange, multi = true, max }: { options: string[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean; max?: number }) {
  const toggle = (o: string) => {
    if (!multi) return onChange([o]);
    if (value.includes(o)) onChange(value.filter((x) => x !== o));
    else if (!max || value.length < max) onChange([...value, o]);
  };
  return <div className="chips" role="group">{options.map((o) => <button type="button" key={o} className="chip" aria-pressed={value.includes(o)} onClick={() => toggle(o)}>{o}</button>)}</div>;
}

export function ErrorList({ details }: { details: any }) {
  const issues: any[] = details?.issues ?? (Array.isArray(details) ? details : []);
  if (!issues.length) return null;
  return <div>{issues.map((i, k) => <div key={k} className={`issue ${i.severity === "warning" ? "warning" : "error"}`}>{i.path ? `${i.path}: ` : ""}{i.message}</div>)}</div>;
}

export const pct = (n: number) => `${Math.round(n * 100)}%`;
export const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "");

export async function download(path: string, fallback: string) {
  const res = await fetch(`/api${path}`, { credentials: "same-origin" });
  if (!res.ok) { let m = "Download failed"; try { m = (await res.json()).error.message; } catch { /* ignore */ } throw new Error(m); }
  const cd = res.headers.get("content-disposition") ?? "";
  const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallback;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return name;
}
export { api };
