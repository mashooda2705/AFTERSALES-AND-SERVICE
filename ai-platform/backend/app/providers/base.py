"""Shared types for the provider gateway."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import AsyncIterator, Literal

ErrorKind = Literal["rate_limit", "quota", "auth", "unavailable", "blocked", "bad_request", "provider_error"]


class ProviderError(Exception):
    def __init__(self, kind: ErrorKind, message: str, status: int | None = None, retry_after: float | None = None):
        super().__init__(message)
        self.kind, self.message, self.status, self.retry_after = kind, message, status, retry_after

    @property
    def retryable_elsewhere(self) -> bool:
        return self.kind in ("rate_limit", "quota", "unavailable", "provider_error")


@dataclass
class ModelInfo:
    provider: str
    id: str
    label: str
    context: int | None = None
    capabilities: set[str] = field(default_factory=set)
    free_basis: str = ""  # why this model is considered free

    @property
    def key(self) -> str:
        return f"{self.provider}:{self.id}"

    def public(self) -> dict:
        return {
            "key": self.key, "provider": self.provider, "id": self.id, "label": self.label,
            "context": self.context, "capabilities": sorted(self.capabilities), "free_basis": self.free_basis,
        }


_HINTS = {
    "vision": ("vision", "-vl", "vl-", "llava", "gemini", "gemma3", "gemma-3", "gemma4", "gemma-4", "llama-4", "pixtral", "moondream"),
    "code": ("coder", "code", "devstral", "qwen3", "gpt-oss", "deepseek", "kimi", "glm"),
    "reasoning": ("r1", "reason", "think", "qwq", "gpt-oss", "deepseek", "magistral", "qwen3", "gemini", "kimi", "glm"),
    "fast": ("flash", "lite", "mini", "instant", "small", "nano"),
}


def size_b(model_id: str) -> float:
    """Parameter count in billions parsed from the name, 0 when unknown."""
    m = re.findall(r"(\d+(?:\.\d+)?)b\b", model_id.lower())
    return max((float(x) for x in m), default=0.0)


def infer_capabilities(provider: str, model_id: str) -> set[str]:
    low = model_id.lower()
    caps = {"chat"}
    for cap, words in _HINTS.items():
        if any(w in low for w in words):
            caps.add(cap)
    b = size_b(low)
    if provider == "groq" or (0 < b <= 20):
        caps.add("fast")
    if b >= 60 or "gpt-oss-120b" in low:
        caps.add("large")
    return caps


class Provider:
    """Interface every free provider adapter implements."""

    name: str = ""
    label: str = ""
    kind: Literal["cloud", "local"] = "cloud"
    quota_reset: str = "00:00 UTC"
    free_terms: str = ""

    def configured(self) -> bool:
        raise NotImplementedError

    async def list_models(self) -> list[ModelInfo]:
        raise NotImplementedError

    def stream_chat(self, model: str, messages: list[dict]) -> AsyncIterator[str]:
        raise NotImplementedError

    async def remote_quota(self) -> dict | None:
        """Quota as reported by the provider itself, when it offers an endpoint."""
        return None
