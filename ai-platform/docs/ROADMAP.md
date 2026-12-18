# Roadmap and status

Status words: **Done** = built and covered by tests; **Partial** = some parts built; **Planned** = not started.

## Phase 1: Foundation (this release)
| Item | Status | Notes |
|---|---|---|
| Architecture: one FastAPI backend + one React app, PostgreSQL or SQLite | Done | No microservices. See ARCHITECTURE.md |
| Authentication (scrypt passwords, httpOnly session cookie, login rate limit) | Done | First user becomes owner; sign-up then closes unless `REGISTRATION=open` |
| Roles owner/admin/manager/member/viewer in data model | Partial | Viewer cannot chat; admin-only provider re-check. Team admin screens in Phase 8 |
| AI chat with streaming, stop, regenerate, copy, Markdown + code highlighting | Done | |
| Conversations: history, rename, archive, delete, search (titles and message text) | Done | Private per user |
| Model picker + Auto selection | Done | |
| Local Ollama integration | Done | Tested against Ollama's wire format; needs Ollama on your machine to run for real |
| First cloud free provider (Gemini) + Groq, OpenRouter, Cloudflare adapters | Done (code) | Real calls need your free keys; endpoint and error handling checked live against Gemini |
| Zero-spend guard, local quotas, fallback, 402 switch-off | Done | |
| Provider management page (status, models, quota bars, reset, last success, errors) | Done | |
| Dark/light/system theme, responsive layout | Done | |
| Docker + docker-compose (local only, 127.0.0.1) | Written | Not built here: Docker daemon unavailable in the build environment |

## Phase 2: Model ecosystem
Per-model quota (Groq limits are per model), token counting, provider rate-limit headers, admin-editable caps in the UI, routing feedback (which model answered well), vision input for image-capable models, tool calling.

## Phase 3: Files and analysis
Uploads with type/size validation, PDF (PyMuPDF), Word (python-docx), Excel/CSV (pandas/openpyxl), JSON; sandboxed Python analysis in a separate container; Plotly charts; report export. Explicit consent before a private file is sent to a cloud provider (local model by default).

## Phase 4: Creative Studio
AI Horde (free, community) text-to-image and img2img; local ComfyUI; image history and download. No "success" unless an image file exists.

## Phase 5: Agent system
Orchestrator + specialist agents (research, reasoning, coding, data, creative, document, browser, computer-use, QA) with a task graph, background jobs, progress over WebSocket, and quota-aware parallelism.

## Phase 6: Full application context
Application Context Engine: route/page registry, feature and tool registry, database schema awareness, permission-filtered retrieval, codebase index with pgvector, re-index on change, separate scopes (conversation, user memory, project, app, team, task). Includes read-only connectors to the After-Sales app data.

## Phase 7: Automation
Playwright browser agent in a sandbox; Tauri desktop companion with approved folders, approval prompts for delete/send/pay/dangerous commands, action log, emergency stop, prompt-injection defences.

## Phase 8: Team and production
User invitations, team workspaces and shared projects, admin console, password reset by email, activity log UI, Alembic migrations, backups, security testing, deployment guide.
