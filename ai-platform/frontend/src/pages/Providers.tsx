import { useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import { api } from "../lib/api";
import type { ProviderReport } from "../lib/types";
import { useAuth } from "../App";

const STATE: Record<ProviderReport["state"], { text: string; cls: string }> = {
  connected: { text: "Connected", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
  not_configured: { text: "Not configured", cls: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400" },
  no_free_models: { text: "No free models", cls: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  unreachable: { text: "Unreachable", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  error: { text: "Error", cls: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  unknown: { text: "Checking", cls: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800" },
};

function Bar({ used, cap, label }: { used: number; cap: number; label: string }) {
  const pct = cap ? Math.min(100, (used / cap) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs text-zinc-500"><span>{label}</span><span>{used} / {cap}</span></div>
      <div className="mt-1 h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800" role="progressbar" aria-valuenow={used} aria-valuemax={cap} aria-label={label}>
        <div className={`h-full rounded-full ${pct > 85 ? "bg-red-500" : pct > 60 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export default function Providers() {
  const { user } = useAuth();
  const [rows, setRows] = useState<ProviderReport[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const isAdmin = user?.role === "owner" || user?.role === "admin";

  const load = (refresh = false) => {
    setBusy(true);
    api.providers(refresh).then(setRows).catch((e) => setError(e.message)).finally(() => setBusy(false));
  };
  useEffect(() => load(), []);

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Providers & quotas</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-emerald-700 dark:text-emerald-400"><ShieldCheck size={16} /> Zero-spend protection is on: only free models are listed and called.</p>
          </div>
          {isAdmin && (
            <button onClick={() => load(true)} disabled={busy} className="flex items-center gap-2 rounded-lg border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:hover:bg-zinc-800">
              <RefreshCw size={14} className={busy ? "animate-spin" : ""} /> Re-check providers
            </button>
          )}
        </div>
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
        {!rows && !error && <p className="mt-6 text-sm text-zinc-500" role="status">Checking providers…</p>}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {rows?.map((p) => (
            <section key={p.name} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-medium">{p.label}</h2>
                  <p className="text-xs text-zinc-500">{p.kind === "local" ? "Runs on your machine" : "Cloud, free tier"} · resets {p.quota_reset}</p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATE[p.state].cls}`}>{STATE[p.state].text}</span>
              </div>
              {p.payment_blocked && <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">This provider asked for payment and has been switched off.</p>}
              {p.error && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{p.error}</p>}
              {p.state !== "not_configured" && (
                <div className="mt-3 space-y-2">
                  <Bar label="Requests this minute (local cap)" used={p.usage.minute_used} cap={p.usage.minute_cap} />
                  <Bar label="Requests today (local cap)" used={p.usage.day_used} cap={p.usage.day_cap} />
                  {p.usage.cooldown_s > 0 && <p className="text-xs text-amber-700 dark:text-amber-400">Cooling down for {p.usage.cooldown_s} s after a limit response.</p>}
                  {p.remote_quota && !p.remote_quota.error && p.remote_quota.limit_today != null && (
                    <p className="text-xs text-zinc-500">Provider reports {p.remote_quota.remaining_today} of {p.remote_quota.limit_today} free requests left today.</p>
                  )}
                </div>
              )}
              <p className="mt-3 text-xs text-zinc-500">{p.free_terms}</p>
              {p.last_success && <p className="mt-1 text-xs text-zinc-500">Last successful request: {new Date(p.last_success).toLocaleString()}</p>}
              {p.models.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm text-brand-600">{p.models.length} free models</summary>
                  <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-xs">
                    {p.models.map((m) => (
                      <li key={m.key} className="flex justify-between gap-2 border-b border-zinc-100 py-1 dark:border-zinc-800">
                        <span className="truncate font-mono">{m.id}</span>
                        <span className="shrink-0 text-zinc-500">{m.capabilities.filter((c) => c !== "chat").join(", ")}{m.context ? ` · ${Math.round(m.context / 1000)}k` : ""}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
