import json
import httpx
from app.core.config import settings


class BhashiniNotConfigured(RuntimeError):
    pass


async def translate_text(text: str, source_language: str, target_language: str) -> str:
    if not settings.bhashini_inference_key or not settings.bhashini_pipeline_config:
        raise BhashiniNotConfigured(
            "Configure BHASHINI_INFERENCE_KEY and BHASHINI_PIPELINE_CONFIG after completing official pipeline discovery and configuration."
        )
    try:
        pipeline = json.loads(settings.bhashini_pipeline_config)
    except json.JSONDecodeError as exc:
        raise BhashiniNotConfigured("BHASHINI_PIPELINE_CONFIG must contain the provider-issued pipeline compute configuration JSON.") from exc
    payload = dict(pipeline)
    payload["pipelineTasks"] = [
        {
            "taskType": "translation",
            "config": {"language": {"sourceLanguage": source_language, "targetLanguage": target_language}},
        }
    ]
    payload["inputData"] = {"input": [{"source": text[:5000]}]}
    headers = {"Authorization": settings.bhashini_inference_key, "Content-Type": "application/json"}
    async with httpx.AsyncClient(timeout=45) as client:
        response = await client.post(settings.bhashini_compute_url, headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()
    try:
        return data["pipelineResponse"][0]["output"][0]["target"]
    except (KeyError, IndexError, TypeError) as exc:
        raise RuntimeError("Unexpected BHASHINI response format") from exc
