"""Private object storage adapter: S3 in AWS, local disk for development."""
from __future__ import annotations
from functools import lru_cache
from pathlib import Path
from typing import Iterator

from app.core.config import settings


def _s3_key(key: str) -> str:
    prefix = (settings.aws_s3_prefix or "").strip("/")
    return f"{prefix}/{key}" if prefix else key


@lru_cache(maxsize=1)
def _s3_client():
    if not settings.aws_s3_bucket:
        return None
    import boto3
    return boto3.client("s3", region_name=settings.aws_region)


def storage_object_uri(key: str) -> str:
    if not settings.aws_s3_bucket:
        raise RuntimeError("Amazon S3 must be configured for AWS media processing.")
    return f"s3://{settings.aws_s3_bucket}/{_s3_key(key)}"


def delete_private_object(key: str) -> None:
    client = _s3_client()
    if client:
        client.delete_object(Bucket=settings.aws_s3_bucket, Key=_s3_key(key))
        return
    root = Path(settings.upload_dir).resolve()
    path = (root / key).resolve()
    if root not in path.parents:
        raise ValueError("Invalid private storage path")
    path.unlink(missing_ok=True)


def store_private_object(*, key: str, content: bytes, content_type: str) -> str:
    client = _s3_client()
    if client:
        client.put_object(
            Bucket=settings.aws_s3_bucket,
            Key=_s3_key(key),
            Body=content,
            ContentType=content_type,
            ServerSideEncryption="AES256",
            Metadata={"application": "sakhisarthi"},
        )
        return key
    root = Path(settings.upload_dir).resolve()
    root.mkdir(parents=True, exist_ok=True)
    destination = (root / key).resolve()
    if root not in destination.parents:
        raise ValueError("Invalid private storage path")
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(content)
    return key


def read_private_object(key: str) -> bytes:
    client = _s3_client()
    if client:
        response = client.get_object(Bucket=settings.aws_s3_bucket, Key=_s3_key(key))
        return response["Body"].read()
    root = Path(settings.upload_dir).resolve()
    path = (root / key).resolve()
    if root not in path.parents or not path.is_file():
        raise FileNotFoundError("Private object is unavailable")
    return path.read_bytes()


def iter_private_object(key: str, chunk_size: int = 64 * 1024) -> Iterator[bytes]:
    client = _s3_client()
    if client:
        body = client.get_object(Bucket=settings.aws_s3_bucket, Key=_s3_key(key))["Body"]
        try:
            while True:
                chunk = body.read(chunk_size)
                if not chunk:
                    break
                yield chunk
        finally:
            body.close()
        return
    root = Path(settings.upload_dir).resolve()
    path = (root / key).resolve()
    if root not in path.parents or not path.is_file():
        raise FileNotFoundError("Private object is unavailable")
    with path.open("rb") as stream:
        while chunk := stream.read(chunk_size):
            yield chunk


def storage_backend() -> str:
    return "amazon_s3" if settings.aws_s3_bucket else "local_private_storage"
