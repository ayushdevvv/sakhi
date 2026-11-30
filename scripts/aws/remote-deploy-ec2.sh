#!/usr/bin/env bash
set -Eeuo pipefail

S3_ARCHIVE_URI="${1:-}"
if [[ -z "$S3_ARCHIVE_URI" ]]; then
  echo "Usage: remote-deploy-ec2.sh s3://bucket/key.tar.gz" >&2
  exit 2
fi

APP_HOME=/opt/sakhisarthi
RELEASE_ID="$(date -u +%Y%m%dT%H%M%SZ)"
RELEASE_DIR="$APP_HOME/releases/$RELEASE_ID"
ARCHIVE=/tmp/sakhisarthi-release.tar.gz

install -d -o sakhisarthi -g sakhisarthi "$RELEASE_DIR" "$APP_HOME/releases" /var/lib/sakhisarthi/uploads /var/log/sakhisarthi
aws s3 cp "$S3_ARCHIVE_URI" "$ARCHIVE" --region "$(grep -m1 '^AWS_REGION=' /etc/sakhisarthi/sakhisarthi.env | cut -d= -f2-)"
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

# The migration command reads the same production environment file as systemd.
cd "$RELEASE_DIR/backend"
runuser -u sakhisarthi -- "$APP_HOME/venv/bin/python" -c \
  "from dotenv import load_dotenv; load_dotenv('/etc/sakhisarthi/sakhisarthi.env', override=True); from alembic.config import Config; from alembic import command; command.upgrade(Config('alembic.ini'), 'head')"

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
  if curl -fsS http://127.0.0.1:8000/health/ready >/dev/null; then
    echo "SakhiSarthi API is ready. Release: $RELEASE_ID"
    systemctl --no-pager --full status sakhisarthi || true
    exit 0
  fi
  sleep 2
done
journalctl -u sakhisarthi --no-pager -n 100 || true
echo "SakhiSarthi did not become ready." >&2
exit 1
