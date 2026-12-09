"""phase9_india_tourism_hierarchy

Revision ID: c4e8a1b9d203
Revises: 9a7e2c1b4d10
Create Date: 2026-12-09 21:30:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "c4e8a1b9d203"
down_revision = "9a7e2c1b4d10"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("regions", sa.Column("parent_region_id", sa.Uuid(), nullable=True))
    op.add_column("regions", sa.Column("iso_code", sa.String(length=16), nullable=True))
    op.add_column("regions", sa.Column("local_name", sa.String(length=160), nullable=True))
    op.add_column("regions", sa.Column("capital", sa.String(length=120), nullable=True))
    op.add_column("regions", sa.Column("latitude", sa.Float(), nullable=True))
    op.add_column("regions", sa.Column("longitude", sa.Float(), nullable=True))

    op.add_column("attractions", sa.Column("local_name", sa.String(length=180), nullable=True))
    op.add_column("attractions", sa.Column("aliases_json", sa.Text(), server_default="[]", nullable=False))
    op.add_column("attractions", sa.Column("district_name", sa.String(length=120), nullable=True))
    op.add_column("attractions", sa.Column("state_slug", sa.String(length=120), nullable=True))
    op.add_column("attractions", sa.Column("is_hidden_gem", sa.Boolean(), server_default="0", nullable=False))
    op.add_column("attractions", sa.Column("quality_score", sa.Integer(), server_default="50", nullable=False))
    op.create_index("ix_attractions_district_name", "attractions", ["district_name"], unique=False)
    op.create_index("ix_attractions_state_slug", "attractions", ["state_slug"], unique=False)

    op.create_table(
        "tourism_circuits",
        sa.Column("slug", sa.String(length=140), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("circuit_type", sa.String(length=48), nullable=False),
        sa.Column("is_official_designation", sa.Boolean(), server_default="0", nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("best_season", sa.String(length=120), nullable=True),
        sa.Column("recommended_days", sa.Integer(), server_default="5", nullable=False),
        sa.Column("stops_json", sa.Text(), server_default="[]", nullable=False),
        sa.Column("states_json", sa.Text(), server_default="[]", nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_index("ix_tourism_circuits_slug", "tourism_circuits", ["slug"], unique=True)

    op.create_table(
        "tourism_ingestion_jobs",
        sa.Column("requested_by_user_id", sa.Uuid(), nullable=True),
        sa.Column("scope_type", sa.String(length=32), server_default="state", nullable=False),
        sa.Column("target_state_slug", sa.String(length=120), nullable=False),
        sa.Column("target_district", sa.String(length=120), nullable=True),
        sa.Column("source_name", sa.String(length=80), nullable=False),
        sa.Column("status", sa.String(length=32), server_default="queued", nullable=False),
        sa.Column("discovered_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("imported_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("duplicate_skipped_count", sa.Integer(), server_default="0", nullable=False),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["requested_by_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_tourism_ingestion_jobs_target_state_slug", "tourism_ingestion_jobs", ["target_state_slug"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_tourism_ingestion_jobs_target_state_slug", table_name="tourism_ingestion_jobs")
    op.drop_table("tourism_ingestion_jobs")
    op.drop_index("ix_tourism_circuits_slug", table_name="tourism_circuits")
    op.drop_table("tourism_circuits")
    op.drop_index("ix_attractions_state_slug", table_name="attractions")
    op.drop_index("ix_attractions_district_name", table_name="attractions")
    op.drop_column("attractions", "quality_score")
    op.drop_column("attractions", "is_hidden_gem")
    op.drop_column("attractions", "state_slug")
    op.drop_column("attractions", "district_name")
    op.drop_column("attractions", "aliases_json")
    op.drop_column("attractions", "local_name")
    op.drop_column("regions", "longitude")
    op.drop_column("regions", "latitude")
    op.drop_column("regions", "capital")
    op.drop_column("regions", "local_name")
    op.drop_column("regions", "iso_code")
    op.drop_column("regions", "parent_region_id")
