"""Version production templates, add supplier sourcing, and guard ledger history.

Revision ID: 0006_templates_suppliers_finance_guard
Revises: 0005_community_privacy_opt_in
"""
from __future__ import annotations
import json
from uuid import uuid4
from alembic import op
import sqlalchemy as sa

revision = "0006_templates_suppliers_finance_guard"
down_revision = "0005_community_privacy_opt_in"
branch_labels = None
depends_on = None


def _inspector():
    return sa.inspect(op.get_bind())


def _ensure_index(name: str, table: str, columns: list[str]):
    inspector = _inspector()
    if not any(item["name"] == name for item in inspector.get_indexes(table)):
        op.create_index(name, table, columns)


def upgrade():
    bind = op.get_bind()
    # Alembic's default version table uses VARCHAR(32). This release ID is
    # longer than 32 characters, so widen it before Alembic records revision 0006.
    if bind.dialect.name == "postgresql":
        op.execute(
            "ALTER TABLE alembic_version "
            "ALTER COLUMN version_num TYPE VARCHAR(128)"
        )
    # The initial migration uses Base.metadata.create_all. On a fresh database
    # this already includes current ORM tables, while an older 0005 database
    # needs the objects created here. Keep this revision safe in both cases.
    if "product_template_versions" not in _inspector().get_table_names():
        op.create_table(
            "product_template_versions",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("template_id", sa.String(length=36), sa.ForeignKey("product_templates.id"), nullable=False),
            sa.Column("version", sa.Integer(), nullable=False),
            sa.Column("schema_json", sa.JSON(), nullable=False),
            sa.Column("created_by", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.UniqueConstraint("template_id", "version", name="uq_template_version_number"),
        )
    _ensure_index("ix_product_template_versions_template_id", "product_template_versions", ["template_id"])

    order_columns = {column["name"] for column in _inspector().get_columns("orders")}
    order_fks = _inspector().get_foreign_keys("orders")
    template_fk_exists = any(
        fk.get("constrained_columns") == ["template_version_id"]
        and fk.get("referred_table") == "product_template_versions"
        for fk in order_fks
    )
    if "template_version_id" not in order_columns or not template_fk_exists:
        with op.batch_alter_table("orders") as batch:
            if "template_version_id" not in order_columns:
                batch.add_column(sa.Column("template_version_id", sa.String(length=36), nullable=True))
            if not template_fk_exists:
                batch.create_foreign_key("fk_orders_template_version_id", "product_template_versions", ["template_version_id"], ["id"])

    if "suppliers" not in _inspector().get_table_names():
        op.create_table(
            "suppliers",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("organization_id", sa.String(length=36), sa.ForeignKey("organizations.id"), nullable=False),
            sa.Column("name", sa.String(length=180), nullable=False),
            sa.Column("contact_name", sa.String(length=140), nullable=True),
            sa.Column("email", sa.String(length=255), nullable=True),
            sa.Column("phone", sa.String(length=24), nullable=True),
            sa.Column("location", sa.String(length=180), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
    _ensure_index("ix_suppliers_organization_id", "suppliers", ["organization_id"])

    if "supplier_quotes" not in _inspector().get_table_names():
        op.create_table(
            "supplier_quotes",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("organization_id", sa.String(length=36), sa.ForeignKey("organizations.id"), nullable=False),
            sa.Column("group_id", sa.String(length=36), sa.ForeignKey("shg_groups.id"), nullable=False),
            sa.Column("supplier_id", sa.String(length=36), sa.ForeignKey("suppliers.id"), nullable=False),
            sa.Column("material_name", sa.String(length=180), nullable=False),
            sa.Column("unit", sa.String(length=40), nullable=False, server_default="unit"),
            sa.Column("unit_price_paise", sa.BigInteger(), nullable=False),
            sa.Column("minimum_quantity", sa.Integer(), nullable=False, server_default="1"),
            sa.Column("lead_time_days", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("created_by", sa.String(length=36), sa.ForeignKey("users.id"), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
    _ensure_index("ix_supplier_quotes_organization_id", "supplier_quotes", ["organization_id"])
    _ensure_index("ix_supplier_quotes_group_id", "supplier_quotes", ["group_id"])
    _ensure_index("ix_supplier_quotes_supplier_id", "supplier_quotes", ["supplier_id"])
    _ensure_index("ix_supplier_quotes_material", "supplier_quotes", ["organization_id", "material_name", "created_at"])

    # Backfill one immutable snapshot of each existing template and point orders
    # at that snapshot. Historical template versions cannot be reconstructed.
    templates = bind.execute(sa.text("SELECT id, organization_id, version, unit, operations, materials, qc_checks, instructions FROM product_templates")).mappings().all()
    for template in templates:
        creator = bind.execute(sa.text("SELECT id FROM users WHERE organization_id = :org ORDER BY created_at LIMIT 1"), {"org": template["organization_id"]}).scalar()
        if not creator:
            continue
        def json_value(value):
            if value is None:
                return []
            if isinstance(value, str):
                try:
                    return json.loads(value)
                except Exception:
                    return []
            return value
        existing_version = bind.execute(
            sa.text("SELECT id FROM product_template_versions WHERE template_id = :template_id AND version = :version"),
            {"template_id": template["id"], "version": int(template["version"] or 1)},
        ).scalar()
        if existing_version:
            bind.execute(sa.text("UPDATE orders SET template_version_id = :version_id WHERE template_id = :template_id AND template_version_id IS NULL"),
                         {"version_id": existing_version, "template_id": template["id"]})
            continue
        version_id = str(uuid4())
        schema = {
            "unit": template["unit"] or "pieces",
            "operations": json_value(template["operations"]),
            "materials": json_value(template["materials"]),
            "qc_checks": json_value(template["qc_checks"]),
            "instructions": json_value(template["instructions"]) or {},
        }
        version_table = sa.table(
            "product_template_versions",
            sa.column("id", sa.String(36)), sa.column("template_id", sa.String(36)),
            sa.column("version", sa.Integer()), sa.column("schema_json", sa.JSON()),
            sa.column("created_by", sa.String(36)), sa.column("created_at", sa.DateTime(timezone=True)),
        )
        bind.execute(version_table.insert().values(
            id=version_id, template_id=template["id"], version=int(template["version"] or 1),
            schema_json=schema, created_by=creator, created_at=sa.func.current_timestamp(),
        ))
        bind.execute(sa.text("UPDATE orders SET template_version_id = :version_id WHERE template_id = :template_id"),
                     {"version_id": version_id, "template_id": template["id"]})

    # Ledger entries are append-only. Corrections must be offsetting entries.
    dialect = bind.dialect.name
    if dialect == "sqlite":
        op.execute("""
            CREATE TRIGGER trg_earnings_ledger_no_update
            BEFORE UPDATE ON earnings_ledger
            BEGIN SELECT RAISE(ABORT, 'earnings_ledger is append-only'); END;
        """)
        op.execute("""
            CREATE TRIGGER trg_earnings_ledger_no_delete
            BEFORE DELETE ON earnings_ledger
            BEGIN SELECT RAISE(ABORT, 'earnings_ledger is append-only'); END;
        """)
    elif dialect == "postgresql":
        op.execute("""
            CREATE FUNCTION prevent_earnings_ledger_mutation() RETURNS trigger AS $$
            BEGIN RAISE EXCEPTION 'earnings_ledger is append-only'; END;
            $$ LANGUAGE plpgsql;
        """)
        op.execute("""
            CREATE TRIGGER trg_earnings_ledger_no_mutation
            BEFORE UPDATE OR DELETE ON earnings_ledger
            FOR EACH ROW EXECUTE FUNCTION prevent_earnings_ledger_mutation();
        """)


def downgrade():
    bind = op.get_bind()
    if bind.dialect.name == "sqlite":
        op.execute("DROP TRIGGER IF EXISTS trg_earnings_ledger_no_update")
        op.execute("DROP TRIGGER IF EXISTS trg_earnings_ledger_no_delete")
    elif bind.dialect.name == "postgresql":
        op.execute("DROP TRIGGER IF EXISTS trg_earnings_ledger_no_mutation ON earnings_ledger")
        op.execute("DROP FUNCTION IF EXISTS prevent_earnings_ledger_mutation()")
    op.drop_index("ix_supplier_quotes_material", table_name="supplier_quotes")
    op.drop_index("ix_supplier_quotes_supplier_id", table_name="supplier_quotes")
    op.drop_index("ix_supplier_quotes_group_id", table_name="supplier_quotes")
    op.drop_index("ix_supplier_quotes_organization_id", table_name="supplier_quotes")
    op.drop_table("supplier_quotes")
    op.drop_index("ix_suppliers_organization_id", table_name="suppliers")
    op.drop_table("suppliers")
    with op.batch_alter_table("orders") as batch:
        batch.drop_constraint("fk_orders_template_version_id", type_="foreignkey")
        batch.drop_column("template_version_id")
    op.drop_index("ix_product_template_versions_template_id", table_name="product_template_versions")
    op.drop_table("product_template_versions")
