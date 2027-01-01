"""trip app id

Revision ID: 0cf915afbb30
Revises: 63bc0882d6c6
Create Date: 2026-12-26 21:52:56.149003

"""
from alembic import op
import sqlalchemy as sa

revision = '0cf915afbb30'
down_revision = '63bc0882d6c6'


def upgrade() -> None:
    op.add_column('trips', sa.Column('app_id', sa.String(length=20), nullable=False))
    op.drop_index(op.f('ix_trips_user_id'), table_name='trips')
    op.create_unique_constraint('trips_app_id', 'trips', ['user_id', 'app_id'])


def downgrade() -> None:
    op.drop_constraint('trips_app_id', 'trips', type_='unique')
    op.create_index(op.f('ix_trips_user_id'), 'trips', ['user_id'], unique=False)
    op.drop_column('trips', 'app_id')
