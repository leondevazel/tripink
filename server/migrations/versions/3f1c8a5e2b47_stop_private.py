"""stop private

Revision ID: 3f1c8a5e2b47
Revises: 9734d267565c
Create Date: 2026-12-27 13:10:00

"""
from alembic import op
import sqlalchemy as sa

revision = '3f1c8a5e2b47'
down_revision = '9734d267565c'


def upgrade() -> None:
    op.add_column('stops', sa.Column('is_private', sa.Boolean(), server_default='false', nullable=False))


def downgrade() -> None:
    op.drop_column('stops', 'is_private')
