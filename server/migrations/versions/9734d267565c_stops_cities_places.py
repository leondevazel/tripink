"""stops cities places

Revision ID: 9734d267565c
Revises: 0cf915afbb30
Create Date: 2026-12-26 23:20:40.794453

"""
from alembic import op
import sqlalchemy as sa

revision = '9734d267565c'
down_revision = '0cf915afbb30'


def upgrade() -> None:
    op.create_table('cities',
    sa.Column('id', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('name', sa.String(length=200), nullable=False),
    sa.Column('name_ko', sa.String(length=200), nullable=True),
    sa.Column('country_code', sa.String(length=2), nullable=False),
    sa.Column('lat', sa.Double(), nullable=False),
    sa.Column('lng', sa.Double(), nullable=False),
    sa.Column('population', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_cities_lat_lng', 'cities', ['lat', 'lng'], unique=False)
    op.create_table('places',
    sa.Column('id', sa.Integer(), autoincrement=False, nullable=False),
    sa.Column('name_ko', sa.String(length=200), nullable=False),
    sa.Column('kind', sa.String(length=20), nullable=False),
    sa.Column('lat', sa.Double(), nullable=False),
    sa.Column('lng', sa.Double(), nullable=False),
    sa.Column('area', sa.String(length=200), nullable=False),
    sa.Column('search', sa.String(), nullable=False),
    sa.Column('fame', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_places_lat_lng', 'places', ['lat', 'lng'], unique=False)
    op.create_table('stops',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('trip_id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=60), nullable=False),
    sa.Column('lat', sa.Double(), nullable=False),
    sa.Column('lng', sa.Double(), nullable=False),
    sa.Column('arrived_at', sa.DateTime(timezone=True), nullable=True),
    sa.Column('plan_day', sa.Integer(), nullable=True),
    sa.Column('plan_time', sa.Time(), nullable=True),
    sa.Column('memo', sa.String(length=200), nullable=False),
    sa.Column('sort_order', sa.Integer(), nullable=False),
    sa.CheckConstraint('arrived_at is not null or plan_day is not null', name='stops_when'),
    sa.ForeignKeyConstraint(['trip_id'], ['trips.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_stops_trip_order', 'stops', ['trip_id', 'sort_order'], unique=False)
    op.add_column('photos', sa.Column('stop_id', sa.Integer(), nullable=True))
    op.add_column('photos', sa.Column('location_estimated', sa.Boolean(), server_default='false', nullable=False))
    op.create_index('ix_photos_stop_id', 'photos', ['stop_id'], unique=False)
    op.create_foreign_key('photos_stop_id_fkey', 'photos', 'stops', ['stop_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    op.drop_constraint('photos_stop_id_fkey', 'photos', type_='foreignkey')
    op.drop_index('ix_photos_stop_id', table_name='photos')
    op.drop_column('photos', 'location_estimated')
    op.drop_column('photos', 'stop_id')
    op.drop_index('ix_stops_trip_order', table_name='stops')
    op.drop_table('stops')
    op.drop_index('ix_places_lat_lng', table_name='places')
    op.drop_table('places')
    op.drop_index('ix_cities_lat_lng', table_name='cities')
    op.drop_table('cities')
