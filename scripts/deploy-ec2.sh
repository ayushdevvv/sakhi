#!/usr/bin/env bash
set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_NAME="${STACK_NAME:-sakhiSarthi-ec2}"
AWS_REGION="${AWS_REGION:-ap-southeast-2}"
AMPLIFY_ORIGIN="${AMPLIFY_ORIGIN:-}"
PROFILE_ARGS=()
if [[ -n "${AWS_PROFILE:-}" ]]; then PROFILE_ARGS+=(--profile "$AWS_PROFILE"); fi

command -v aws >/dev/null || { echo "Install and configure AWS CLI v2 first." >&2; exit 1; }
aws "${PROFILE_ARGS[@]}" sts get-caller-identity --region "$AWS_REGION" >/dev/null

read_output() {
  aws "${PROFILE_ARGS[@]}" cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue | [0]" --output text
}
INSTANCE_ID="$(read_output InstanceId)"
BUCKET="$(read_output S3BucketName)"
API_URL="$(read_output ApiBaseUrl)"
if [[ -z "$INSTANCE_ID" || "$INSTANCE_ID" == "None" ]]; then
  echo "Stack $STACK_NAME is not deployed. Run scripts/create-ec2-stack.sh first." >&2; exit 1
fi

ARCHIVE="$(mktemp -t sakhisarthi-release.XXXXXX.tar.gz)"
trap 'rm -f "$ARCHIVE"' EXIT
tar -czf "$ARCHIVE" -C "$ROOT" \
  --exclude='__pycache__' --exclude='*.pyc' --exclude='.pytest_cache' \
  --exclude='.venv' --exclude='venv' --exclude='.env' --exclude='*.db' \
  --exclude='uploads' --exclude='node_modules' --exclude='dist' \
  backend data scripts/aws/remote-deploy-ec2.sh scripts/aws/backup-db-to-s3.sh

KEY="private/deployments/sakhisarthi-$(date -u +%Y%m%dT%H%M%SZ).tar.gz"
aws "${PROFILE_ARGS[@]}" s3 cp "$ARCHIVE" "s3://$BUCKET/$KEY" --region "$AWS_REGION" --sse AES256 --only-show-errors
COMMAND="sudo bash /opt/sakhisarthi/remote-deploy-ec2.sh s3://$BUCKET/$KEY"

# Install the remote deployment helper on first deployment using SSM itself.
REMOTE_SCRIPT_B64="$(base64 -w0 "$ROOT/scripts/aws/remote-deploy-ec2.sh")"
BOOTSTRAP="echo '$REMOTE_SCRIPT_B64' | base64 -d | sudo tee /opt/sakhisarthi/remote-deploy-ec2.sh >/dev/null && sudo chmod 750 /opt/sakhisarthi/remote-deploy-ec2.sh && sudo $COMMAND"
SSM_INPUT="$(mktemp -t sakhisarthi-ssm.XXXXXX.json)"
python3 - "$SSM_INPUT" "$INSTANCE_ID" "$KEY" "$BOOTSTRAP" <<'PYTHON_JSON'
import json
import sys

path, instance_id, key, bootstrap = sys.argv[1:]
payload = {
    "InstanceIds": [instance_id],
    "DocumentName": "AWS-RunShellScript",
    "Comment": f"Deploy SakhiSarthi release {key}",
    "Parameters": {"commands": [bootstrap]},
}
with open(path, "w", encoding="utf-8") as handle:
    json.dump(payload, handle)
PYTHON_JSON
COMMAND_ID="$(aws "${PROFILE_ARGS[@]}" ssm send-command \
  --cli-input-json "file://$SSM_INPUT" \
  --region "$AWS_REGION" \
  --query 'Command.CommandId' --output text)"
rm -f "$SSM_INPUT"
echo "SSM deployment command: $COMMAND_ID"
for attempt in $(seq 1 90); do
  STATUS="$(aws "${PROFILE_ARGS[@]}" ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" \
    --region "$AWS_REGION" --query Status --output text 2>/dev/null || true)"
  case "$STATUS" in
    Success)
      aws "${PROFILE_ARGS[@]}" ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" --region "$AWS_REGION" \
        --query StandardOutputContent --output text
      echo "API: $API_URL"
      if [[ -n "$AMPLIFY_ORIGIN" ]]; then
        echo "Remember to update FrontendOrigin in /etc/sakhisarthi/sakhisarthi.env via SSM to: $AMPLIFY_ORIGIN"
      fi
      exit 0
      ;;
    Failed|Cancelled|TimedOut)
      aws "${PROFILE_ARGS[@]}" ssm get-command-invocation --command-id "$COMMAND_ID" --instance-id "$INSTANCE_ID" --region "$AWS_REGION" \
        --query '{Status:Status,Output:StandardOutputContent,Error:StandardErrorContent}' --output json
      exit 1
      ;;
  esac
  sleep 5
done
echo "Timed out waiting for SSM command. Check Systems Manager > Run Command for details." >&2
exit 1
