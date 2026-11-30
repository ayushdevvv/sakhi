#!/usr/bin/env bash
set -Eeuo pipefail
set -a
. /etc/sakhisarthi/sakhisarthi.env
set +a
export PGPASSWORD="$DATABASE_PASSWORD"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="/tmp/sakhisarthi-db-$STAMP.dump"
trap 'rm -f "$FILE"' EXIT
pg_dump --host 127.0.0.1 --port "$DATABASE_PORT" --username "$DATABASE_USER" --format=custom --no-owner --file "$FILE" "$DATABASE_NAME"
aws s3 cp "$FILE" "s3://$AWS_S3_BUCKET/$AWS_S3_PREFIX/db-backups/sakhisarthi-$STAMP.dump" --region "$AWS_REGION" --sse AES256
