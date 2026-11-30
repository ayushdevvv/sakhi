"""Scope member availability declarations to a local business date.

Revision ID: 0007_daily_member_availability
Revises: 0006_templates_suppliers_finance_guard
"""
from __future__ import annotations
from alembic import op
import sqlalchemy as sa

revision = "0007_daily_member_availability"
down_revision = "0006_templates_suppliers_finance_guard"
branch_labels = None
depends_on = None


def upgrade():
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("member_profiles")}
    if "availability_date" not in columns:
        op.add_column("member_profiles", sa.Column("availability_date", sa.Date(), nullable=True))
    # Historical availability flags had no date, so they intentionally expire
    # until the member or leader confirms availability for the current day.


def downgrade():
    inspector = sa.inspect(op.get_bind())
    columns = {column["name"] for column in inspector.get_columns("member_profiles")}
    if "availability_date" in columns:
        op.drop_column("member_profiles", "availability_date")
