"""Adapters for the free providers. All of them speak the OpenAI chat-completions
format for streaming; each lists its own models and applies its own free filter.

Only the classes in FREE_PROVIDERS can ever be called. There is no paid adapter.
"""
from __future__ import annotations

import json
from typing import AsyncIterator, Callable

import httpx

from ..config import Settings
from .base import ModelInfo, Provider, ProviderError, infer_capabilities

TransportFactory = Callable[[], httpx.AsyncBaseTransport | None]


def _classify(status: int, body: str) -> ProviderError:
    low = body.lower()
    if status == 429:
        kind = "quota" if any(w in low for w in ("per day", "daily", "quota", "exhausted", "per-day")) else "rate_limit"
        return ProviderError(kind, f"Provider limit reached ({status})", status)
    if status == 402:
        # Payment required: the provider wants money. Never retry this provider.
        return ProviderError("blocked", "Provider asked for payment; request refused by zero-spend policy", status)
    if status in (401, 403) or (status == 400 and "api key" in low):
        return ProviderError("auth", "API key rejected or not allowed", status)
    if status in (400, 404, 422):
        return ProviderError("bad_request", f"Provider rejected the request: {body[:300]}", status)
    return ProviderError("provider_error", f"Provider error {status}", status)


class OpenAICompatProvider(Provider):
    base_url: str = ""
    extra_body: dict = {}

    def __init__(self, settings: Settings, transport: TransportFactory | None = None):
        self.s = settings
        self._transport = transport or (lambda: None)

    # -- helpers -------------------------------------------------------
    def headers(self) -> dict:
        return {}

    def client(self, timeout: float | None = None) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            transport=self._transport(), timeout=timeout or self.s.request_timeout_s, headers=self.headers()
        )

    async def _get_json(self, url: str) -> dict:
        try:
            async with self.client(20) as c:
                r = await c.get(url)
        except httpx.HTTPError as e:
            raise ProviderError("unavailable", f"Cannot reach {self.label}: {type(e).__name__}")
        if r.status_code >= 400:
            raise _classify(r.status_code, r.text)
        return r.json()

    def _model(self, mid: str, context: int | None, basis: str) -> ModelInfo:
        return ModelInfo(self.name, mid, mid.split("/")[-1], context, infer_capabilities(self.name, mid), basis)

    # -- streaming -----------------------------------------------------
    async def stream_chat(self, model: str, messages: list[dict]) -> AsyncIterator[str]:
        body = {"model": model, "messages": messages, "stream": True, **self.extra_body}
        try:
            async with self.client() as c:
                async with c.stream("POST", f"{self.base_url}/chat/completions", json=body) as r:
                    if r.status_code >= 400:
                        text = (await r.aread()).decode(errors="replace")
                        err = _classify(r.status_code, text)
                        ra = r.headers.get("retry-after")
                        if ra and ra.replace(".", "", 1).isdigit():
                            err.retry_after = float(ra)
                        raise err
                    async for line in r.aiter_lines():
                        if not line.startswith("data:"):
                            continue
                        data = line[5:].strip()
                        if data == "[DONE]":
                            return
                        try:
                            chunk = json.loads(data)
                        except json.JSONDecodeError:
                            continue
                        if "error" in chunk:
                            msg = str(chunk["error"].get("message", chunk["error"]))
                            raise ProviderError("provider_error", msg[:300])
                        for choice in chunk.get("choices") or []:
                            delta = (choice.get("delta") or {}).get("content")
                            if delta:
                                yield delta
        except httpx.HTTPError as e:
            raise ProviderError("unavailable", f"Connection to {self.label} failed: {type(e).__name__}")


class Ollama(OpenAICompatProvider):
    name, label, kind = "ollama", "Ollama (local)", "local"
    quota_reset = "never (local, no quota)"
    free_terms = "Runs on your own hardware. No account, no cost; model licences vary by model."

    @property
    def base_url(self) -> str:  # type: ignore[override]
        return self.s.ollama_url.rstrip("/") + "/v1"

    def configured(self) -> bool:
        return bool(self.s.ollama_url)

    async def list_models(self) -> list[ModelInfo]:
        data = await self._get_json(self.s.ollama_url.rstrip("/") + "/api/tags")
        out = []
        for m in data.get("models", []):
            if "embed" in m.get("name", ""):
                continue
            out.append(self._model(m["name"], None, "local model"))
        return out


