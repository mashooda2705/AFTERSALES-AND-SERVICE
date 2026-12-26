# Personal AI Platform

A private, multi-user AI chat platform that uses **only free AI**: local models through Ollama and the free tiers of Google Gemini, Groq, OpenRouter (`:free` models) and Cloudflare Workers AI. A central zero-spend guard makes sure no request can cost money.

This folder is separate from the After-Sales app in the rest of the repository; nothing in the After-Sales app was changed.

- Status and plan: [docs/ROADMAP.md](docs/ROADMAP.md)
- Providers, quotas and zero-spend rules: [docs/PROVIDERS.md](docs/PROVIDERS.md)
- Architecture: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)

## Run it on your computer (Windows, macOS or Linux)

You need **Python 3.12+** and **Node.js 20+**.

### 1. Get at least one free model
- **Local (recommended, private):** install Ollama from ollama.com, then in a terminal run `ollama pull llama3.2` (about 2 GB). For coding also try `ollama pull qwen2.5-coder:7b`.
- **Cloud free tier (optional):** create a key at aistudio.google.com (Get API key) in a project **without billing**. Groq (console.groq.com), OpenRouter (openrouter.ai) and Cloudflare (dash.cloudflare.com, Workers AI) are optional extras.

### 2. Backend
```bash
cd ai-platform/backend
python -m venv .venv
# Windows: .venv\Scripts\activate     macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env        # Windows: copy .env.example .env
```
Open `.env`, set `SECRET_KEY` to a long random value (`python -c "import secrets;print(secrets.token_urlsafe(48))"`) and paste any free keys. Then:
```bash
uvicorn app.main:app --port 8000
```

### 3. Frontend
In a second terminal:
```bash
cd ai-platform/frontend
npm install
npm run dev
```
Open http://localhost:5173. The first account you create becomes the **owner**. After that, sign-up is closed unless you set `REGISTRATION=open`.

### One-port option
Run `npm run build` in `frontend/`; the backend then serves the app itself at http://localhost:8000.

### Docker (PostgreSQL)
With Docker Desktop: create `backend/.env` as above, then `docker compose up --build` in `ai-platform/`, and open http://localhost:8000. It listens on your computer only. Ollama on the same computer is reached at `host.docker.internal:11434`.

## Tests
```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest
cd frontend && npm test && npm run build
```
Provider tests use an in-process stand-in that speaks each provider's real wire format (model lists, streamed chunks, 429 and 402 errors). Set `TEST_DATABASE_URL=postgresql+psycopg://...` to run the same tests on PostgreSQL.

## Security notes
- Provider keys stay in `backend/.env` on the server and are never sent to the browser. `.env` is git-ignored.
- Passwords are hashed with scrypt; sessions are httpOnly cookies; sign-in and chat are rate-limited.
- Conversations are private to their owner; every query is filtered by user.
- Before putting this on the internet, set `COOKIE_SECURE=true`, serve it over HTTPS, and keep sign-up closed.
- On Gemini's free tier, Google may use what you send to improve its products. Use a local model for private company data.
