"""Add public account onboarding requests.

Revision ID: 0002_onboarding_requests
Revises: 0001_initial
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0002_onboarding_requests"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if inspect(bind).has_table("onboarding_requests"):
        return
    op.create_table(
        "onboarding_requests",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("full_name", sa.String(length=160), nullable=False),
        sa.Column("email", sa.String(length=255), nullable=False),
        sa.Column("phone", sa.String(length=24), nullable=True),
        sa.Column("requested_role", sa.String(length=32), nullable=False),
        sa.Column("organization_name", sa.String(length=180), nullable=True),
        sa.Column("group_name", sa.String(length=180), nullable=True),
        sa.Column("state", sa.String(length=100), nullable=True),
        sa.Column("district", sa.String(length=100), nullable=True),
        sa.Column("message", sa.Text(), nullable=True),
        sa.Column("status", sa.String(length=24), nullable=False, server_default="pending"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_onboarding_requests_email", "onboarding_requests", ["email"])


def downgrade():
    op.drop_index("ix_onboarding_requests_email", table_name="onboarding_requests")
    op.drop_table("onboarding_requests")
