"""Add a group scoped index for the quality eligibility queue."""
from alembic import op
import sqlalchemy as sa

revision = "0008_quality_tasks_index"
down_revision = "0007_daily_member_availability"
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    existing = {item["name"] for item in inspector.get_indexes("production_tasks")}
    if "ix_tasks_group_completed" not in existing:
        op.create_index(
            "ix_tasks_group_completed",
            "production_tasks",
            ["group_id", "completed_quantity", "accepted_quantity"],
        )


def downgrade():
    inspector = sa.inspect(op.get_bind())
    existing = {item["name"] for item in inspector.get_indexes("production_tasks")}
    if "ix_tasks_group_completed" in existing:
        op.drop_index("ix_tasks_group_completed", table_name="production_tasks")
