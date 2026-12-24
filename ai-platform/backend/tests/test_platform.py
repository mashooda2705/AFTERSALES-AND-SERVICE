from fastapi.testclient import TestClient

from app.providers.router import classify
from tests.conftest import events, register


def new_conv(c: TestClient) -> int:
    return c.post("/api/conversations").json()["id"]


# ---------------- auth & privacy ----------------

def test_first_user_is_owner_and_signup_then_closes(client):
    assert client.get("/api/auth/status").json() == {"has_users": False, "registration_open": True}
    u = register(client)
    assert u["role"] == "owner"
    assert client.get("/api/auth/me").json()["email"] == "owner@example.com"
    r = client.post("/api/auth/register", json={"email": "b@example.com", "name": "B", "password": "x" * 12})
    assert r.status_code == 403


def test_login_logout_and_bad_password(client):
    register(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    assert client.post("/api/auth/login", json={"email": "owner@example.com", "password": "wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": "OWNER@example.com", "password": "correct horse battery"}).status_code == 200


def test_short_password_rejected(client):
    r = client.post("/api/auth/register", json={"email": "a@example.com", "name": "A", "password": "short"})
    assert r.status_code == 422


def test_conversations_are_private(make_client):
    c = make_client(registration="open")
    register(c, "a@example.com")
    cid = new_conv(c)
    c.post("/api/auth/logout")
    register(c, "b@example.com")
    assert c.get(f"/api/conversations/{cid}").status_code == 404
    assert c.delete(f"/api/conversations/{cid}").status_code == 404
    assert c.get("/api/conversations").json() == []


# ---------------- chat & streaming ----------------

def test_chat_streams_and_saves(client, fake):
    register(client)
    cid = new_conv(client)
    r = client.post("/api/chat", json={"conversation_id": cid, "content": "hi", "model": "ollama:llama3.2:3b"})
    ev = events(r)
    assert ev[0]["type"] == "meta" and ev[0]["provider"] == "ollama"
    text = "".join(e["text"] for e in ev if e["type"] == "delta")
    assert "Hello from the model." in text
    assert ev[-1]["type"] == "done" and ev[-1]["status"] == "complete"
    conv = client.get(f"/api/conversations/{cid}").json()
    assert conv["title"] == "hi"
    assert [m["role"] for m in conv["messages"]] == ["user", "assistant"]
    assert conv["messages"][1]["model"] == "llama3.2:3b"


def test_regenerate_replaces_last_answer(client):
    register(client)
    cid = new_conv(client)
    client.post("/api/chat", json={"conversation_id": cid, "content": "hi", "model": "ollama:llama3.2:3b"})
    client.post("/api/chat", json={"conversation_id": cid, "regenerate": True, "model": "ollama:llama3.2:3b"})
    msgs = client.get(f"/api/conversations/{cid}").json()["messages"]
    assert [m["role"] for m in msgs] == ["user", "assistant"]


def test_rename_archive_search_delete(client):
    register(client)
    cid = new_conv(client)
    client.post("/api/chat", json={"conversation_id": cid, "content": "warranty claims question", "model": "auto"})
    assert client.patch(f"/api/conversations/{cid}", json={"title": "Claims"}).json()["title"] == "Claims"
    assert len(client.get("/api/conversations", params={"q": "warranty"}).json()) == 1
    assert client.get("/api/conversations", params={"q": "nothing-like-this"}).json() == []
    client.patch(f"/api/conversations/{cid}", json={"archived": True})
    assert client.get("/api/conversations").json() == []
    assert len(client.get("/api/conversations", params={"archived": True}).json()) == 1
    assert client.delete(f"/api/conversations/{cid}").status_code == 200
    assert client.get(f"/api/conversations/{cid}").status_code == 404


def test_viewer_cannot_chat(make_client):
    c = make_client(registration="open")
    register(c)
    from app.db import User, session_factory
    db = session_factory()()
    u = db.query(User).first()
    u.role = "viewer"
    db.commit()
    cid = new_conv(c)
    assert c.post("/api/chat", json={"conversation_id": cid, "content": "hi"}).status_code == 403


# ---------------- zero-spend guard ----------------

def test_only_free_models_are_listed(client):
    register(client)
    keys = {m["key"] for m in client.get("/api/models").json()}
    assert "openrouter:meta-llama/llama-3.3-70b-instruct:free" in keys
    assert "openrouter:openai/gpt-5" not in keys            # paid
    assert "openrouter:sneaky/model:free" not in keys        # ':free' name but non-zero price
    assert "openrouter:google/gemini-x-pro:free" not in keys  # blocked 'pro' pattern
    assert "ollama:nomic-embed-text" not in keys             # embedding model, not chat
    assert not any(k.startswith(("gemini:", "groq:", "cloudflare:")) for k in keys)  # no keys configured


def test_paid_model_cannot_be_requested(client, fake):
    register(client)
    cid = new_conv(client)
    ev = events(client.post("/api/chat", json={"conversation_id": cid, "content": "hi", "model": "openrouter:openai/gpt-5"}))
    assert ev[0]["type"] == "error" and ev[0]["kind"] == "blocked"
    assert not any(p.endswith("/chat/completions") for _, p in fake.calls)


def test_rate_limit_falls_back_to_another_free_model(client, fake):
    register(client)
    cid = new_conv(client)
    fake.chat_status["openrouter.ai"] = 429
    ev = events(client.post("/api/chat", json={"conversation_id": cid, "content": "Explain step by step why the sky is blue", "model": "auto"}))
    metas = [e for e in ev if e["type"] == "meta"]
    assert metas[0]["provider"] == "openrouter" and metas[-1]["provider"] == "ollama"
    assert any(e["type"] == "notice" for e in ev)
    assert ev[-1]["status"] == "complete"
    rep = {p["name"]: p for p in client.get("/api/providers").json()}
    assert rep["openrouter"]["usage"]["cooldown_s"] > 0


def test_payment_required_disables_provider(client, fake):
    register(client)
    cid = new_conv(client)
    fake.chat_status["openrouter.ai"] = 402
    ev = events(client.post("/api/chat", json={"conversation_id": cid, "content": "compare two plans", "model": "auto"}))
    assert ev[-2]["type"] == "error" and ev[-2]["kind"] == "blocked"
    fake.chat_status.clear()
    fake.calls.clear()
    ev = events(client.post("/api/chat", json={"conversation_id": cid, "content": "compare again",
                                                "model": "openrouter:meta-llama/llama-3.3-70b-instruct:free"}))
    assert ev[0]["type"] == "error"
    assert not any(h == "openrouter.ai" and p.endswith("/chat/completions") for h, p in fake.calls)
    rep = {p["name"]: p for p in client.get("/api/providers").json()}
    assert rep["openrouter"]["payment_blocked"] is True


def test_daily_cap_is_enforced_locally(make_client, fake):
    c = make_client(openrouter_rpd=1, ollama_rpd=1)
    register(c)
    cid = new_conv(c)
    m = "openrouter:meta-llama/llama-3.3-70b-instruct:free"
    assert events(c.post("/api/chat", json={"conversation_id": cid, "content": "one", "model": m}))[-1]["status"] == "complete"
    ev = events(c.post("/api/chat", json={"conversation_id": cid, "content": "two", "model": m}))
    assert ev[0]["type"] == "error" and ev[0]["kind"] == "all_unavailable"
    assert "daily free cap" in ev[0]["message"]


def test_all_providers_unavailable_explains_wait_or_local(make_client, fake):
    c = make_client()
    register(c)
    cid = new_conv(c)
    fake.chat_status.update({"openrouter.ai": 429, "ollama.test": 503})
    ev = events(c.post("/api/chat", json={"conversation_id": cid, "content": "hello", "model": "auto"}))
    err = [e for e in ev if e["type"] == "error"][-1]
    assert err["kind"] == "all_unavailable" and "local Ollama" in err["message"]


def test_provider_report_is_honest(client):
    register(client)
    rep = {p["name"]: p for p in client.get("/api/providers").json()}
    assert rep["gemini"]["state"] == "not_configured" and rep["gemini"]["models"] == []
    assert rep["ollama"]["state"] == "connected"
    assert rep["openrouter"]["remote_quota"]["remaining_today"] == 47


def test_unreachable_provider_is_reported(make_client, fake):
    c = make_client(ollama_url="http://nothing-listens.invalid")
    register(c)
    rep = {p["name"]: p for p in c.get("/api/providers").json()}
    assert rep["ollama"]["state"] in ("unreachable", "error") and rep["ollama"]["models"] == []


# ---------------- routing ----------------

def test_classifier():
    assert "code" in classify([{"role": "user", "content": "Fix this python traceback"}])["needs"]
    assert "reasoning" in classify([{"role": "user", "content": "Compare these two strategies"}])["needs"]
    assert classify([{"role": "user", "content": "hi"}])["needs"] == ["fast"]


def test_invalid_key_reported_as_auth_error():
    from app.providers.adapters import _classify
    assert _classify(400, '{"error":{"message":"Please pass a valid API key"}}').kind == "auth"
    assert _classify(402, "payment required").kind == "blocked"
    assert _classify(429, "Quota exceeded per day").kind == "quota"
    assert _classify(429, "slow down").kind == "rate_limit"
