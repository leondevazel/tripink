"""events

Revision ID: 7b20d4e6c918
Revises: 3f1c8a5e2b47
Create Date: 2026-12-27 14:00:00

"""
from alembic import op
import sqlalchemy as sa

revision = '7b20d4e6c918'
down_revision = '3f1c8a5e2b47'


def upgrade() -> None:
    op.create_table('events',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('user_id', sa.Integer(), nullable=True),
    sa.Column('trip_id', sa.Integer(), nullable=True),
    sa.Column('name', sa.String(length=30), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_events_user_id', 'events', ['user_id'], unique=False)


def downgrade() -> None:
    op.drop_table('events')
