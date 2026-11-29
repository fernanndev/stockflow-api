"""create variation types and options

Revision ID: l4c1d7b0e2a8
Revises: k3b0c6a9d1f7
Create Date: 2026-11-30 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'l4c1d7b0e2a8'
down_revision: Union[str, Sequence[str], None] = 'k3b0c6a9d1f7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # only new tables: nothing that exists today is touched
    op.create_table('variation_types',
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.Column('store_id', sa.Integer(), nullable=False),
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['store_id'], ['stores.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('store_id', 'name', name='uq_variation_types_store_name')
    )
    op.create_index(op.f('ix_variation_types_store_id'), 'variation_types', ['store_id'], unique=False)

    op.create_table('variation_options',
    sa.Column('name', sa.String(length=50), nullable=False),
    sa.Column('position', sa.Integer(), nullable=False),
    sa.Column('type_id', sa.Integer(), nullable=False),
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['type_id'], ['variation_types.id'], ),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('type_id', 'name', name='uq_variation_options_type_name')
    )
    op.create_index(op.f('ix_variation_options_type_id'), 'variation_options', ['type_id'], unique=False)

    op.create_table('variation_option_links',
    sa.Column('variation_id', sa.Integer(), nullable=False),
    sa.Column('option_id', sa.Integer(), nullable=False),
    sa.ForeignKeyConstraint(['variation_id'], ['variations.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['option_id'], ['variation_options.id'], ),
    sa.PrimaryKeyConstraint('variation_id', 'option_id')
    )


def downgrade() -> None:
    op.drop_table('variation_option_links')
    op.drop_index(op.f('ix_variation_options_type_id'), table_name='variation_options')
    op.drop_table('variation_options')
    op.drop_index(op.f('ix_variation_types_store_id'), table_name='variation_types')
    op.drop_table('variation_types')