import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { api } from "./lib/api";
import type { User } from "./lib/types";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Chat from "./pages/Chat";
import Providers from "./pages/Providers";
import Settings from "./pages/Settings";

interface AuthCtx {
  user: User | null;
  setUser: (u: User | null) => void;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>({ user: null, setUser: () => {}, signOut: async () => {} });
export const useAuth = () => useContext(Ctx);

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.me().then(setUser).catch(() => setUser(null)).finally(() => setLoading(false));
  }, []);

  const signOut = useCallback(async () => {
    await api.logout().catch(() => {});
    setUser(null);
  }, []);

  if (loading) {
    return <div className="grid h-full place-items-center text-sm text-zinc-500" role="status">Loading…</div>;
  }

  return (
    <Ctx.Provider value={{ user, setUser, signOut }}>
      {!user ? (
        <Login />
      ) : (
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Chat />} />
            <Route path="c/:id" element={<Chat />} />
            <Route path="providers" element={<Providers />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
    </Ctx.Provider>
  );
}
