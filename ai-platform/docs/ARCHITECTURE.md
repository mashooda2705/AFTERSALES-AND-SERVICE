# Architecture

```
Browser (React + TypeScript + Vite + Tailwind)
   │  same-origin /api, httpOnly session cookie, Server-Sent Events for streaming
   ▼
FastAPI backend (Python 3.12+)
   ├─ routers/auth.py           sign-up, sign-in, sign-out, me
   ├─ routers/conversations.py  list/search/rename/archive/delete (always filtered by user id)
   ├─ routers/chat.py           POST /api/chat → SSE stream; saves the answer, also when stopped
   ├─ routers/providers.py      /api/models, /api/providers (status + quotas)
   └─ providers/
        ├─ adapters.py   Ollama, Gemini, Groq, OpenRouter, Cloudflare (OpenAI-compatible streaming)
        ├─ guard.py      ZeroSpendGuard: free-list check, blocked names, local caps, 402 switch-off
        ├─ router.py     task classification (code / reasoning / fast) and model ranking
        └─ gateway.py    discovery cache, fallback across free models, status reporting
   ▼
PostgreSQL (docker-compose, pgvector image ready for Phase 6) or SQLite for a single machine
   tables: users, conversations, messages, provider_calls, audit_log
```

## Decisions
- **Separate from the After-Sales app.** The After-Sales app (repo root and `app/`) is unchanged. The platform lives in `ai-platform/` and can later read After-Sales data through a permissioned connector (Phase 6).
- **One backend, no microservices.** Sandboxed code execution (Phase 3) and browser automation (Phase 7) will run in separate containers because they execute untrusted work, not for scale.
- **OpenAI-compatible wire format for every provider.** One streaming parser, fewer bugs. Provider-specific code is limited to listing models and free filters.
- **Keys only on the server.** Provider keys come from `.env`; the browser never sees them.
- **Sessions in httpOnly SameSite=Lax cookies**, so scripts on the page cannot read them.
- **SSE over POST for streaming** (simpler than WebSockets for one-way token streams). WebSockets come with agent progress in Phase 5.
- **Tables are created on start** (`create_all`). Alembic migrations arrive in Phase 8, before any schema change to production data.
