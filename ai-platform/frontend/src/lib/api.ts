import type { ChatEvent, Conversation, ConversationDetail, ModelInfo, ProviderReport, User } from "./types";
import { parseSSE } from "./sse";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function req<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(path, {
    credentials: "same-origin",
    ...init,
    headers: { "Content-Type": "application/json", ...(init.headers || {}) },
  });
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const j = await res.json();
      msg = typeof j.detail === "string" ? j.detail : Array.isArray(j.detail) ? j.detail.map((d: { msg: string }) => d.msg).join(", ") : msg;
    } catch {
      /* body was not JSON */
    }
    throw new ApiError(res.status, msg);
  }
  return res.json() as Promise<T>;
}

const json = (body: unknown) => JSON.stringify(body);

export const api = {
  authStatus: () => req<{ has_users: boolean; registration_open: boolean }>("/api/auth/status"),
  me: () => req<User>("/api/auth/me"),
  login: (email: string, password: string) => req<User>("/api/auth/login", { method: "POST", body: json({ email, password }) }),
  register: (email: string, name: string, password: string) =>
    req<User>("/api/auth/register", { method: "POST", body: json({ email, name, password }) }),
  logout: () => req<{ ok: boolean }>("/api/auth/logout", { method: "POST" }),

  conversations: (opts: { archived?: boolean; q?: string } = {}) => {
    const p = new URLSearchParams();
    if (opts.archived) p.set("archived", "true");
    if (opts.q) p.set("q", opts.q);
    return req<Conversation[]>(`/api/conversations?${p}`);
  },
  createConversation: () => req<Conversation>("/api/conversations", { method: "POST" }),
  conversation: (id: number) => req<ConversationDetail>(`/api/conversations/${id}`),
  patchConversation: (id: number, patch: { title?: string; archived?: boolean }) =>
    req<Conversation>(`/api/conversations/${id}`, { method: "PATCH", body: json(patch) }),
  deleteConversation: (id: number) => req<{ ok: boolean }>(`/api/conversations/${id}`, { method: "DELETE" }),

  models: () => req<ModelInfo[]>("/api/models"),
  providers: (refresh = false) => req<ProviderReport[]>(`/api/providers${refresh ? "?refresh=true" : ""}`),

  async *chat(
    body: { conversation_id: number; content?: string; model: string; regenerate?: boolean },
    signal: AbortSignal,
  ): AsyncGenerator<ChatEvent> {
    const res = await fetch("/api/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: json(body),
      signal,
    });
    if (!res.ok || !res.body) {
      let msg = res.statusText;
      try {
        msg = (await res.json()).detail ?? msg;
      } catch {
        /* ignore */
      }
      throw new ApiError(res.status, msg);
    }
    yield* parseSSE<ChatEvent>(res.body);
  },
};
