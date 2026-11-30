"""AWS-native speech services for SakhiSarthi.

Audio input is stored in a private S3 bucket and transcribed by Amazon
Transcribe. Supported Hindi, Kannada and Indian-English inputs are exposed as
reviewable text; nothing is posted to production records automatically.
Amazon Polly provides spoken statements for Hindi and Indian English. Polly
currently has no Kannada voice, so Kannada output remains visible as text.
"""
from __future__ import annotations

import hashlib
import json
from typing import Any

from app.core.config import settings
from app.integrations.storage import read_private_object, storage_object_uri, store_private_object


class VoiceServiceNotConfigured(RuntimeError):
    pass


class VoiceJobNotFound(RuntimeError):
    pass


class VoiceLanguageNotSupported(ValueError):
    pass


LANGUAGE_CODES = {"hi-IN", "kn-IN", "en-IN"}
MEDIA_TYPES = {
    "audio/webm": "webm",
    "audio/ogg": "ogg",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/mpeg": "mp3",
    "audio/mp3": "mp3",
    "audio/mp4": "mp4",
    "audio/x-m4a": "m4a",
    "audio/flac": "flac",
}


def _client(service: str):
    import boto3
    return boto3.client(service, region_name=settings.aws_region)


def start_transcription(*, group_id: str, audio: bytes, content_type: str, language_code: str) -> dict[str, str]:
    if not settings.aws_transcribe_enabled or not settings.aws_s3_bucket or not settings.aws_transcribe_role_arn:
        raise VoiceServiceNotConfigured(
            "Amazon Transcribe is not configured. Enable AWS_TRANSCRIBE_ENABLED and provide the private S3 bucket and Transcribe access role."
        )
    if language_code not in LANGUAGE_CODES:
        raise VoiceLanguageNotSupported("Choose Hindi (hi-IN), Kannada (kn-IN), or Indian English (en-IN).")
    media_format = MEDIA_TYPES.get(content_type.split(";", 1)[0].strip().lower())
    if not media_format:
        raise VoiceLanguageNotSupported("Use a WebM, Ogg, WAV, MP3, MP4, M4A or FLAC audio recording.")
    # Do not expose tenant identifiers in S3 object keys or Transcribe job names.
    safe_group = hashlib.sha256(group_id.encode("utf-8")).hexdigest()[:16]
    import secrets
    job_name = f"ss-{safe_group}-{secrets.token_hex(10)}"
    key = f"voice-input/{safe_group}/{job_name}.{media_format}"
    store_private_object(key=key, content=audio, content_type=content_type.split(";", 1)[0])
    output_key = f"{settings.aws_s3_prefix.strip('/')}/voice-transcripts/{job_name}.json"
    try:
        _client("transcribe").start_transcription_job(
            TranscriptionJobName=job_name,
            Media={"MediaFileUri": storage_object_uri(key)},
            MediaFormat=media_format,
            LanguageCode=language_code,
            OutputBucketName=settings.aws_s3_bucket,
            OutputKey=output_key,
            JobExecutionSettings={
                "AllowDeferredExecution": True,
                "DataAccessRoleArn": settings.aws_transcribe_role_arn,
            },
            Tags=[{"Key": "Application", "Value": "SakhiSarthi"}],
        )
    except Exception:
        # Keep the source audio private; lifecycle rules remove abandoned media.
        raise
    return {"job_name": job_name, "status": "queued", "provider": "amazon_transcribe", "language_code": language_code}


def get_transcription(*, group_id: str, job_name: str) -> dict[str, Any]:
    safe_group = hashlib.sha256(group_id.encode("utf-8")).hexdigest()[:16]
    if not job_name.startswith(f"ss-{safe_group}-"):
        raise VoiceJobNotFound("Transcription job not found.")
    if not settings.aws_transcribe_enabled or not settings.aws_s3_bucket:
        raise VoiceServiceNotConfigured("Amazon Transcribe is not enabled for this workspace.")
    response = _client("transcribe").get_transcription_job(TranscriptionJobName=job_name)
    job = response.get("TranscriptionJob", {})
    status = job.get("TranscriptionJobStatus", "UNKNOWN").lower()
    if status == "completed":
        key = f"voice-transcripts/{job_name}.json"
        try:
            transcript_data = json.loads(read_private_object(key).decode("utf-8"))
            transcripts = transcript_data.get("results", {}).get("transcripts", [])
            transcript = transcripts[0].get("transcript", "") if transcripts else ""
        except (FileNotFoundError, ValueError, KeyError, TypeError, IndexError):
            transcript = ""
        if not transcript:
            return {"job_name": job_name, "status": status, "transcript": "", "provider": "amazon_transcribe",
                    "message": "Transcription completed but no transcript text was returned."}
        return {"job_name": job_name, "status": status, "transcript": transcript,
                "provider": "amazon_transcribe", "language_code": job.get("LanguageCode")}
    if status == "failed":
        return {"job_name": job_name, "status": status, "transcript": "", "provider": "amazon_transcribe",
                "failure_reason": job.get("FailureReason", "Transcription failed.")}
    return {"job_name": job_name, "status": status, "provider": "amazon_transcribe"}


def synthesize_speech(*, text: str, language_code: str) -> bytes:
    if not settings.aws_polly_enabled:
        raise VoiceServiceNotConfigured("Amazon Polly is not enabled for this deployment.")
    # Polly currently offers Hindi and Indian-English voices, but no Kannada voice.
    if language_code == "kn-IN":
        raise VoiceLanguageNotSupported("Amazon Polly does not currently offer a Kannada voice. The Kannada statement remains available as text.")
    if language_code not in {"hi-IN", "en-IN"}:
        raise VoiceLanguageNotSupported("Choose Hindi (hi-IN) or Indian English (en-IN) for Amazon Polly speech output.")
    voice_id = "Kajal"  # Bilingual Hindi / Indian-English neural voice.
    result = _client("polly").synthesize_speech(
        Text=text[:3000],
        OutputFormat="mp3",
        VoiceId=voice_id,
        Engine="neural",
        LanguageCode=language_code,
    )
    return result["AudioStream"].read()
