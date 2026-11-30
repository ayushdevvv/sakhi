#!/usr/bin/env bash
set -Eeuo pipefail
ORIGIN="${1:-${AMPLIFY_ORIGIN:-}}"
[[ "$ORIGIN" =~ ^https://[A-Za-z0-9.-]+$ ]] || { echo "Usage: $0 https://main.example.amplifyapp.com" >&2; exit 2; }
STACK_NAME="${STACK_NAME:-sakhiSarthi-ec2}"
AWS_REGION="${AWS_REGION:-ap-southeast-2}"
PROFILE_ARGS=(); if [[ -n "${AWS_PROFILE:-}" ]]; then PROFILE_ARGS+=(--profile "$AWS_PROFILE"); fi
INSTANCE_ID="$(aws "${PROFILE_ARGS[@]}" cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" --query "Stacks[0].Outputs[?OutputKey=='InstanceId'].OutputValue | [0]" --output text)"
if [[ -z "$INSTANCE_ID" || "$INSTANCE_ID" == "None" ]]; then echo "EC2 stack is not deployed." >&2; exit 1; fi
REMOTE="sudo ORIGIN='$ORIGIN' python3 -c \"import os; from pathlib import Path; p=Path('/etc/sakhisarthi/sakhisarthi.env'); origin=os.environ['ORIGIN']; rows=p.read_text().splitlines(); rows=[('CORS_ORIGINS='+origin if x.startswith('CORS_ORIGINS=') else 'FRONTEND_URL='+origin if x.startswith('FRONTEND_URL=') else x) for x in rows]; p.write_text(chr(10).join(rows)+chr(10)); p.chmod(0o640)\" && sudo chown root:sakhisarthi /etc/sakhisarthi/sakhisarthi.env && sudo systemctl restart sakhisarthi"
SSM_INPUT="$(mktemp -t sakhisarthi-cors.XXXXXX.json)"
python3 - "$SSM_INPUT" "$INSTANCE_ID" "$ORIGIN" "$REMOTE" <<'PYTHON_JSON'
import json
import sys
path, instance_id, origin, command = sys.argv[1:]
payload = {
    "InstanceIds": [instance_id],
    "DocumentName": "AWS-RunShellScript",
    "Comment": f"Set SakhiSarthi CORS to {origin}",
    "Parameters": {"commands": [command]},
}
with open(path, "w", encoding="utf-8") as handle:
    json.dump(payload, handle)
PYTHON_JSON
COMMAND_ID="$(aws "${PROFILE_ARGS[@]}" ssm send-command \
  --cli-input-json "file://$SSM_INPUT" \
  --region "$AWS_REGION" --query 'Command.CommandId' --output text)"
rm -f "$SSM_INPUT"
for attempt in $(seq 1 30); do
  STATUS="$(aws "${PROFILE_ARGS[@]}" ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" --region "$AWS_REGION" --query Status --output text 2>/dev/null || true)"
  case "$STATUS" in
    Success) echo "SakhiSarthi CORS updated for $ORIGIN"; exit 0 ;;
    Failed|Cancelled|TimedOut) aws "${PROFILE_ARGS[@]}" ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" --region "$AWS_REGION" --output json; exit 1 ;;
  esac
  sleep 4
done
echo "SSM command is still running; check Systems Manager Run Command." >&2
exit 1
