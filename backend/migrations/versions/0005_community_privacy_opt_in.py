"""Default community profiles to private until the user opts in.

Revision ID: 0005_community_privacy_opt_in
Revises: 0004_community_applications
"""
from alembic import op
import sqlalchemy as sa

revision = "0005_community_privacy_opt_in"
down_revision = "0004_community_applications"
branch_labels = None
depends_on = None


def upgrade():
    # Existing users should not become directory-visible just because the
    # community module was introduced. Publishing a post or enabling the
    # profile visibility toggle is an explicit opt-in.
    with op.batch_alter_table("community_profiles") as batch:
        batch.alter_column(
            "profile_visible",
            existing_type=sa.Boolean(),
            existing_nullable=False,
            server_default=sa.false(),
        )
    op.execute(sa.text("UPDATE community_profiles SET profile_visible = false"))


def downgrade():
    with op.batch_alter_table("community_profiles") as batch:
        batch.alter_column(
            "profile_visible",
            existing_type=sa.Boolean(),
            existing_nullable=False,
            server_default=sa.true(),
        )
