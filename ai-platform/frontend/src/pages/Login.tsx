import { useEffect, useState, type FormEvent } from "react";
import { Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../App";

export default function Login() {
  const { setUser } = useAuth();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [canRegister, setCanRegister] = useState(false);
  const [firstUser, setFirstUser] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.authStatus().then((s) => {
      setCanRegister(s.registration_open);
      setFirstUser(!s.has_users);
      if (!s.has_users) setMode("register");
    }).catch(() => setError("Cannot reach the server. Is the backend running?"));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      setUser(mode === "login" ? await api.login(email, password) : await api.register(email, name, password));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const input = "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-700 dark:bg-zinc-900";

  return (
    <main className="grid min-h-full place-items-center bg-zinc-50 p-4 dark:bg-zinc-950">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center gap-2">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white"><Sparkles size={18} /></div>
          <div>
            <h1 className="text-lg font-semibold">Personal AI Platform</h1>
            <p className="text-xs text-zinc-500">{firstUser ? "Create the owner account" : mode === "login" ? "Sign in" : "Create an account"}</p>
          </div>
        </div>
        {mode === "register" && (
          <label className="block text-sm">
            <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Name</span>
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} required autoComplete="name" />
          </label>
        )}
        <label className="block text-sm">
          <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Email</span>
          <input className={input} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-zinc-600 dark:text-zinc-400">Password</span>
          <input className={input} type="password" value={password} onChange={(e) => setPassword(e.target.value)} required
            minLength={mode === "register" ? 10 : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} />
          {mode === "register" && <span className="mt-1 block text-xs text-zinc-500">At least 10 characters.</span>}
        </label>
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300" role="alert">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-brand-600 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60">
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Create account"}
        </button>
        {canRegister && !firstUser && (
          <button type="button" onClick={() => setMode(mode === "login" ? "register" : "login")} className="w-full text-center text-xs text-brand-600 hover:underline">
            {mode === "login" ? "Create an account" : "I already have an account"}
          </button>
        )}
      </form>
    </main>
  );
}
