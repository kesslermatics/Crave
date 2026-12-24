"""Calls to the language models: every text and JSON answer of Crave comes through here."""

import json
import re
from typing import Any

from openai import AsyncOpenAI

from app.config import get_settings


def client() -> AsyncOpenAI:
    return AsyncOpenAI(
        api_key=get_settings().openrouter_api_key_value,
        base_url="https://openrouter.ai/api/v1",
    )


# All text/JSON calls go through OpenRouter's Chat Completions API. The OpenAI Responses API
# (`responses.create/parse`) is only a beta translation layer on OpenRouter, and `responses.parse`
# sends a strict OpenAI JSON schema that Gemini rejects with 400 INVALID_ARGUMENT. Instead we use
# plain JSON mode, describe the expected shape in the prompt and validate with Pydantic ourselves.
MessageContent = str | list[dict[str, Any]]


async def complete_text(content: MessageContent, *, model: str | None = None, max_tokens: int | None = None, json_mode: bool = False,
                        effort: str | None = None) -> str:
    """Send one user message and return the assistant's text (raises ValueError if it is empty)."""
    options: dict[str, Any] = {}
    if effort is not None:
        options["extra_body"] = {"reasoning": {"effort": effort}}
    if max_tokens is not None:
        options["max_tokens"] = max_tokens
    if json_mode:
        options["response_format"] = {"type": "json_object"}
    response = await client().chat.completions.create(
        model=model or get_settings().model,
        messages=[{"role": "user", "content": content}],
        **options,
    )
    text = (response.choices[0].message.content or "").strip() if response.choices else ""
    if not text:
        raise ValueError("LLM returned an empty response")
    return text


def parse_json_text(text: str) -> Any:
    """Parse model JSON, tolerating Markdown code fences, stray text or a second object after the first one."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        start = cleaned.find("{")
        if start == -1:
            raise
        # Read exactly the first complete object; some models append another object or prose after it,
        # which made a first-"{"-to-last-"}" slice fail with "Extra data".
        value, _ = json.JSONDecoder().raw_decode(cleaned, start)
        return value


async def complete_json(content: MessageContent, *, model: str | None = None, max_tokens: int | None = None, effort: str | None = None) -> Any:
    return parse_json_text(await complete_text(content, model=model, max_tokens=max_tokens, json_mode=True, effort=effort))
