# Deployment

The only supported hosted deployment documented in this repository is **AWS Amplify + one EC2 Graviton backend/database instance**. Follow [`AWS_DEPLOYMENT.md`](AWS_DEPLOYMENT.md) for the CloudFormation template, IAM configuration, release scripts, HTTPS setup, backup policy, verification and teardown.

For local development, follow the root [`README.md`](../README.md). Do not use old Render, Vercel, Supabase, Fargate or RDS deployment instructions from previous iterations; those deployment paths are not part of this release.
