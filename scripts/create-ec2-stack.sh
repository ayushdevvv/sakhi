#!/usr/bin/env bash
set -Eeuo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STACK_NAME="${STACK_NAME:-sakhiSarthi-ec2}"
AWS_REGION="${AWS_REGION:-ap-southeast-2}"
INSTANCE_TYPE="${INSTANCE_TYPE:-t4g.small}"
FRONTEND_ORIGIN="${FRONTEND_ORIGIN:-https://localhost}"
API_DOMAIN_NAME="${API_DOMAIN_NAME:-}"
SSH_ALLOWED_CIDR="${SSH_ALLOWED_CIDR:-}"
KEY_PAIR_NAME="${KEY_PAIR_NAME:-}"
SES_FROM_EMAIL="${SES_FROM_EMAIL:-}"
ROOT_VOLUME_GIB="${ROOT_VOLUME_GIB:-30}"
PROFILE_ARGS=()
if [[ -n "${AWS_PROFILE:-}" ]]; then PROFILE_ARGS+=(--profile "$AWS_PROFILE"); fi

command -v aws >/dev/null || { echo "Install and configure AWS CLI v2 first." >&2; exit 1; }
aws "${PROFILE_ARGS[@]}" sts get-caller-identity --region "$AWS_REGION"
aws "${PROFILE_ARGS[@]}" cloudformation deploy \
  --template-file "$ROOT/infrastructure/aws/ec2/sakhisarthi-ec2.yaml" \
  --stack-name "$STACK_NAME" --region "$AWS_REGION" --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    InstanceType="$INSTANCE_TYPE" FrontendOrigin="$FRONTEND_ORIGIN" \
    ApiDomainName="$API_DOMAIN_NAME" SshAllowedCidr="$SSH_ALLOWED_CIDR" \
    KeyPairName="$KEY_PAIR_NAME" SesFromEmail="$SES_FROM_EMAIL" RootVolumeGiB="$ROOT_VOLUME_GIB"

echo
echo "Stack outputs:"
aws "${PROFILE_ARGS[@]}" cloudformation describe-stacks --stack-name "$STACK_NAME" --region "$AWS_REGION" \
  --query 'Stacks[0].Outputs[*].[OutputKey,OutputValue]' --output table
