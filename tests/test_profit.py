from tests.helpers import clear_cost, create_category, create_product, get_product

def test_unit_profit_is_price_minus_cost(client, auth_headers):
    category = create_category(client, auth_headers)

    product = create_product(
        client, auth_headers, category["id"], price=100.0, cost_price=60.0
    )

    assert product["unit_profit"] == 40.0

def test_unit_profit_is_unknown_without_a_cost(client, auth_headers, engine):
    category = create_category(client, auth_headers)
    product = create_product(client, auth_headers, category["id"])
    clear_cost(engine, product["id"])

    product = get_product(client, auth_headers, product["id"])

    assert product["cost_price"] is None
    assert product["unit_profit"] is None

def test_projected_profit_only_counts_products_with_a_cost(client, auth_headers, engine):
    category = create_category(client, auth_headers)
    create_product(
        client, auth_headers, category["id"], name="With cost",
        price=100.0, cost_price=60.0, stock_quantity=2,
    )
    no_cost = create_product(
        client, auth_headers, category["id"], name="No cost",
        price=50.0, stock_quantity=10
    )
    clear_cost(engine, no_cost["id"])

    dashboard = client.get("/reports/dashboard", headers=auth_headers).json()

    assert dashboard["projected_profit"] == 80.0

def test_the_cost_is_saved_when_the_product_is_created(client, auth_headers):
    category = create_category(client, auth_headers)

    product = create_product(
        client, auth_headers, category["id"], price=100.0, cost_price=35.5
    )

    assert product["cost_price"] == 35.5
    assert product["unit_profit"] == 64.5


def test_a_product_cannot_be_created_without_a_cost(client, auth_headers):
    category = create_category(client, auth_headers)

    response = client.post(
        "/products/",
        json={"name": "No cost", "price": 10.0, "category_id": category["id"]},
        headers=auth_headers,
    )

    assert response.status_code == 422


def test_a_negative_cost_is_rejected_and_zero_is_accepted(client, auth_headers):
    category = create_category(client, auth_headers)
    payload = {"name": "Gift", "price": 10.0, "category_id": category["id"]}

    negative = client.post("/products/", json={**payload, "cost_price": -1}, headers=auth_headers)
    zero = client.post("/products/", json={**payload, "cost_price": 0}, headers=auth_headers)

    assert negative.status_code == 422
    assert zero.status_code == 201
    assert zero.json()["unit_profit"] == 10.0


def test_a_product_cannot_be_updated_without_a_cost(client, auth_headers):
    category = create_category(client, auth_headers)
    product = create_product(client, auth_headers, category["id"])

    response = client.put(
        f"/products/{product['id']}",
        json={"name": "Renamed", "price": 10.0, "size": None, "category_id": category["id"]},
        headers=auth_headers,
    )

    assert response.status_code == 422
    