import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate, useParams } from "react-router-dom";
import { Archive, ArchiveRestore, LogOut, Menu, MessageSquare, MoreHorizontal, Pencil, Plus, Search, Server, Settings, Sparkles, Trash2, X } from "lucide-react";
import { api } from "../lib/api";
import type { Conversation } from "../lib/types";
import { useAuth } from "../App";

export interface LayoutCtx {
  refreshConversations: () => void;
}

export default function Layout() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { id } = useParams();
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [q, setQ] = useState("");
  const [archived, setArchived] = useState(false);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<number | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState("");
  const searchTimer = useRef<number>(undefined);

  const refreshConversations = useCallback(() => {
    api.conversations({ archived, q: q.trim() || undefined }).then(setConvs).catch((e) => setError(e.message));
  }, [archived, q]);

  useEffect(() => {
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(refreshConversations, 250);
    return () => window.clearTimeout(searchTimer.current);
  }, [refreshConversations]);

  async function rename(c: Conversation, title: string) {
    setEditing(null);
    if (title.trim() && title !== c.title) {
      await api.patchConversation(c.id, { title: title.trim() });
      refreshConversations();
    }
  }

  async function toggleArchive(c: Conversation) {
    setMenu(null);
    await api.patchConversation(c.id, { archived: !c.archived });
    if (String(c.id) === id) navigate("/");
    refreshConversations();
  }

  async function remove(c: Conversation) {
    setMenu(null);
    if (!window.confirm(`Delete "${c.title}"? This cannot be undone.`)) return;
    await api.deleteConversation(c.id);
    if (String(c.id) === id) navigate("/");
    refreshConversations();
  }

  const navItem = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${isActive ? "bg-zinc-200/70 font-medium dark:bg-zinc-800" : "hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60"}`;

  const sidebar = (
    <aside className="flex h-full w-72 flex-col border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex items-center justify-between px-4 py-4">
        <div className="flex items-center gap-2 font-semibold">
          <div className="grid h-7 w-7 place-items-center rounded-lg bg-brand-600 text-white"><Sparkles size={15} /></div>
          AI Platform
        </div>
        <button className="rounded p-1 md:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></button>
      </div>
      <div className="space-y-2 px-3">
        <button onClick={() => { navigate("/"); setOpen(false); }}
          className="flex w-full items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700">
          <Plus size={16} /> New chat
        </button>
        <label className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-950">
          <Search size={14} className="text-zinc-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search conversations" aria-label="Search conversations"
            className="w-full bg-transparent outline-none placeholder:text-zinc-400" />
        </label>
      </div>
      <div className="mt-3 flex items-center justify-between px-4 text-xs font-medium uppercase tracking-wide text-zinc-500">
        <span>{archived ? "Archived" : "Conversations"}</span>
        <button onClick={() => setArchived(!archived)} className="normal-case tracking-normal text-brand-600 hover:underline">
          {archived ? "Show active" : "Show archived"}
        </button>
      </div>
      <nav className="mt-1 flex-1 space-y-0.5 overflow-y-auto px-2 pb-2" aria-label="Conversations">
        {error && <p className="px-2 text-xs text-red-600">{error}</p>}
        {convs.length === 0 && <p className="px-3 py-2 text-sm text-zinc-500">{q ? "No matches" : "No conversations yet"}</p>}
        {convs.map((c) => (
          <div key={c.id} className={`group relative flex items-center rounded-lg ${String(c.id) === id ? "bg-zinc-200/70 dark:bg-zinc-800" : "hover:bg-zinc-200/50 dark:hover:bg-zinc-800/60"}`}>
            {editing === c.id ? (
              <input autoFocus defaultValue={c.title} aria-label="Conversation title"
                onBlur={(e) => rename(c, e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditing(null); }}
                className="m-1 w-full rounded border border-brand-500 bg-white px-2 py-1 text-sm outline-none dark:bg-zinc-950" />
            ) : (
              <NavLink to={`/c/${c.id}`} onClick={() => setOpen(false)} className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2 text-sm">
                <MessageSquare size={14} className="shrink-0 text-zinc-400" />
                <span className="truncate">{c.title}</span>
              </NavLink>
            )}
            {editing !== c.id && (
              <button onClick={() => setMenu(menu === c.id ? null : c.id)} aria-label={`Options for ${c.title}`}
                className="mr-1 rounded p-1 text-zinc-500 opacity-0 hover:bg-zinc-300/60 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-zinc-700">
                <MoreHorizontal size={15} />
              </button>
            )}
            {menu === c.id && (
              <div className="absolute right-1 top-9 z-20 w-40 rounded-lg border border-zinc-200 bg-white p-1 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900" role="menu">
                <button role="menuitem" onClick={() => { setMenu(null); setEditing(c.id); }} className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800"><Pencil size={14} /> Rename</button>
                <button role="menuitem" onClick={() => toggleArchive(c)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  {c.archived ? <><ArchiveRestore size={14} /> Unarchive</> : <><Archive size={14} /> Archive</>}
                </button>
                <button role="menuitem" onClick={() => remove(c)} className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-red-600 hover:bg-red-50 dark:hover:bg-red-950"><Trash2 size={14} /> Delete</button>
              </div>
            )}
          </div>
        ))}
      </nav>
      <div className="space-y-0.5 border-t border-zinc-200 p-2 dark:border-zinc-800">
        <NavLink to="/providers" className={navItem} onClick={() => setOpen(false)}><Server size={16} /> Providers & quotas</NavLink>
        <NavLink to="/settings" className={navItem} onClick={() => setOpen(false)}><Settings size={16} /> Settings</NavLink>
        <div className="flex items-center justify-between px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{user?.name}</p>
            <p className="truncate text-xs text-zinc-500">{user?.role}</p>
          </div>
          <button onClick={signOut} className="rounded p-1.5 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800" aria-label="Sign out" title="Sign out"><LogOut size={16} /></button>
        </div>
      </div>
    </aside>
  );

  return (
    <div className="flex h-full" onClick={() => menu !== null && setMenu(null)}>
      <div className="hidden md:block">{sidebar}</div>
      {open && (
        <div className="fixed inset-0 z-30 flex md:hidden">
          <div className="relative z-10">{sidebar}</div>
          <div className="flex-1 bg-black/40" onClick={() => setOpen(false)} />
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <button className="m-2 self-start rounded-lg p-2 hover:bg-zinc-100 md:hidden dark:hover:bg-zinc-800" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
        <Outlet context={{ refreshConversations } satisfies LayoutCtx} />
      </div>
    </div>
  );
}
