import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useNavigate, useOutletContext, useParams } from "react-router-dom";
import { AlertTriangle, ArrowUp, Check, Copy, RotateCcw, Sparkles, Square } from "lucide-react";
import { api } from "../lib/api";
import type { Message, ModelInfo } from "../lib/types";
import type { LayoutCtx } from "../components/Layout";
import Markdown from "../components/Markdown";
import ModelPicker from "../components/ModelPicker";
import { useAuth } from "../App";

let tempId = -1;

export default function Chat() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { refreshConversations } = useOutletContext<LayoutCtx>();
  const [messages, setMessages] = useState<Message[]>([]);
  const [models, setModels] = useState<ModelInfo[] | null>(null);
  const [model, setModel] = useState(() => localStorage.getItem("model") || "auto");
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [copied, setCopied] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const skipLoad = useRef<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    api.models().then(setModels).catch(() => setModels([]));
  }, []);

  useEffect(() => {
    localStorage.setItem("model", model);
  }, [model]);

  useEffect(() => {
    setLoadError("");
    if (!id) {
      setMessages([]);
      return;
    }
    if (skipLoad.current === id) {
      skipLoad.current = null;
      return;
    }
    api.conversation(Number(id)).then((c) => setMessages(c.messages)).catch((e) => setLoadError(e.message));
  }, [id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  const patchLast = (fn: (m: Message) => Message) =>
    setMessages((ms) => (ms.length ? [...ms.slice(0, -1), fn(ms[ms.length - 1])] : ms));

  const run = useCallback(async (convId: number, content: string | null) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    const placeholder: Message = { id: tempId--, role: "assistant", content: "", provider: null, model: null, status: "streaming", created_at: new Date().toISOString(), notices: [] };
    setMessages((ms) => {
      const base = content === null && ms[ms.length - 1]?.role === "assistant" ? ms.slice(0, -1) : ms;
      const withUser = content !== null
        ? [...base, { id: tempId--, role: "user" as const, content, provider: null, model: null, status: "complete" as const, created_at: new Date().toISOString() }]
        : base;
      return [...withUser, placeholder];
    });
    try {
      const stream = api.chat({ conversation_id: convId, content: content ?? undefined, model, regenerate: content === null }, controller.signal);
      for await (const ev of stream) {
        if (ev.type === "meta") patchLast((m) => ({ ...m, provider: ev.provider, model: ev.model, content: "" }));
        else if (ev.type === "delta") patchLast((m) => ({ ...m, content: m.content + ev.text }));
        else if (ev.type === "notice") patchLast((m) => ({ ...m, notices: [...(m.notices ?? []), ev.message] }));
        else if (ev.type === "error") patchLast((m) => ({ ...m, status: "error", content: m.content || ev.message }));
        else if (ev.type === "done") patchLast((m) => ({ ...m, id: ev.message_id, status: m.status === "error" ? "error" : ev.status }));
      }
    } catch (e) {
      if ((e as Error).name === "AbortError") patchLast((m) => ({ ...m, status: "stopped" }));
      else patchLast((m) => ({ ...m, status: "error", content: m.content || (e as Error).message }));
    } finally {
      setStreaming(false);
      abortRef.current = null;
      refreshConversations();
    }
  }, [model, refreshConversations]);

  async function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    let convId = id ? Number(id) : null;
    if (!convId) {
      const c = await api.createConversation();
      convId = c.id;
      skipLoad.current = String(c.id);
      navigate(`/c/${c.id}`);
    }
    await run(convId, text);
    taRef.current?.focus();
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  }

  async function copy(m: Message) {
    await navigator.clipboard.writeText(m.content);
    setCopied(m.id);
    setTimeout(() => setCopied(null), 1500);
  }

  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const noModels = models !== null && models.length === 0;
  const readOnly = user?.role === "viewer";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
        <ModelPicker models={models ?? []} value={model} onChange={setModel} />
        {streaming && <span className="text-xs text-zinc-500" role="status">Generating…</span>}
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-4 py-6">
          {loadError && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{loadError}</p>}
          {messages.length === 0 && !loadError && (
            <div className="mt-[12vh] text-center">
              <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-brand-600 text-white"><Sparkles /></div>
              <h1 className="mt-4 text-2xl font-semibold">How can I help?</h1>
              {noModels ? (
                <p className="mx-auto mt-3 max-w-md text-sm text-amber-700 dark:text-amber-400">
                  No free model is connected yet. Add a free provider key on the server or start Ollama, then check <Link to="/providers" className="underline">Providers & quotas</Link>.
                </p>
              ) : (
                <p className="mt-2 text-sm text-zinc-500">{models ? `${models.length} free models available` : "Checking providers…"}</p>
              )}
            </div>
          )}
          <ol className="space-y-6">
            {messages.map((m) => (
              <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
                {m.role === "user" ? (
                  <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-zinc-100 px-4 py-2.5 text-[15px] dark:bg-zinc-800">{m.content}</div>
                ) : (
                  <div className="group">
                    {m.notices?.map((n, i) => <p key={i} className="mb-1 text-xs text-zinc-500">{n}</p>)}
                    {m.status === "error" ? (
                      <div className="flex gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
                        <AlertTriangle size={16} className="mt-0.5 shrink-0" /><span>{m.content}</span>
                      </div>
                    ) : m.content ? (
                      <Markdown text={m.content} />
                    ) : (
                      <span className="inline-flex gap-1 py-2" aria-label="Waiting for the model">
                        {[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400" style={{ animationDelay: `${i * 120}ms` }} />)}
                      </span>
                    )}
                    <div className="mt-1.5 flex items-center gap-1 text-xs text-zinc-500">
                      {m.model && <span className="mr-2">{m.provider} · {m.model}</span>}
                      {m.status === "stopped" && <span className="mr-2">Stopped</span>}
                      {m.content && m.status !== "streaming" && (
                        <button onClick={() => copy(m)} className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Copy answer" title="Copy">
                          {copied === m.id ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      )}
                      {m === lastAssistant && !streaming && !readOnly && id && (
                        <button onClick={() => run(Number(id), null)} className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800" aria-label="Regenerate answer" title="Regenerate">
                          <RotateCcw size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </li>
            ))}
          </ol>
          <div ref={bottomRef} />
        </div>
      </div>

      {!readOnly && (
        <div className="border-t border-zinc-200 p-3 dark:border-zinc-800">
          <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-zinc-300 bg-white p-2 focus-within:border-brand-500 dark:border-zinc-700 dark:bg-zinc-900">
            <textarea ref={taRef} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} rows={1}
              placeholder="Message the AI (Enter to send, Shift+Enter for a new line)" aria-label="Message"
              className="max-h-48 min-h-[2.5rem] flex-1 resize-none bg-transparent px-2 py-2 text-[15px] outline-none"
              style={{ height: Math.min(192, 40 + 22 * (input.split("\n").length - 1)) }} />
            {streaming ? (
              <button onClick={() => abortRef.current?.abort()} className="grid h-9 w-9 place-items-center rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-900" aria-label="Stop generating" title="Stop">
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button onClick={send} disabled={!input.trim()} className="grid h-9 w-9 place-items-center rounded-xl bg-brand-600 text-white disabled:opacity-40" aria-label="Send" title="Send">
                <ArrowUp size={18} />
              </button>
            )}
          </div>
          <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-zinc-500">Only free models are used. AI answers can be wrong; check important facts.</p>
        </div>
      )}
    </div>
  );
}
