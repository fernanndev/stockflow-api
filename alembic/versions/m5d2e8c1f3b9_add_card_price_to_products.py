"""add card price to products

Revision ID: m5d2e8c1f3b9
Revises: l4c1d7b0e2a8
Create Date: 2026-12-01 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'm5d2e8c1f3b9'
down_revision: Union[str, Sequence[str], None] = 'l4c1d7b0e2a8'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # nullable and without a default: the existing products stay exactly as they are
    op.add_column('products', sa.Column('card_price', sa.Numeric(precision=10, scale=2), nullable=True))


def downgrade() -> None:
    op.drop_column('products', 'card_price')