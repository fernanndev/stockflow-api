"""add loyalty reset date to customers

Revision ID: o7f4a0e3b5d1
Revises: n6e3f9d2a4c0
Create Date: 2026-12-03 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'o7f4a0e3b5d1'
down_revision: Union[str, Sequence[str], None] = 'n6e3f9d2a4c0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # nullable: the existing customers count from their first purchase
    op.add_column('customers', sa.Column('loyalty_reset_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('customers', 'loyalty_reset_at')