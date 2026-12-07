from sqlalchemy import inspect

# The product list runs a subquery per product over these tables (stock and last sale). Without
# an index on the foreign key the database reads the whole table for each product, and the list
# gets slower than the number of products (5,000 products took 11 seconds).
INDEXED_COLUMNS = [
    ("lots", "variation_id"),
    ("sale_items", "sale_id"),
    ("sale_items", "product_id"),
    ("sale_packagings", "sale_id"),
    ("sale_payments", "sale_id"),
    ("stock_movements", "product_id"),
    ("stock_movements", "variation_id"),
    ("stock_movements", "sale_id"),
]


def test_the_foreign_keys_used_by_the_product_list_are_indexed(engine):
    inspector = inspect(engine)

    for table, column in INDEXED_COLUMNS:
        indexed = [index["column_names"] for index in inspector.get_indexes(table)]

        assert [column] in indexed, f"{table}.{column} has no index"
