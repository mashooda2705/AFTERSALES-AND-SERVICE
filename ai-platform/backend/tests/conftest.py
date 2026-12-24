"""Test fixtures. Provider HTTP APIs are replaced by an in-process httpx transport that
speaks the real wire formats (model lists, SSE chunks, 429/402 errors), so the gateway,
guard and routing code run unmodified. Live providers are verified separately (README)."""
import json
import os

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.security import chat_limiter, login_limiter


class FakeProviders:
    def __init__(self):
        self.calls: list[tuple[str, str]] = []
        self.chat_status: dict[str, int] = {}   # host -> forced status code
        self.reply = "Hello from the model."

    def sse(self, text: str) -> bytes:
        out = ""
        for word in text.split(" "):
            out += "data: " + json.dumps({"choices": [{"delta": {"content": word + " "}}]}) + "\n\n"
        return (out + "data: [DONE]\n\n").encode()

    def handler(self, request: httpx.Request) -> httpx.Response:
        host, path = request.url.host, request.url.path
        self.calls.append((host, path))
        if path.endswith("/chat/completions"):
            body = json.loads(request.content)
            code = self.chat_status.get(host)
            if code:
                return httpx.Response(code, text='{"error":{"message":"limit"}}', headers={"retry-after": "5"})
            return httpx.Response(200, content=self.sse(self.reply + f" [{body['model']}]"),
                                  headers={"content-type": "text/event-stream"})
        if host == "ollama.test" and path == "/api/tags":
            return httpx.Response(200, json={"models": [{"name": "llama3.2:3b"}, {"name": "nomic-embed-text"}]})
        if host == "openrouter.ai" and path == "/api/v1/models":
            return httpx.Response(200, json={"data": [
                {"id": "meta-llama/llama-3.3-70b-instruct:free", "context_length": 65536,
                 "pricing": {"prompt": "0", "completion": "0", "request": "0"}},
                {"id": "openai/gpt-5", "pricing": {"prompt": "0.00001", "completion": "0.00003"}},
                {"id": "sneaky/model:free", "pricing": {"prompt": "0", "completion": "0.000002"}},
                {"id": "google/gemini-x-pro:free", "pricing": {"prompt": "0", "completion": "0"}},
            ]})
        if host == "openrouter.ai" and path == "/api/v1/key":
            return httpx.Response(200, json={"data": {"free_model_daily_requests": {"used": 3, "limit": 50, "remaining": 47}}})
        return httpx.Response(404, text="not found")


@pytest.fixture
def fake():
    return FakeProviders()


@pytest.fixture
def make_client(tmp_path, fake):
    clients = []

    def _make(**overrides) -> TestClient:
        login_limiter.hits.clear()
        chat_limiter.hits.clear()
        db_url = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{tmp_path}/t{len(clients)}.db"
        if os.environ.get("TEST_DATABASE_URL"):
            from sqlalchemy import create_engine
            from app.db import Base
            eng = create_engine(db_url)
            Base.metadata.drop_all(eng)
            eng.dispose()
        opts = {"secret_key": "test-secret-" + "x" * 32, "database_url": db_url,
                "ollama_url": "http://ollama.test", "openrouter_api_key": "or-key", **overrides}
        s = Settings(_env_file=None, **opts)
        app = create_app(s, transport=lambda: httpx.MockTransport(fake.handler))
        c = TestClient(app)
        c.__enter__()
        clients.append(c)
        return c

    yield _make
    for c in clients:
        c.__exit__(None, None, None)


@pytest.fixture
def client(make_client):
    return make_client()


def register(c: TestClient, email="owner@example.com", name="Owner", pw="correct horse battery"):
    r = c.post("/api/auth/register", json={"email": email, "name": name, "password": pw})
    assert r.status_code == 200, r.text
    return r.json()


def events(resp) -> list[dict]:
    return [json.loads(line[6:]) for line in resp.text.splitlines() if line.startswith("data: ")]
