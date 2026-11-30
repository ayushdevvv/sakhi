"""Persist responses to community hiring posts.

Revision ID: 0004_community_applications
Revises: 0003_community
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0004_community_applications"
down_revision = "0003_community"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    if not inspect(bind).has_table("community_applications"):
        op.create_table(
            "community_applications",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("post_id", sa.String(length=36), sa.ForeignKey("community_posts.id"), nullable=False),
            sa.Column("applicant_id", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("message", sa.Text(), nullable=True),
            sa.Column("status", sa.String(length=24), nullable=False, server_default="submitted"),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("post_id", "applicant_id", name="uq_community_application_per_worker"),
        )
        op.create_index("ix_community_applications_post_id", "community_applications", ["post_id"])
        op.create_index("ix_community_applications_applicant_id", "community_applications", ["applicant_id"])


def downgrade():
    if inspect(op.get_bind()).has_table("community_applications"):
        op.drop_index("ix_community_applications_applicant_id", table_name="community_applications")
        op.drop_index("ix_community_applications_post_id", table_name="community_applications")
        op.drop_table("community_applications")
