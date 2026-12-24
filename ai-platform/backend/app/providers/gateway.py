"""Central AI gateway: provider discovery, free-model cache, routing, fallback, streaming."""
from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone
from typing import AsyncIterator

from sqlalchemy.orm import Session

from ..config import Settings
from .adapters import FREE_PROVIDERS, TransportFactory
from .base import ModelInfo, Provider, ProviderError
from .guard import ZeroSpendGuard
from .router import classify, rank

MODEL_CACHE_S = 600
MAX_ATTEMPTS = 4


class Gateway:
    def __init__(self, settings: Settings, transport: TransportFactory | None = None):
        self.s = settings
        self.providers: dict[str, Provider] = {cls.name: cls(settings, transport) for cls in FREE_PROVIDERS}
        self.guard = ZeroSpendGuard(settings, set(self.providers))
        self._models: dict[str, list[ModelInfo]] = {}
        self._fetched: dict[str, float] = {}
        self.status: dict[str, dict] = {n: {"state": "unknown", "error": None, "last_success": None}
                                        for n in self.providers}
        self._lock = asyncio.Lock()

    # -- discovery -----------------------------------------------------
    async def _refresh(self, name: str) -> None:
        p = self.providers[name]
        st = self.status[name]
        if not p.configured():
            self._models[name] = []
            st.update(state="not_configured", error=None)
            return
        try:
            models = await p.list_models()
            self._models[name] = [m for m in models if not self.guard.model_blocked(m.id)]
            st.update(state="connected" if self._models[name] else "no_free_models", error=None)
        except ProviderError as e:
            self._models[name] = []
            st.update(state="error" if e.kind != "unavailable" else "unreachable", error=e.message)
        self._fetched[name] = time.time()

    async def models(self, force: bool = False) -> list[ModelInfo]:
        async with self._lock:
            stale = [n for n in self.providers
                     if force or time.time() - self._fetched.get(n, 0) > MODEL_CACHE_S]
            if stale:
                await asyncio.gather(*(self._refresh(n) for n in stale))
        return [m for n in self.providers for m in self._models.get(n, [])]

    def free_index(self) -> dict[str, ModelInfo]:
        return {m.key: m for ms in self._models.values() for m in ms}

    # -- status --------------------------------------------------------
    async def provider_report(self, db: Session, force: bool = False) -> list[dict]:
        await self.models(force)
        out = []
        for name, p in self.providers.items():
            remote = None
            if p.configured() and self.status[name]["state"] == "connected":
                try:
                    remote = await p.remote_quota()
                except ProviderError as e:
                    remote = {"error": e.message}
            out.append({
                "name": name, "label": p.label, "kind": p.kind, **self.status[name],
                "models": [m.public() for m in self._models.get(name, [])],
                "usage": self.guard.usage(db, name), "remote_quota": remote,
                "quota_reset": p.quota_reset, "free_terms": p.free_terms,
                "payment_blocked": name in self.guard.payment_blocked,
            })
        return out

    # -- chat ----------------------------------------------------------
    async def candidates(self, db: Session, messages: list[dict], model_key: str | None) -> tuple[list[ModelInfo], dict]:
        all_models = await self.models()
        task = classify(messages)
        if model_key and model_key != "auto":
            idx = self.free_index()
            if model_key not in idx:
                raise ProviderError("blocked", "That model is not available as a free model right now")
            return [idx[model_key]], task
        remaining = {n: self.guard.usage(db, n)["day_remaining"] for n in self.providers}
        return rank(all_models, task, remaining), task

    async def stream(self, db: Session, user_id: int, messages: list[dict],
                     model_key: str | None) -> AsyncIterator[dict]:
        """Yields {"type": "meta"|"delta"|"notice"|"error"} events."""
        try:
            cands, task = await self.candidates(db, messages, model_key)
        except ProviderError as e:
            yield {"type": "error", "kind": e.kind, "message": e.message}
            return
        if not cands:
            yield {"type": "error", "kind": "no_models",
                   "message": "No free model is available. Add a free provider key in .env or start Ollama "
                              "with a model pulled (ollama pull llama3.2)."}
            return
        idx = self.free_index()
        tried: list[str] = []
        for m in cands[:MAX_ATTEMPTS]:
            try:
                self.guard.authorize(db, m, idx)
            except ProviderError as e:
                tried.append(f"{m.key}: {e.message}")
                continue
            started = False
            try:
                yield {"type": "meta", "provider": m.provider, "model": m.id, "label": m.label, "task": task}
                async for delta in self.providers[m.provider].stream_chat(m.id, messages):
                    started = True
                    yield {"type": "delta", "text": delta}
                self.guard.record(db, m, user_id, ok=True)
                self.status[m.provider].update(state="connected", error=None,
                                               last_success=datetime.now(timezone.utc).isoformat())
                return
            except ProviderError as e:
                self.guard.record(db, m, user_id, ok=False, err=e)
                self.status[m.provider]["error"] = e.message
                tried.append(f"{m.key}: {e.message}")
                if started or not e.retryable_elsewhere or (model_key and model_key != "auto"):
                    yield {"type": "error", "kind": e.kind, "message": e.message}
                    return
                yield {"type": "notice", "message": f"{m.label} unavailable ({e.kind}); trying another free model"}
        yield {"type": "error", "kind": "all_unavailable",
               "message": "Every free model is at its limit or unreachable. Wait for the quota reset or use a "
                          "local Ollama model. Tried: " + "; ".join(tried)}
