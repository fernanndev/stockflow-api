from tests.helpers import create_category, create_product, post_sale

ANA = {"customer_name": "Ana", "customer_phone": "11912345678"}


def make_product(client, headers):
    category = create_category(client, headers)
    return create_product(client, headers, category["id"], price=100.0, stock_quantity=50)


def set_rules(client, headers, **rules):
    body = {"enabled": True, "mode": "purchases", "threshold": 3, "percent": 10, **rules}

    assert client.put("/store/loyalty", json=body, headers=headers).status_code == 200


def buy(client, headers, product, quantity=1):
    return post_sale(
        client, headers, [{"product_id": product["id"], "quantity": quantity}], **ANA
    )


def ana(client, headers):
    return client.get("/customers/", headers=headers).json()[0]


def redeem(client, headers, customer_id):
    return client.post(f"/customers/{customer_id}/loyalty/redeem", headers=headers)


def test_there_is_no_progress_while_the_program_is_off(client, auth_headers):
    product = make_product(client, auth_headers)
    buy(client, auth_headers, product)

    assert ana(client, auth_headers)["loyalty"] is None


def test_progress_counts_purchases(client, auth_headers):
    set_rules(client, auth_headers)
    product = make_product(client, auth_headers)

    buy(client, auth_headers, product)
    buy(client, auth_headers, product)

    assert ana(client, auth_headers)["loyalty"] == {
        "mode": "purchases",
        "current": 2,
        "threshold": 3,
        "percent": 10,
        "eligible": False,
    }

    buy(client, auth_headers, product)

    assert ana(client, auth_headers)["loyalty"]["eligible"] is True


def test_progress_can_count_the_amount_spent(client, auth_headers):
    set_rules(client, auth_headers, mode="amount", threshold=250)
    product = make_product(client, auth_headers)

    buy(client, auth_headers, product, quantity=2)

    loyalty = ana(client, auth_headers)["loyalty"]
    assert loyalty["current"] == 200
    assert loyalty["eligible"] is False

    buy(client, auth_headers, product)

    loyalty = ana(client, auth_headers)["loyalty"]
    assert loyalty["current"] == 300
    assert loyalty["eligible"] is True


def test_canceled_and_gift_only_sales_do_not_count(client, auth_headers):
    set_rules(client, auth_headers, threshold=2)
    product = make_product(client, auth_headers)

    buy(client, auth_headers, product)

    canceled = buy(client, auth_headers, product).json()
    client.post(f"/sales/{canceled['id']}/cancel", headers=auth_headers)

    post_sale(
        client,
        auth_headers,
        [{"product_id": product["id"], "quantity": 1, "is_gift": True}],
        **ANA,
    )

    assert ana(client, auth_headers)["loyalty"]["current"] == 1


def test_using_the_benefit_starts_the_count_again(client, auth_headers):
    set_rules(client, auth_headers, threshold=2)
    product = make_product(client, auth_headers)

    buy(client, auth_headers, product)
    buy(client, auth_headers, product)

    response = redeem(client, auth_headers, ana(client, auth_headers)["id"])

    assert response.status_code == 200
    assert response.json()["loyalty"]["current"] == 0
    assert response.json()["loyalty"]["eligible"] is False

    # the old purchases are not counted again; the new ones are
    buy(client, auth_headers, product)

    assert ana(client, auth_headers)["loyalty"]["current"] == 1


def test_the_benefit_can_only_be_used_after_reaching_the_goal(client, auth_headers):
    set_rules(client, auth_headers, threshold=3)
    product = make_product(client, auth_headers)
    buy(client, auth_headers, product)

    response = redeem(client, auth_headers, ana(client, auth_headers)["id"])

    assert response.status_code == 400


def test_the_benefit_cannot_be_used_while_the_program_is_off(client, auth_headers):
    product = make_product(client, auth_headers)
    buy(client, auth_headers, product)

    response = redeem(client, auth_headers, ana(client, auth_headers)["id"])

    assert response.status_code == 400


def test_using_the_benefit_needs_login_and_a_known_customer(client, auth_headers):
    assert client.post("/customers/1/loyalty/redeem").status_code == 401
    assert redeem(client, auth_headers, 9999).status_code == 404