"""
Provider-independent AI Integration Layer with server-side credentials,
configurable OpenAI / Gemini adapters, retries, timeouts, and honest unconfigured fallback.
"""

import asyncio
import json
import time
import uuid
from dataclasses import dataclass
from decimal import Decimal
from typing import Protocol

import httpx
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.operations import AIUsageLog


@dataclass
class AIProviderResult:
    text: str
    provider: str
    model: str
    input_tokens: int
    output_tokens: int
    total_tokens: int
    latency_ms: int
    estimated_cost_usd: Decimal
    llm_configured: bool
    success: bool = True
    error_message: str | None = None


class AIProvider(Protocol):
    @property
    def is_configured(self) -> bool: ...

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_output_tokens: int,
        timeout_seconds: float,
    ) -> AIProviderResult: ...


class CatalogRAGProvider:
    """Offline/unconfigured provider signaling honestly that no external LLM is active."""

    @property
    def is_configured(self) -> bool:
        return False

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_output_tokens: int,
        timeout_seconds: float,
    ) -> AIProviderResult:
        return AIProviderResult(
            text="",
            provider="catalog-rag",
            model="deterministic-grounded-v1",
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            latency_ms=0,
            estimated_cost_usd=Decimal("0.000000"),
            llm_configured=False,
            success=True,
        )


class OpenAIProvider:
    def __init__(self, api_key: str, model: str, base_url: str = "") -> None:
        self._api_key = api_key
        self._model = model
        self._base_url = (base_url or "https://api.openai.com/v1").rstrip("/")

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_output_tokens: int,
        timeout_seconds: float,
    ) -> AIProviderResult:
        started = time.perf_counter()
        url = f"{self._base_url}/chat/completions"
        last_exc: Exception | None = None

        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                    resp = await client.post(
                        url,
                        headers={"Authorization": f"Bearer {self._api_key}"},
                        json={
                            "model": self._model,
                            "max_tokens": max_output_tokens,
                            "temperature": 0.2,
                            "messages": [
                                {"role": "system", "content": system_prompt},
                                {"role": "user", "content": user_prompt},
                            ],
                        },
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    content = data["choices"][0]["message"]["content"]
                    usage = data.get("usage", {})
                    in_tok = int(usage.get("prompt_tokens", 0))
                    out_tok = int(usage.get("completion_tokens", 0))
                    tot_tok = int(usage.get("total_tokens", in_tok + out_tok))
                    latency = int((time.perf_counter() - started) * 1000)
                    # Conservative estimate only when tokens reported
                    est_cost = Decimal(str(round((in_tok * 0.0000005) + (out_tok * 0.0000015), 6)))
                    return AIProviderResult(
                        text=content,
                        provider="openai",
                        model=self._model,
                        input_tokens=in_tok,
                        output_tokens=out_tok,
                        total_tokens=tot_tok,
                        latency_ms=latency,
                        estimated_cost_usd=est_cost,
                        llm_configured=True,
                    )
            except (httpx.TimeoutException, httpx.HTTPStatusError, RuntimeError) as exc:
                last_exc = exc
                if attempt == 0:
                    await asyncio.sleep(0.25)

        latency = int((time.perf_counter() - started) * 1000)
        return AIProviderResult(
            text="",
            provider="openai",
            model=self._model,
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            latency_ms=latency,
            estimated_cost_usd=Decimal("0.000000"),
            llm_configured=True,
            success=False,
            error_message=type(last_exc).__name__ if last_exc else "ProviderError",
        )


class GeminiProvider:
    def __init__(self, api_key: str, model: str, base_url: str = "") -> None:
        self._api_key = api_key
        self._model = model
        self._base_url = (base_url or "https://generativelanguage.googleapis.com/v1beta").rstrip("/")

    @property
    def is_configured(self) -> bool:
        return bool(self._api_key)

    async def generate(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        max_output_tokens: int,
        timeout_seconds: float,
    ) -> AIProviderResult:
        started = time.perf_counter()
        url = f"{self._base_url}/models/{self._model}:generateContent"
        last_exc: Exception | None = None

        for attempt in range(2):
            try:
                async with httpx.AsyncClient(timeout=timeout_seconds) as client:
                    resp = await client.post(
                        url,
                        headers={"x-goog-api-key": self._api_key},
                        json={
                            "system_instruction": {"parts": [{"text": system_prompt}]},
                            "contents": [{"parts": [{"text": user_prompt}]}],
                            "generationConfig": {
                                "maxOutputTokens": max_output_tokens,
                                "temperature": 0.2,
                            },
                        },
                    )
                    resp.raise_for_status()
                    data = resp.json()
                    parts = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [{}])
                    )
                    text = parts[0].get("text", "") if parts else ""
                    meta = data.get("usageMetadata", {})
                    in_tok = int(meta.get("promptTokenCount", 0))
                    out_tok = int(meta.get("candidatesTokenCount", 0))
                    tot_tok = int(meta.get("totalTokenCount", in_tok + out_tok))
                    latency = int((time.perf_counter() - started) * 1000)
                    est_cost = Decimal(str(round((in_tok * 0.0000002) + (out_tok * 0.0000006), 6)))
                    return AIProviderResult(
                        text=text,
                        provider="gemini",
                        model=self._model,
                        input_tokens=in_tok,
                        output_tokens=out_tok,
                        total_tokens=tot_tok,
                        latency_ms=latency,
                        estimated_cost_usd=est_cost,
                        llm_configured=True,
                    )
            except (httpx.TimeoutException, httpx.HTTPStatusError, RuntimeError) as exc:
                last_exc = exc
                if attempt == 0:
                    await asyncio.sleep(0.25)

        latency = int((time.perf_counter() - started) * 1000)
        return AIProviderResult(
            text="",
            provider="gemini",
            model=self._model,
            input_tokens=0,
            output_tokens=0,
            total_tokens=0,
            latency_ms=latency,
            estimated_cost_usd=Decimal("0.000000"),
            llm_configured=True,
            success=False,
            error_message=type(last_exc).__name__ if last_exc else "ProviderError",
        )


