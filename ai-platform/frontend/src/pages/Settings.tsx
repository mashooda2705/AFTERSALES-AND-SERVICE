import { useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useAuth } from "../App";

type Theme = "light" | "dark" | "system";

function apply(t: Theme) {
  const dark = t === "dark" || (t === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  if (t === "system") localStorage.removeItem("theme");
  else localStorage.setItem("theme", t);
}

export default function Settings() {
  const { user } = useAuth();
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("theme") as Theme) || "system");
  const opts: { v: Theme; label: string; icon: typeof Sun }[] = [
    { v: "light", label: "Light", icon: Sun },
    { v: "dark", label: "Dark", icon: Moon },
    { v: "system", label: "System", icon: Monitor },
  ];
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-8 px-4 py-6">
        <h1 className="text-xl font-semibold">Settings</h1>
        <section>
          <h2 className="text-sm font-medium">Appearance</h2>
          <div className="mt-2 inline-flex rounded-lg border border-zinc-200 p-1 dark:border-zinc-800" role="radiogroup" aria-label="Theme">
            {opts.map(({ v, label, icon: Icon }) => (
              <button key={v} role="radio" aria-checked={theme === v} onClick={() => { setTheme(v); apply(v); }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ${theme === v ? "bg-zinc-200 font-medium dark:bg-zinc-800" : "text-zinc-600 dark:text-zinc-400"}`}>
                <Icon size={14} /> {label}
              </button>
            ))}
          </div>
        </section>
        <section>
          <h2 className="text-sm font-medium">Account</h2>
          <dl className="mt-2 grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
            <dt className="text-zinc-500">Name</dt><dd>{user?.name}</dd>
            <dt className="text-zinc-500">Email</dt><dd>{user?.email}</dd>
            <dt className="text-zinc-500">Role</dt><dd className="capitalize">{user?.role}</dd>
          </dl>
        </section>
      </div>
    </div>
  );
}
