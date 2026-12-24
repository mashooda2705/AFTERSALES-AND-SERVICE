"""Automatic model selection: classify the task, then rank free models for it."""
from __future__ import annotations

import re

from .base import ModelInfo, size_b

_CODE = re.compile(r"```|\b(code|function|bug|error|traceback|exception|python|javascript|typescript|sql|regex|"
                   r"compile|refactor|api|class|debug|script|html|css|react)\b", re.I)
_REASON = re.compile(r"\b(why|prove|derive|calculate|step by step|analy[sz]e|compare|plan|strategy|reason|"
                     r"explain|solve|math|equation|optimi[sz]e|evaluate|trade-?off)\b|\d+\s*[-+*/^]\s*\d+", re.I)


def classify(messages: list[dict]) -> dict:
    last = next((m["content"] for m in reversed(messages) if m["role"] == "user"), "")
    total_chars = sum(len(m["content"]) for m in messages)
    needs = set()
    if _CODE.search(last):
        needs.add("code")
    if _REASON.search(last) or len(last) > 1200:
        needs.add("reasoning")
    if not needs and len(last) < 200:
        needs.add("fast")
    return {"needs": sorted(needs), "approx_tokens": total_chars // 4}


def rank(models: list[ModelInfo], task: dict, remaining: dict[str, int]) -> list[ModelInfo]:
    needs = set(task["needs"])
    tokens = task["approx_tokens"]

    def score(m: ModelInfo) -> float:
        s = 0.0
        s += 3 * len(needs & m.capabilities)
        if "large" in m.capabilities and needs & {"reasoning", "code"}:
            s += 2
        if "fast" in needs and "fast" in m.capabilities:
            s += 1.5
        b = size_b(m.id)
        s += min(b, 120) / 60  # bigger models answer better, mildly
        if m.context and tokens > m.context * 0.8:
            s -= 100  # will not fit
        left = remaining.get(m.provider, 0)
        if left <= 0:
            s -= 50
        elif left < 5:
            s -= 2
        if m.provider == "ollama":
            s -= 0.5  # local is the reliable fallback, cloud free models are usually larger
        return s

    return sorted(models, key=score, reverse=True)
