"""Zero-spend guard: the single place that decides whether a request may be sent.

Every request passes `ZeroSpendGuard.authorize()` immediately before it leaves the
server. It refuses when:
  * the provider is not one of the built-in free adapters,
  * the model is not in that provider's current *free* model list,
  * the model name matches a blocked pattern (pro/ultra/image/video/...),
  * the provider previously answered "payment required",
  * the local per-minute or per-day cap is reached, or the provider is cooling down.
Nothing here ever upgrades, buys, or switches to a paid route.
"""
from __future__ import annotations

import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import Settings
from ..db import ProviderCall
from .base import ModelInfo, ProviderError

_PACIFIC = ZoneInfo("America/Los_Angeles")


def day_start_utc(provider: str, now: datetime | None = None) -> datetime:
    """Start of the provider's quota day, as naive UTC (Gemini resets at Pacific midnight)."""
    now = now or datetime.now(timezone.utc)
    if provider == "gemini":
        local = now.astimezone(_PACIFIC).replace(hour=0, minute=0, second=0, microsecond=0)
        return local.astimezone(timezone.utc).replace(tzinfo=None)
    return now.replace(hour=0, minute=0, second=0, microsecond=0, tzinfo=None)


class ZeroSpendGuard:
    def __init__(self, settings: Settings, allowed_providers: set[str]):
        self.s = settings
        self.allowed = allowed_providers
        self.blocked_words = [w.strip().lower() for w in settings.blocked_model_patterns.split(",") if w.strip()]
        self.cooldown_until: dict[str, float] = {}
        self.payment_blocked: set[str] = set()

    def limits(self, provider: str) -> tuple[int, int]:
        return getattr(self.s, f"{provider}_rpm"), getattr(self.s, f"{provider}_rpd")

    def model_blocked(self, model_id: str) -> bool:
        low = model_id.lower()
        parts = set(low.replace("/", "-").replace(":", "-").replace(".", "-").replace("_", "-").split("-"))
        return any(w in parts for w in self.blocked_words)

    def usage(self, db: Session, provider: str) -> dict:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        minute = db.scalar(select(func.count()).where(
            ProviderCall.provider == provider, ProviderCall.created_at >= now - timedelta(seconds=60)))
        day = db.scalar(select(func.count()).where(
            ProviderCall.provider == provider, ProviderCall.created_at >= day_start_utc(provider)))
        rpm, rpd = self.limits(provider)
        cool = max(0.0, self.cooldown_until.get(provider, 0) - time.time())
        return {"minute_used": minute or 0, "minute_cap": rpm, "day_used": day or 0, "day_cap": rpd,
                "day_remaining": max(0, rpd - (day or 0)), "cooldown_s": round(cool)}

    def authorize(self, db: Session, model: ModelInfo, free_models: dict[str, ModelInfo]) -> None:
        p = model.provider
        if p not in self.allowed:
            raise ProviderError("blocked", f"Provider '{p}' is not on the free-provider allowlist")
        if p in self.payment_blocked:
            raise ProviderError("blocked", f"{p} asked for payment earlier; it stays off until restart and review")
        if model.key not in free_models:
            raise ProviderError("blocked", f"Model {model.key} is not in the provider's current free list")
        if p == "openrouter" and not model.id.endswith(":free"):
            raise ProviderError("blocked", "OpenRouter model is not a :free variant")
        if self.model_blocked(model.id):
            raise ProviderError("blocked", f"Model {model.id} matches a blocked (possibly paid) pattern")
        u = self.usage(db, p)
        if u["cooldown_s"] > 0:
            raise ProviderError("rate_limit", f"{p} is cooling down for {u['cooldown_s']} s")
        if u["minute_used"] >= u["minute_cap"]:
            raise ProviderError("rate_limit", f"{p} per-minute cap reached")
        if u["day_used"] >= u["day_cap"]:
            raise ProviderError("quota", f"{p} daily free cap reached; resets at the provider's day boundary")

    def record(self, db: Session, model: ModelInfo, user_id: int | None, ok: bool,
               err: ProviderError | None = None) -> None:
        db.add(ProviderCall(provider=model.provider, model=model.id, user_id=user_id, ok=ok,
                            status_code=err.status if err else 200, error=err.message if err else None))
        db.commit()
        if err is None:
            return
        if err.kind == "blocked" and err.status == 402:
            self.payment_blocked.add(model.provider)
        elif err.kind == "rate_limit":
            self.cooldown_until[model.provider] = time.time() + (err.retry_after or 30)
        elif err.kind == "quota":
            self.cooldown_until[model.provider] = time.time() + 3600
