"""tourism_knowledge_system

Revision ID: d8f3b2e7c901
Revises: c4e8a1b9d203
Create Date: 2026-12-09 23:20:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "d8f3b2e7c901"
down_revision = "c4e8a1b9d203"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("destinations", sa.Column("local_name", sa.String(length=180), nullable=True))
    op.add_column(
        "destinations",
        sa.Column("aliases_json", sa.Text(), server_default="[]", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("historical_background", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("geography_notes", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("languages_spoken_json", sa.Text(), server_default="[]", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("customs_notes", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("safety_advisory", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("official_website_url", sa.String(length=500), nullable=True),
    )
    op.add_column(
        "destinations",
        sa.Column("population_estimate", sa.Integer(), nullable=True),
    )
    op.add_column(
        "destinations",
        sa.Column("editorial_status", sa.String(length=32), server_default="draft", nullable=False),
    )
    op.add_column(
        "destinations",
        sa.Column("verification_notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "destinations",
        sa.Column("quality_score", sa.Integer(), server_default="50", nullable=False),
    )
    op.create_index("ix_destinations_editorial_status", "destinations", ["editorial_status"])

    op.add_column("attractions", sa.Column("subcategory", sa.String(length=80), nullable=True))
    op.add_column("attractions", sa.Column("address_text", sa.String(length=320), nullable=True))
    op.add_column(
        "attractions",
        sa.Column("history_significance", sa.Text(), server_default="", nullable=False),
    )
    op.add_column("attractions", sa.Column("best_season", sa.String(length=120), nullable=True))
    op.add_column(
        "attractions",
        sa.Column("visitor_rules", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "attractions",
        sa.Column("photography_rules", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "attractions",
        sa.Column("facilities_json", sa.Text(), server_default="[]", nullable=False),
    )
    op.add_column(
        "attractions",
        sa.Column("safety_guidance", sa.Text(), server_default="", nullable=False),
    )
    op.add_column(
        "attractions",
        sa.Column("editorial_status", sa.String(length=32), server_default="draft", nullable=False),
    )
    op.add_column("attractions", sa.Column("verification_notes", sa.Text(), nullable=True))
    op.create_index("ix_attractions_editorial_status", "attractions", ["editorial_status"])

    op.create_table(
        "destination_aliases",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("destination_id", sa.Uuid(), nullable=False),
        sa.Column("language_code", sa.String(length=12), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("is_primary", sa.Boolean(), server_default="0", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["destination_id"], ["destinations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("destination_id", "language_code", "name", name="uq_dest_alias_lang_name"),
    )
    op.create_index("ix_destination_aliases_destination_id", "destination_aliases", ["destination_id"])
    op.create_index("ix_destination_aliases_name", "destination_aliases", ["name"])

    op.create_table(
        "destination_events",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("destination_id", sa.Uuid(), nullable=False),
        sa.Column("name", sa.String(length=180), nullable=False),
        sa.Column("season_or_months", sa.String(length=120), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("source_url", sa.String(length=500), nullable=True),
        sa.Column("verification_status", sa.String(length=24), nullable=False),
        sa.Column("verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("verified_by_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["destination_id"], ["destinations.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_destination_events_destination_id", "destination_events", ["destination_id"])
    op.create_index("ix_destination_events_verification_status", "destination_events", ["verification_status"])


def downgrade() -> None:
    op.drop_index("ix_destination_events_verification_status", table_name="destination_events")
    op.drop_index("ix_destination_events_destination_id", table_name="destination_events")
    op.drop_table("destination_events")

    op.drop_index("ix_destination_aliases_name", table_name="destination_aliases")
    op.drop_index("ix_destination_aliases_destination_id", table_name="destination_aliases")
    op.drop_table("destination_aliases")

    op.drop_index("ix_attractions_editorial_status", table_name="attractions")
    for col in (
        "verification_notes",
        "editorial_status",
        "safety_guidance",
        "facilities_json",
        "photography_rules",
        "visitor_rules",
        "best_season",
        "history_significance",
        "address_text",
        "subcategory",
    ):
        op.drop_column("attractions", col)

    op.drop_index("ix_destinations_editorial_status", table_name="destinations")
    for col in (
        "quality_score",
        "verification_notes",
        "editorial_status",
        "population_estimate",
        "official_website_url",
        "safety_advisory",
        "customs_notes",
        "languages_spoken_json",
        "geography_notes",
        "historical_background",
        "aliases_json",
        "local_name",
    ):
        op.drop_column("destinations", col)
