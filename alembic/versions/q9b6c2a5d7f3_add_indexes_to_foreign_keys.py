"""add indexes to foreign keys used by the product list

Revision ID: q9b6c2a5d7f3
Revises: p8a5b1f4c6e2
Create Date: 2026-12-06 12:00:00.000000

The product list computes the stock and the date of the last sale of every product with
subqueries over lots and sale_items. Without an index on their foreign keys the database
reads the whole table once per product, so the list got much slower than the number of
products (5,000 products: 11 s before, 2 s after). Nothing is removed or changed: add-only.
"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'q9b6c2a5d7f3'
down_revision: Union[str, Sequence[str], None] = 'p8a5b1f4c6e2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# (table, column): the default name is ix_<table>_<column>, the same SQLAlchemy gives the models
INDEXES = [
    ("lots", "variation_id"),
    ("sale_items", "sale_id"),
    ("sale_items", "product_id"),
    ("sale_packagings", "sale_id"),
    ("sale_payments", "sale_id"),
    ("stock_movements", "product_id"),
    ("stock_movements", "variation_id"),
    ("stock_movements", "sale_id"),
]


def upgrade() -> None:
    for table, column in INDEXES:
        op.create_index(f"ix_{table}_{column}", table, [column])


def downgrade() -> None:
    for table, column in INDEXES:
        op.drop_index(f"ix_{table}_{column}", table_name=table)
