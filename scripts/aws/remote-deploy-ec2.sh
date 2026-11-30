#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

S3_ARCHIVE_URI="${1:-}"
if [[ -z "$S3_ARCHIVE_URI" ]]; then
  echo "Usage: remote-deploy-ec2.sh s3://bucket/key.tar.gz" >&2
  exit 2
fi

APP_HOME=/opt/sakhisarthi
ENV_FILE=/etc/sakhisarthi/sakhisarthi.env

# Source the same shell-compatible environment file used by systemd.
# Do not depend on python-dotenv during deployment migrations.
set -a
. "$ENV_FILE"
set +a

: "${AWS_REGION:?AWS_REGION missing from production environment}"
: "${AWS_S3_BUCKET:?AWS_S3_BUCKET missing from production environment}"
: "${DATABASE_HOST:?DATABASE_HOST missing from production environment}"
: "${DATABASE_PORT:?DATABASE_PORT missing from production environment}"
: "${DATABASE_NAME:?DATABASE_NAME missing from production environment}"
: "${DATABASE_USER:?DATABASE_USER missing from production environment}"
: "${DATABASE_PASSWORD:?DATABASE_PASSWORD missing from production environment}"
: "${SECRET_KEY:?SECRET_KEY missing from production environment}"

# CloudFormation generates alphanumeric passwords. URLs are also written explicitly
# by the current template; these fallbacks keep older stacks safe to upgrade.
DATABASE_URL="${DATABASE_URL:-postgresql+psycopg://${DATABASE_USER}:${DATABASE_PASSWORD}@${DATABASE_HOST}:${DATABASE_PORT}/${DATABASE_NAME}}"
LANGGRAPH_CHECKPOINT_URL="${LANGGRAPH_CHECKPOINT_URL:-postgresql://${DATABASE_USER}:${DATABASE_PASSWORD}@${DATABASE_HOST}:${DATABASE_PORT}/${DATABASE_NAME}}"
export DATABASE_URL LANGGRAPH_CHECKPOINT_URL

APP_RELEASE_ID="$(date -u +%Y%m%dT%H%M%SZ)"
RELEASE_DIR="$APP_HOME/releases/$APP_RELEASE_ID"
ARCHIVE=/tmp/sakhisarthi-release.tar.gz

install -d -o sakhisarthi -g sakhisarthi \
  "$RELEASE_DIR" "$APP_HOME/releases" \
  /var/lib/sakhisarthi/uploads /var/log/sakhisarthi

aws s3 cp "$S3_ARCHIVE_URI" "$ARCHIVE" --region "$AWS_REGION" --sse AES256

tar -xzf "$ARCHIVE" -C "$RELEASE_DIR"
rm -f "$ARCHIVE"

if [[ ! -f "$RELEASE_DIR/backend/requirements-prod.txt" ]]; then
  echo "Release archive is missing backend/requirements-prod.txt" >&2
  exit 1
fi

if [[ ! -x "$APP_HOME/venv/bin/python" ]]; then
  python3.12 -m venv "$APP_HOME/venv"
  chown -R sakhisarthi:sakhisarthi "$APP_HOME"
fi

"$APP_HOME/venv/bin/pip" install --disable-pip-version-check --upgrade pip
"$APP_HOME/venv/bin/pip" install --disable-pip-version-check -r "$RELEASE_DIR/backend/requirements-prod.txt"
chown -R sakhisarthi:sakhisarthi "$RELEASE_DIR"

cd "$RELEASE_DIR/backend"
export PYTHONPATH="$RELEASE_DIR/backend"

# Run schema migrations and initialise durable LangGraph checkpoint tables
# using precisely the PostgreSQL connection used by the API service.
runuser -u sakhisarthi --preserve-environment -- "$APP_HOME/venv/bin/python" - <<'PYTHON_DEPLOY'
from app.core.config import Settings
from sqlalchemy.engine import make_url
from alembic.config import Config
from alembic import command
from langgraph.checkpoint.postgres import PostgresSaver

settings = Settings(_env_file=None)
url = make_url(settings.effective_database_url)
if url.get_backend_name() != "postgresql":
    raise SystemExit("Refusing production deployment: PostgreSQL is required.")
if not settings.effective_checkpoint_url or not settings.effective_checkpoint_url.startswith("postgresql://"):
    raise SystemExit("Refusing production deployment: PostgreSQL LangGraph checkpoint URL is required.")

command.upgrade(Config("alembic.ini"), "head")
with PostgresSaver.from_conn_string(settings.effective_checkpoint_url) as saver:
    saver.setup()
print("PostgreSQL migrations and LangGraph checkpoints are ready.")
PYTHON_DEPLOY

ln -sfn "$RELEASE_DIR" "$APP_HOME/current.new"
mv -Tf "$APP_HOME/current.new" "$APP_HOME/current"

cat > /etc/systemd/system/sakhisarthi.service <<'UNIT'
[Unit]
Description=SakhiSarthi FastAPI application
After=network-online.target postgresql.service
Wants=network-online.target
Requires=postgresql.service

[Service]
Type=simple
User=sakhisarthi
Group=sakhisarthi
WorkingDirectory=/opt/sakhisarthi/current/backend
EnvironmentFile=/etc/sakhisarthi/sakhisarthi.env
Environment=PYTHONUNBUFFERED=1
ExecStart=/opt/sakhisarthi/venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1 --proxy-headers --forwarded-allow-ips=127.0.0.1
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ReadWritePaths=/var/lib/sakhisarthi /var/log/sakhisarthi /opt/sakhisarthi
StandardOutput=append:/var/log/sakhisarthi/api.log
StandardError=append:/var/log/sakhisarthi/api.log

[Install]
WantedBy=multi-user.target
UNIT

if [[ -f "$RELEASE_DIR/scripts/aws/backup-db-to-s3.sh" ]]; then
  install -m 750 -o root -g root "$RELEASE_DIR/scripts/aws/backup-db-to-s3.sh" /usr/local/sbin/sakhisarthi-db-backup
  cat > /etc/cron.d/sakhisarthi-db-backup <<'CRON'
# Daily PostgreSQL backup to the private SakhiSarthi S3 bucket.
17 1 * * * root /usr/local/sbin/sakhisarthi-db-backup >> /var/log/sakhisarthi/backup.log 2>&1
CRON
  chmod 640 /etc/cron.d/sakhisarthi-db-backup
fi

systemctl daemon-reload
systemctl enable sakhisarthi
systemctl restart sakhisarthi

for attempt in $(seq 1 45); do
  if curl -fsS http://127.0.0.1:8000/health/ready -o /tmp/sakhisarthi-ready.json; then
    if grep -q '"database":"postgresql"' /tmp/sakhisarthi-ready.json && \
       grep -q '"migration":"0007_daily_member_availability"' /tmp/sakhisarthi-ready.json; then
      echo "SakhiSarthi API is ready on PostgreSQL. Release: $APP_RELEASE_ID"
      cat /tmp/sakhisarthi-ready.json
      systemctl --no-pager --full status sakhisarthi || true
      exit 0
    fi
  fi
  sleep 2
done
journalctl -u sakhisarthi --no-pager -n 100 || true
echo "SakhiSarthi did not become PostgreSQL-ready." >&2
exit 1