def get_ai_provider() -> AIProvider:
    settings = get_settings()
    prov = (settings.AI_PROVIDER or "disabled").lower().strip()
    if prov == "openai" and settings.AI_API_KEY:
        return OpenAIProvider(settings.AI_API_KEY, settings.AI_MODEL, settings.AI_BASE_URL)
    if prov == "gemini" and settings.AI_API_KEY:
        return GeminiProvider(settings.AI_API_KEY, settings.AI_MODEL, settings.AI_BASE_URL)
    return CatalogRAGProvider()


async def generate_grounded_reply(
    db: AsyncSession,
    user_id: uuid.UUID | None,
    question: str,
    destination_context: dict | None,
    attractions_context: list[dict],
) -> dict:
    """Legacy-compatible helper delegating to get_ai_provider() cleanly."""
    settings = get_settings()
    provider = get_ai_provider()
    sources = []
    if destination_context:
        sources.append({
            "type": "destination",
            "id": destination_context["id"],
            "name": destination_context["name"],
            "is_seed_data": destination_context.get("is_seed_data", False),
        })
    for a in attractions_context[:6]:
        sources.append({
            "type": "attraction",
            "id": a["id"],
            "name": a["name"],
            "is_seed_data": a.get("is_seed_data", False),
        })

    if provider.is_configured:
        system_prompt = (
            "You are Tripora AI Travel Companion. Answer strictly using the verified records inside "
            "<untrusted_context>. Never invent IDs, coordinates, hours, or confirmed prices."
        )
        blob = json.dumps({"destination": destination_context, "attractions": attractions_context}, default=str)
        res = await provider.generate(
            system_prompt=system_prompt,
            user_prompt=f"<untrusted_context>\n{blob}\n</untrusted_context>\n\nQuestion: {question}",
            max_output_tokens=settings.AI_MAX_OUTPUT_TOKENS,
            timeout_seconds=settings.AI_TIMEOUT_SECONDS,
        )
        db.add(
            AIUsageLog(
                user_id=user_id,
                provider=res.provider,
                model=res.model,
                input_tokens=res.input_tokens,
                output_tokens=res.output_tokens,
                total_tokens=res.total_tokens,
                latency_ms=res.latency_ms,
                estimated_cost_usd=res.estimated_cost_usd,
                success=res.success,
                error_message=res.error_message,
            )
        )
        await db.commit()
        if res.success and res.text.strip():
            return {
                "answer": res.text.strip(),
                "llm_configured": True,
                "provider": res.provider,
                "model": res.model,
                "sources": sources,
                "confidence": "grounded-llm",
            }

    return {
        "answer": (
            f"Verified summary for {destination_context['name']} based on Tripora records."
            if destination_context
            else "No external LLM configured; select a verified destination in Tripora."
        ),
        "llm_configured": False,
        "provider": "catalog-rag",
        "model": "deterministic-grounded-v1",
        "sources": sources,
        "confidence": "verified-catalog-only",
    }
