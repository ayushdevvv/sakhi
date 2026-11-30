from __future__ import annotations

import hashlib

import pytest

from app.core.config import settings
from app.integrations import voice


def _enable_voice(monkeypatch):
    monkeypatch.setattr(settings, "aws_transcribe_enabled", True)
    monkeypatch.setattr(settings, "aws_s3_bucket", "sakhisarthi-private-test")
    monkeypatch.setattr(settings, "aws_s3_prefix", "private")
    monkeypatch.setattr(settings, "aws_transcribe_role_arn", "arn:aws:iam::123456789012:role/transcribe-test")


def test_transcribe_uses_hashed_tenant_key_and_private_prefix(monkeypatch):
    _enable_voice(monkeypatch)
    captured = {}

    monkeypatch.setattr(voice, "store_private_object", lambda **kwargs: captured.setdefault("stored", kwargs))
    monkeypatch.setattr(voice, "storage_object_uri", lambda key: f"s3://sakhisarthi-private-test/private/{key}")

    class FakeTranscribe:
        def start_transcription_job(self, **kwargs):
            captured["job"] = kwargs
            return {"TranscriptionJob": {"TranscriptionJobStatus": "IN_PROGRESS"}}

    monkeypatch.setattr(voice, "_client", lambda service: FakeTranscribe())
    result = voice.start_transcription(
        group_id="sensitive-group-identifier",
        audio=b"fake audio bytes",
        content_type="audio/webm;codecs=opus",
        language_code="hi-IN",
    )

    tenant_hash = hashlib.sha256(b"sensitive-group-identifier").hexdigest()[:16]
    assert result["provider"] == "amazon_transcribe"
    assert captured["stored"]["key"].startswith(f"voice-input/{tenant_hash}/")
    assert "sensitive-group-identifier" not in captured["stored"]["key"]
    assert captured["job"]["OutputKey"].startswith("private/voice-transcripts/")
    assert captured["job"]["Media"]["MediaFileUri"].startswith("s3://sakhisarthi-private-test/private/voice-input/")


def test_transcription_job_is_bound_to_originating_group(monkeypatch):
    group_id = "group-A"
    tenant_hash = hashlib.sha256(group_id.encode()).hexdigest()[:16]
    job_name = f"ss-{tenant_hash}-random"
    monkeypatch.setattr(settings, "aws_transcribe_enabled", True)
    monkeypatch.setattr(settings, "aws_s3_bucket", "sakhisarthi-private-test")

    class FakeTranscribe:
        def get_transcription_job(self, **kwargs):
            return {"TranscriptionJob": {"TranscriptionJobStatus": "IN_PROGRESS"}}

    monkeypatch.setattr(voice, "_client", lambda service: FakeTranscribe())
    result = voice.get_transcription(group_id=group_id, job_name=job_name)
    assert result["status"] == "in_progress"

    with pytest.raises(voice.VoiceJobNotFound):
        voice.get_transcription(group_id="group-B", job_name=job_name)


def test_order_intelligence_redacts_contact_and_bank_identifiers():
    from app.agents.llm import _redact_order_contact_details

    source = "Need 500 cloth bags. Call +91 9876543210 or buyer@example.in. IFSC HDFC0001234."
    result = _redact_order_contact_details(source)

    assert "500 cloth bags" in result
    assert "9876543210" not in result
    assert "buyer@example.in" not in result
    assert "HDFC0001234" not in result
    assert "[phone removed]" in result
    assert "[email removed]" in result
    assert "[bank code removed]" in result
