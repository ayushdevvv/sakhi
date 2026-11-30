"""Amazon Bedrock adapter for SakhiSarthi's six governed agents.

The adapter only returns structured recommendations. It has no database or
business-action tools; all consequential operations remain in FastAPI domain
services and require the existing human approval gates.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache
from typing import Any

from app.core.config import settings


class BedrockNotConfigured(RuntimeError):
    pass


class BedrockResponseError(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _client():
    if not settings.aws_bedrock_enabled or not settings.bedrock_model_id:
        raise BedrockNotConfigured("Configure AWS_BEDROCK_ENABLED=true and BEDROCK_MODEL_ID to enable Amazon Bedrock.")
    try:
        import boto3
        from botocore.config import Config
    except ImportError as exc:  # pragma: no cover - deployment dependency
        raise BedrockNotConfigured("Install boto3 to use Amazon Bedrock.") from exc
    # On EC2 this resolves the instance profile automatically. Never put AWS access
    # keys in the frontend or source tree.
    client_config = Config(
        connect_timeout=5,
        read_timeout=70,
        retries={"total_max_attempts": 1},
    )
    return boto3.client("bedrock-runtime", region_name=settings.aws_region, config=client_config)


def _extract_json(text: str) -> dict[str, Any]:
    candidate = text.strip()
    if candidate.startswith("```"):
        candidate = re.sub(r"^```(?:json)?\s*|\s*```$", "", candidate, flags=re.I | re.S).strip()
    try:
        parsed = json.loads(candidate)
    except json.JSONDecodeError:
        start, end = candidate.find("{"), candidate.rfind("}")
        if start < 0 or end <= start:
            raise BedrockResponseError("Bedrock did not return a JSON object.")
        parsed = json.loads(candidate[start:end + 1])
    if not isinstance(parsed, dict):
        raise BedrockResponseError("Bedrock response must be a JSON object.")
    return parsed


def converse_json(*, system: str, prompt: str, max_tokens: int = 900, temperature: float = 0.1) -> dict[str, Any]:
    client = _client()
    response = client.converse(
        modelId=settings.bedrock_model_id,
        system=[{"text": system}],
        messages=[{"role": "user", "content": [{"text": prompt[:18000]}]}],
        inferenceConfig={"maxTokens": max_tokens, "temperature": temperature, "topP": 0.9},
    )
    blocks = response.get("output", {}).get("message", {}).get("content", [])
    text = "\n".join(block.get("text", "") for block in blocks if block.get("text"))
    if not text:
        raise BedrockResponseError("Bedrock returned an empty response.")
    return _extract_json(text)


def analyze_image_json(*, image_bytes: bytes, content_type: str, system: str, prompt: str, max_tokens: int = 900) -> dict[str, Any]:
    """Vision review for suspected QC findings; never makes acceptance decisions."""
    media_type = content_type.split("/", 1)[-1].lower()
    if media_type == "jpg":
        media_type = "jpeg"
    if media_type not in {"jpeg", "png", "gif", "webp"}:
        raise ValueError("Bedrock image review supports JPEG, PNG, GIF and WebP evidence.")
    client = _client()
    response = client.converse(
        modelId=settings.bedrock_model_id,
        system=[{"text": system}],
        messages=[{"role": "user", "content": [
            {"text": prompt[:12000]},
            {"image": {"format": media_type, "source": {"bytes": image_bytes}}},
        ]}],
        inferenceConfig={"maxTokens": max_tokens, "temperature": 0.1, "topP": 0.9},
    )
    blocks = response.get("output", {}).get("message", {}).get("content", [])
    text = "\n".join(block.get("text", "") for block in blocks if block.get("text"))
    if not text:
        raise BedrockResponseError("Bedrock returned an empty image-review response.")
    return _extract_json(text)
