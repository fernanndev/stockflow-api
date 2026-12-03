from tests.helpers import create_category, create_product, post_sale

ANA = {"customer_name": "Ana", "customer_phone": "11912345678"}


def make_product(client, headers, **overrides):
    category = create_category(client, headers)

    values = {"price": 100.0, "cost_price": 40.0, "stock_quantity": 50, **overrides}

    return create_product(client, headers, category["id"], **values)


def sell(client, headers, product, quantity=1, **extra):
    # unpaid sales need a customer (credit), so Ana is the default buyer
    return post_sale(
        client,
        headers,
        [{"product_id": product["id"], "quantity": quantity}],
        **{**ANA, **extra},
    )


def set_loyalty(client, headers, **rules):
    body = {"enabled": True, "mode": "purchases", "threshold": 2, "percent": 10, **rules}

    assert client.put("/store/loyalty", json=body, headers=headers).status_code == 200


def test_a_sale_without_discount_is_unchanged(client, auth_headers):
    product = make_product(client, auth_headers)

    sale = sell(client, auth_headers, product, quantity=2).json()

    assert sale["subtotal"] == 200
    assert sale["discount"] == 0
    assert sale["total"] == 200


def test_a_percent_discount_is_taken_off_the_whole_sale(client, auth_headers):
    product = make_product(client, auth_headers)

    sale = sell(client, auth_headers, product, quantity=2, discount_percent=15).json()

    assert sale["subtotal"] == 200
    assert sale["discount"] == 30
    assert sale["total"] == 170
    assert sale["balance"] == 170


def test_a_discount_in_reais_is_taken_off_the_whole_sale(client, auth_headers):
    product = make_product(client, auth_headers)

    sale = sell(client, auth_headers, product, quantity=2, discount_amount=35.5).json()

    assert sale["discount"] == 35.5
    assert sale["total"] == 164.5


def test_the_percent_discount_is_rounded_to_cents(client, auth_headers):
    product = make_product(client, auth_headers, price=19.99)

    sale = sell(client, auth_headers, product, discount_percent=10).json()

    # 1.999 -> 2.00
    assert sale["discount"] == 2
    assert sale["total"] == 17.99


def test_gifts_are_not_part_of_the_discount(client, auth_headers):
    product = make_product(client, auth_headers)

    sale = post_sale(
        client,
        auth_headers,
        [
            {"product_id": product["id"], "quantity": 1},
            {"product_id": product["id"], "quantity": 1, "is_gift": True},
        ],
        discount_percent=50,
        **ANA,
    ).json()

    assert sale["subtotal"] == 100
    assert sale["discount"] == 50


def test_the_payments_are_checked_against_the_discounted_total(client, auth_headers):
    product = make_product(client, auth_headers)

    too_much = sell(
        client,
        auth_headers,
        product,
        discount_percent=10,
        payments=[{"amount": 100.0, "method": "pix"}],
    )

    assert too_much.status_code == 400

    exact = sell(
        client,
        auth_headers,
        product,
        discount_percent=10,
        payments=[{"amount": 90.0, "method": "pix"}],
    ).json()

    assert exact["balance"] == 0


def test_an_unpaid_part_after_the_discount_is_credit(client, auth_headers):
    product = make_product(client, auth_headers)

    sale = sell(
        client,
        auth_headers,
        product,
        discount_amount=10,
        payments=[{"amount": 50.0, "method": "pix"}],
    ).json()

    assert sale["balance"] == 40


def test_invalid_discounts_are_rejected(client, auth_headers):
    product = make_product(client, auth_headers)

    both = sell(client, auth_headers, product, discount_percent=10, discount_amount=5)
    zero = sell(client, auth_headers, product, discount_percent=0)
    above_100 = sell(client, auth_headers, product, discount_percent=101)
    negative = sell(client, auth_headers, product, discount_amount=-1)
    more_than_the_sale = sell(client, auth_headers, product, discount_amount=100.01)

    assert both.status_code == 422
    assert zero.status_code == 422
    assert above_100.status_code == 422
    assert negative.status_code == 422
    assert more_than_the_sale.status_code == 400


