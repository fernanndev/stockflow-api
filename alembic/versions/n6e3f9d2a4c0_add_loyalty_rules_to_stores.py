"""add loyalty rules to stores

Revision ID: n6e3f9d2a4c0
Revises: m5d2e8c1f3b9
Create Date: 2026-12-01 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'n6e3f9d2a4c0'
down_revision: Union[str, Sequence[str], None] = 'm5d2e8c1f3b9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # server_default: the stores that already exist start with the program turned off
    op.add_column('stores', sa.Column('loyalty_enabled', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('stores', sa.Column('loyalty_mode', sa.Enum('PURCHASES', 'AMOUNT', name='loyaltymode', native_enum=False, length=20), server_default='PURCHASES', nullable=False))
    op.add_column('stores', sa.Column('loyalty_threshold', sa.Numeric(precision=10, scale=2), server_default='10', nullable=False))
    op.add_column('stores', sa.Column('loyalty_percent', sa.Numeric(precision=5, scale=2), server_default='10', nullable=False))


def downgrade() -> None:
    op.drop_column('stores', 'loyalty_percent')
    op.drop_column('stores', 'loyalty_threshold')
    op.drop_column('stores', 'loyalty_mode')
    op.drop_column('stores', 'loyalty_enabled')