"""Add worker community profiles and posts.

Revision ID: 0003_community
Revises: 0002_onboarding_requests
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision = "0003_community"
down_revision = "0002_onboarding_requests"
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if not inspector.has_table("community_profiles"):
        op.create_table(
            "community_profiles",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False, unique=True),
            sa.Column("bio", sa.Text(), nullable=True),
            sa.Column("city", sa.String(length=120), nullable=True),
            sa.Column("state", sa.String(length=100), nullable=True),
            sa.Column("skills", sa.JSON(), nullable=False),
            sa.Column("work_samples", sa.JSON(), nullable=False),
            sa.Column("available_for_work", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("profile_visible", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_community_profiles_user_id", "community_profiles", ["user_id"])
    if not inspector.has_table("community_posts"):
        op.create_table(
            "community_posts",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("author_id", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("post_type", sa.String(length=32), nullable=False),
            sa.Column("title", sa.String(length=180), nullable=False),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("skills", sa.JSON(), nullable=False),
            sa.Column("work_sample_url", sa.Text(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_community_posts_author_id", "community_posts", ["author_id"])
        op.create_index("ix_community_posts_post_type", "community_posts", ["post_type"])
        op.create_index("ix_community_posts_created_at", "community_posts", ["created_at"])


def downgrade():
    bind = op.get_bind()
    inspector = inspect(bind)
    if inspector.has_table("community_posts"):
        op.drop_index("ix_community_posts_created_at", table_name="community_posts")
        op.drop_index("ix_community_posts_post_type", table_name="community_posts")
        op.drop_index("ix_community_posts_author_id", table_name="community_posts")
        op.drop_table("community_posts")
    if inspector.has_table("community_profiles"):
        op.drop_index("ix_community_profiles_user_id", table_name="community_profiles")
        op.drop_table("community_profiles")