def test_a_refused_discount_keeps_the_stock(client, auth_headers):
    product = make_product(client, auth_headers)

    sell(client, auth_headers, product, discount_amount=500)

    products = client.get("/products/", headers=auth_headers).json()
    after = next(item for item in products if item["id"] == product["id"])

    assert after["stock_quantity"] == 50


def test_the_discount_is_out_of_the_revenue_and_shown_apart(client, auth_headers):
    product = make_product(client, auth_headers)

    sell(client, auth_headers, product, quantity=2, discount_percent=10)

    result = client.get("/reports/result", headers=auth_headers).json()

    # 200 - 20 of discount; the cost is still 2 x 40
    assert result["revenue"] == 180
    assert result["discounts_given"] == 20
    assert result["profit"] == 100


def test_a_canceled_sale_does_not_count_its_discount(client, auth_headers):
    product = make_product(client, auth_headers)

    sale = sell(client, auth_headers, product, discount_percent=10).json()
    client.post(f"/sales/{sale['id']}/cancel", headers=auth_headers)

    result = client.get("/reports/result", headers=auth_headers).json()

    assert result["discounts_given"] == 0


def test_the_customer_spent_what_was_charged(client, auth_headers):
    product = make_product(client, auth_headers)

    sell(client, auth_headers, product, quantity=2, discount_percent=25)

    customer = client.get("/customers/", headers=auth_headers).json()[0]

    assert customer["total_spent"] == 150


def test_the_sale_list_totals_follow_the_discount(client, auth_headers):
    product = make_product(client, auth_headers)

    sell(client, auth_headers, product, discount_amount=10, payments=[{"amount": 90.0, "method": "pix"}])

    listing = client.get("/sales/", headers=auth_headers).json()

    assert listing["total_sold"] == 90
    assert listing["total_open"] == 0


# ---- the discount as a loyalty benefit ----


def ana(client, headers):
    return client.get("/customers/", headers=headers).json()[0]


def test_the_loyalty_benefit_starts_the_count_again(client, auth_headers):
    set_loyalty(client, auth_headers, threshold=2)
    product = make_product(client, auth_headers)

    sell(client, auth_headers, product)
    sell(client, auth_headers, product)

    assert ana(client, auth_headers)["loyalty"]["eligible"] is True

    sale = sell(
        client,
        auth_headers,
        product,
        customer_id=ana(client, auth_headers)["id"],
        discount_percent=10,
        use_loyalty=True,
    )

    assert sale.status_code == 201
    assert sale.json()["discount"] == 10

    # the discounted sale does not count toward the next benefit
    loyalty = ana(client, auth_headers)["loyalty"]
    assert loyalty["current"] == 0
    assert loyalty["eligible"] is False

    sell(client, auth_headers, product)

    assert ana(client, auth_headers)["loyalty"]["current"] == 1


def test_the_loyalty_benefit_needs_a_customer_who_reached_the_goal(client, auth_headers):
    set_loyalty(client, auth_headers, threshold=3)
    product = make_product(client, auth_headers)
    sell(client, auth_headers, product)

    not_yet = sell(
        client,
        auth_headers,
        product,
        customer_id=ana(client, auth_headers)["id"],
        discount_percent=10,
        use_loyalty=True,
    )
    anonymous = sell(
        client,
        auth_headers,
        product,
        customer_name=None,
        customer_phone=None,
        discount_percent=10,
        use_loyalty=True,
    )

    assert not_yet.status_code == 400
    assert anonymous.status_code == 400

    # the refused sale left nothing behind
    assert ana(client, auth_headers)["purchases"] == 1


def test_the_loyalty_benefit_is_refused_while_the_program_is_off(client, auth_headers):
    product = make_product(client, auth_headers)
    sell(client, auth_headers, product)

    refused = sell(
        client,
        auth_headers,
        product,
        customer_id=ana(client, auth_headers)["id"],
        discount_percent=10,
        use_loyalty=True,
    )

    assert refused.status_code == 400
