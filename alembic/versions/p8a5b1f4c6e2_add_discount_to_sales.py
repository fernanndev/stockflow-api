"""add discount to sales

Revision ID: p8a5b1f4c6e2
Revises: o7f4a0e3b5d1
Create Date: 2026-12-03 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'p8a5b1f4c6e2'
down_revision: Union[str, Sequence[str], None] = 'o7f4a0e3b5d1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # the existing sales had no discount: zero keeps their totals exactly as they were
    op.add_column(
        'sales',
        sa.Column('discount', sa.Numeric(10, 2), nullable=False, server_default='0'),
    )


def downgrade() -> None:
    op.drop_column('sales', 'discount')
