"""place english

Revision ID: a4d2e91b6f70
Revises: 7b20d4e6c918
Create Date: 2026-12-31 21:30:00

"""
from alembic import op
import sqlalchemy as sa

revision = 'a4d2e91b6f70'
down_revision = '7b20d4e6c918'


def upgrade() -> None:
    op.add_column('places', sa.Column('name_en', sa.String(length=200), nullable=True))
    op.add_column('places', sa.Column('area_en', sa.String(length=200), nullable=True))


def downgrade() -> None:
    op.drop_column('places', 'area_en')
    op.drop_column('places', 'name_en')
