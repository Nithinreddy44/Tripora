"""phase8_travel_searches_and_alerts

Revision ID: 9a7e2c1b4d10
Revises: 4fdbc7381c41
Create Date: 2026-12-09 21:05:00.000000
"""

from alembic import op
import sqlalchemy as sa

revision = "9a7e2c1b4d10"
down_revision = "4fdbc7381c41"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "travel_searches",
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("origin_query", sa.String(length=160), nullable=False),
        sa.Column("destination_slug", sa.String(length=160), nullable=False),
        sa.Column("departure_date", sa.Date(), nullable=False),
        sa.Column("return_date", sa.Date(), nullable=True),
        sa.Column("is_round_trip", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("flexible_dates", sa.Boolean(), server_default="0", nullable=False),
        sa.Column("adults", sa.Integer(), server_default="2", nullable=False),
        sa.Column("children", sa.Integer(), server_default="0", nullable=False),
        sa.Column("rooms", sa.Integer(), server_default="1", nullable=False),
        sa.Column("accommodation_category", sa.String(length=48), server_default="budget_hotel", nullable=False),
        sa.Column("preferred_transport", sa.String(length=32), server_default="all", nullable=False),
        sa.Column("budget_per_person", sa.Numeric(precision=12, scale=2), nullable=True),
        sa.Column("currency_code", sa.String(length=8), server_default="INR", nullable=False),
        sa.Column("summary_snapshot_json", sa.Text(), server_default="{}", nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_travel_searches_user_id", "travel_searches", ["user_id"], unique=False)
    op.create_index("ix_travel_searches_destination_slug", "travel_searches", ["destination_slug"], unique=False)

    op.create_table(
        "travel_alerts",
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("destination_id", sa.Uuid(), nullable=False),
        sa.Column("trip_id", sa.Uuid(), nullable=True),
        sa.Column("alert_type", sa.String(length=24), server_default="both", nullable=False),
        sa.Column("target_daily_budget_usd", sa.Numeric(precision=10, scale=2), nullable=True),
        sa.Column("weather_condition", sa.String(length=32), nullable=True),
        sa.Column("target_start_date", sa.Date(), nullable=True),
        sa.Column("target_end_date", sa.Date(), nullable=True),
        sa.Column("email_override", sa.String(length=255), nullable=True),
        sa.Column("is_active", sa.Boolean(), server_default="1", nullable=False),
        sa.Column("last_checked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_triggered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["destination_id"], ["destinations.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["trip_id"], ["trips.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_travel_alerts_user_id", "travel_alerts", ["user_id"], unique=False)
    op.create_index("ix_travel_alerts_destination_id", "travel_alerts", ["destination_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_travel_alerts_destination_id", table_name="travel_alerts")
    op.drop_index("ix_travel_alerts_user_id", table_name="travel_alerts")
    op.drop_table("travel_alerts")
    op.drop_index("ix_travel_searches_destination_slug", table_name="travel_searches")
    op.drop_index("ix_travel_searches_user_id", table_name="travel_searches")
    op.drop_table("travel_searches")
