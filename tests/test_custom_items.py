from tests.helpers import create_category, create_product, get_product, post_sale
from tests.test_result import get_result, pay


def custom(**overrides):
    return {"name": "Meia esportiva", "quantity": 1, "unit_price": 25.0, **overrides}


def test_an_unregistered_item_is_sold_without_touching_the_stock(client, auth_headers):
    category = create_category(client, auth_headers)
    whey = create_product(client, auth_headers, category["id"], price=100.0, stock_quantity=10)

    response = post_sale(
        client,
        auth_headers,
        [{"product_id": whey["id"], "quantity": 1}, custom(quantity=2)],
        payments=[pay(150.0)],
    )

    assert response.status_code == 201
    sale = response.json()
    assert sale["total"] == 150
    assert get_product(client, auth_headers, whey["id"])["stock_quantity"] == 9

    line = next(item for item in sale["items"] if item["product_name"] == "Meia esportiva")
    assert line["product_id"] is None
    assert line["quantity"] == 2
    assert line["unit_price"] == 25
    assert line["unit_cost"] is None


def test_an_item_without_a_name_is_called_item_avulso(client, auth_headers):
    response = post_sale(client, auth_headers, [{"quantity": 1, "unit_price": 10.0}], payments=[pay(10.0)])

    assert response.status_code == 201
    assert response.json()["items"][0]["product_name"] == "Item avulso"


def test_the_cost_of_an_unregistered_item_is_optional(client, auth_headers):
    post_sale(client, auth_headers, [custom()], payments=[pay(25.0)])
    post_sale(client, auth_headers, [custom(unit_cost=10.0)], payments=[pay(25.0)])

    result = get_result(client, auth_headers).json()

    assert result["revenue"] == 50
    assert result["items_without_cost"] == 1
    assert result["products_cost"] == 10


def test_an_unregistered_item_can_be_registered_as_a_product(client, auth_headers):
    category = create_category(client, auth_headers)

    response = post_sale(
        client,
        auth_headers,
        [custom(register_as_product=True, category_id=category["id"], unit_cost=12.0)],
        payments=[pay(25.0)],
    )

    assert response.status_code == 201
    line = response.json()["items"][0]
    assert line["product_id"] is not None
    assert line["variation_id"] is not None

    product = get_product(client, auth_headers, line["product_id"])
    assert product["name"] == "Meia esportiva"
    assert product["price"] == 25
    assert product["cost_price"] == 12
    assert product["stock_quantity"] == 0
    assert product["category"]["id"] == category["id"]


def test_registering_without_a_category_is_refused(client, auth_headers):
    response = post_sale(client, auth_headers, [custom(register_as_product=True)])

    assert response.status_code == 422


def test_a_refused_sale_does_not_leave_the_product_behind(client, auth_headers):
    category = create_category(client, auth_headers)

    # the payment is higher than the total, so the whole sale is rolled back
    response = post_sale(
        client,
        auth_headers,
        [custom(register_as_product=True, category_id=category["id"])],
        payments=[pay(9999.0)],
    )

    assert response.status_code == 400
    assert client.get("/products/", headers=auth_headers).json() == []


def test_an_unregistered_item_needs_a_price(client, auth_headers):
    response = post_sale(client, auth_headers, [{"name": "Meia", "quantity": 1}])

    assert response.status_code == 422


def test_an_unregistered_item_cannot_be_a_gift(client, auth_headers):
    response = post_sale(client, auth_headers, [custom(is_gift=True)])

    assert response.status_code == 422


def test_a_registered_item_cannot_carry_unregistered_fields(client, auth_headers):
    category = create_category(client, auth_headers)
    whey = create_product(client, auth_headers, category["id"])

    response = post_sale(
        client, auth_headers, [{"product_id": whey["id"], "quantity": 1, "name": "Other"}]
    )

    assert response.status_code == 422


def test_canceling_a_sale_with_an_unregistered_item_works(client, auth_headers):
    category = create_category(client, auth_headers)
    whey = create_product(client, auth_headers, category["id"], stock_quantity=10)

    sale = post_sale(
        client,
        auth_headers,
        [{"product_id": whey["id"], "quantity": 2}, custom()],
        payments=[pay(225.0)],
    ).json()

    response = client.post(f"/sales/{sale['id']}/cancel", headers=auth_headers)

    assert response.status_code == 200
    assert get_product(client, auth_headers, whey["id"])["stock_quantity"] == 10