class Gemini(OpenAICompatProvider):
    name, label = "gemini", "Google Gemini (free tier)"
    base_url = "https://generativelanguage.googleapis.com/v1beta/openai"
    quota_reset = "midnight Pacific time"
    free_terms = ("Free tier for Flash, Flash-Lite and Gemma models when the AI Studio project has no billing. "
                  "On the free tier Google may use prompts to improve its products.")

    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.s.gemini_api_key}"}

    def configured(self) -> bool:
        return bool(self.s.gemini_api_key)

    async def list_models(self) -> list[ModelInfo]:
        data = await self._get_json(f"{self.base_url}/models")
        out = []
        for m in data.get("data", []):
            mid = m["id"].removeprefix("models/")
            low = mid.lower()
            if ("gemini" in low and "flash" in low) or low.startswith("gemma"):
                out.append(self._model(mid, None, "Gemini free tier: Flash / Flash-Lite / Gemma"))
        return out


class Groq(OpenAICompatProvider):
    name, label = "groq", "Groq (free plan)"
    base_url = "https://api.groq.com/openai/v1"
    free_terms = "Free plan with per-model request and token limits; no card needed. Requests are refused, not billed, at the limit on the Free plan."

    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.s.groq_api_key}"}

    def configured(self) -> bool:
        return bool(self.s.groq_api_key)

    async def list_models(self) -> list[ModelInfo]:
        data = await self._get_json(f"{self.base_url}/models")
        return [
            self._model(m["id"], m.get("context_window"), "Groq free plan")
            for m in data.get("data", []) if m.get("active", True)
        ]


class OpenRouter(OpenAICompatProvider):
    name, label = "openrouter", "OpenRouter (:free models only)"
    base_url = "https://openrouter.ai/api/v1"
    # Never let OpenRouter swap in a different (possibly paid) model or endpoint.
    extra_body = {"provider": {"allow_fallbacks": False}}
    free_terms = ("Only models whose id ends in ':free' and whose listed prices are all zero. "
                  "20 requests/minute; 50/day without purchased credits. Some free hosts may log prompts.")

    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.s.openrouter_api_key}", "X-Title": "Personal AI Platform"}

    def configured(self) -> bool:
        return bool(self.s.openrouter_api_key)

    async def list_models(self) -> list[ModelInfo]:
        data = await self._get_json(f"{self.base_url}/models")
        out = []
        for m in data.get("data", []):
            mid = m.get("id", "")
            if not mid.endswith(":free"):
                continue
            prices = m.get("pricing") or {}
            try:
                if not prices or any(float(v) != 0 for v in prices.values() if v not in (None, "")):
                    continue
            except (TypeError, ValueError):
                continue
            out.append(self._model(mid, m.get("context_length"), "OpenRouter ':free' with zero price"))
        return out

    async def remote_quota(self) -> dict | None:
        data = (await self._get_json(f"{self.base_url}/key")).get("data", {})
        free = data.get("free_model_daily_requests") or {}
        return {"used_today": free.get("used"), "limit_today": free.get("limit"), "remaining_today": free.get("remaining")}


class Cloudflare(OpenAICompatProvider):
    name, label = "cloudflare", "Cloudflare Workers AI (free plan)"
    free_terms = "Workers Free plan: 10,000 neurons per day; further requests fail (not charged) until 00:00 UTC."

    @property
    def base_url(self) -> str:  # type: ignore[override]
        return f"https://api.cloudflare.com/client/v4/accounts/{self.s.cloudflare_account_id}/ai/v1"

    def headers(self) -> dict:
        return {"Authorization": f"Bearer {self.s.cloudflare_api_token}"}

    def configured(self) -> bool:
        return bool(self.s.cloudflare_account_id and self.s.cloudflare_api_token)

    async def list_models(self) -> list[ModelInfo]:
        url = (f"https://api.cloudflare.com/client/v4/accounts/{self.s.cloudflare_account_id}"
               "/ai/models/search?task=Text%20Generation&per_page=100")
        data = await self._get_json(url)
        out = []
        for m in data.get("result", []):
            ctx = next((int(p["value"]) for p in m.get("properties", [])
                        if p.get("property_id") == "context_window" and str(p.get("value", "")).isdigit()), None)
            out.append(self._model(m["name"], ctx, "Workers AI free daily allocation"))
        return out


FREE_PROVIDERS: tuple[type[OpenAICompatProvider], ...] = (Ollama, Gemini, Groq, OpenRouter, Cloudflare)
