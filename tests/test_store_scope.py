from sqlalchemy.orm import sessionmaker

from app.models.store import Store
from tests.helpers import create_product


def create_store(engine, name):
    with sessionmaker(bind=engine)() as session:
        store = Store(name=name)
        session.add(store)
        session.commit()

        return store.id


def in_store(headers, store_id):
    return {**headers, "X-Store-Id": str(store_id)}


def post_category(client, headers, name="Suplementos"):
    return client.post("/categories/", json={"name": name}, headers=headers)


def test_each_store_only_sees_its_own_categories(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")

    assert post_category(client, in_store(auth_headers, store_a)).status_code == 201

    in_a = client.get("/categories/", headers=in_store(auth_headers, store_a)).json()
    in_b = client.get("/categories/", headers=in_store(auth_headers, store_b)).json()
    without_header = client.get("/categories/", headers=auth_headers).json()

    assert [category["name"] for category in in_a] == ["Suplementos"]
    assert in_b == []
    # no header = the first store, which is store A
    assert [category["name"] for category in without_header] == ["Suplementos"]


def test_the_same_category_name_can_exist_in_two_stores_but_not_twice_in_one(
    client, auth_headers, engine
):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")

    assert post_category(client, in_store(auth_headers, store_a)).status_code == 201
    assert post_category(client, in_store(auth_headers, store_b)).status_code == 201

    duplicated = post_category(client, in_store(auth_headers, store_a))

    assert duplicated.status_code == 400
    assert duplicated.json()["detail"] == "Category already created."


def test_a_store_cannot_change_or_delete_a_category_of_another_store(
    client, auth_headers, engine
):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    category = post_category(client, in_store(auth_headers, store_a)).json()
    from_b = in_store(auth_headers, store_b)

    renamed = client.put(
        f"/categories/{category['id']}", json={"name": "Hacked"}, headers=from_b
    )
    deleted = client.delete(f"/categories/{category['id']}", headers=from_b)

    assert renamed.status_code == 400
    assert renamed.json()["detail"] == "Category not found."
    assert deleted.status_code == 400

    # it is still there, untouched
    in_a = client.get("/categories/", headers=in_store(auth_headers, store_a)).json()
    assert [item["name"] for item in in_a] == ["Suplementos"]


def test_an_unknown_store_is_rejected_and_login_is_still_required(client, auth_headers):
    unknown = client.get("/categories/", headers=in_store(auth_headers, 9999))

    assert unknown.status_code == 404
    assert unknown.json()["detail"] == "Store not found."
    assert client.get("/categories/", headers={"X-Store-Id": "1"}).status_code == 401


def test_a_product_can_only_use_a_category_of_its_own_store(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    category = post_category(client, in_store(auth_headers, store_a)).json()

    from_b = client.post(
        "/products/",
        json={"name": "Whey", "price": 100.0, "cost_price": 1.0, "category_id": category["id"]},
        headers=in_store(auth_headers, store_b),
    )

    assert from_b.status_code == 400
    assert from_b.json()["detail"] == "Category not found."

    # in its own store the same request works
    assert create_product(
        client, in_store(auth_headers, store_a), category["id"]
    )["name"] == "Whey"


def make_product(client, headers, store_id, name="Whey", category="Suplementos", **extra):
    """A product in the given store (its category is created there too)."""
    scoped = in_store(headers, store_id)
    category_id = post_category(client, scoped, category).json()["id"]

    return create_product(client, scoped, category_id, name=name, **extra)


def test_each_store_only_sees_its_own_products(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    product = make_product(client, auth_headers, store_a)
    from_b = in_store(auth_headers, store_b)
    category_b = post_category(client, from_b).json()

    in_a = client.get("/products/", headers=in_store(auth_headers, store_a)).json()
    in_b = client.get("/products/", headers=from_b).json()

    assert [item["name"] for item in in_a] == ["Whey"]
    assert in_b == []

    updated = client.put(
        f"/products/{product['id']}",
        json={"name": "Hacked", "price": 2.0, "cost_price": 1.0, "size": None, "category_id": category_b["id"]},
        headers=from_b,
    )
    deleted = client.delete(f"/products/{product['id']}", headers=from_b)

    assert updated.status_code == 400
    assert updated.json()["detail"] == "Product not found."
    assert deleted.status_code == 400

    # it is still there, untouched
    in_a = client.get("/products/", headers=in_store(auth_headers, store_a)).json()
    assert [item["name"] for item in in_a] == ["Whey"]


def test_the_same_barcode_can_be_used_in_two_stores_but_not_twice_in_one(
    client, auth_headers, engine
):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")

    first = make_product(client, auth_headers, store_a, name="A", barcode="7890001")
    make_product(client, auth_headers, store_b, name="B", barcode="7890001")

    duplicated = client.post(
        "/products/",
        json={
            "name": "C",
            "price": 2.0,
            "cost_price": 1.0,
            "category_id": first["category"]["id"],
            "barcode": "7890001",
        },
        headers=in_store(auth_headers, store_a),
    )

    assert duplicated.status_code == 400
    assert duplicated.json()["detail"].startswith("This barcode already belongs to")


def test_variations_and_lots_of_another_store_are_not_reachable(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    product = make_product(client, auth_headers, store_a, stock_quantity=5)
    variation = product["variations"][0]
    lot = variation["lots"][0]
    from_b = in_store(auth_headers, store_b)

    created = client.post(
        f"/products/{product['id']}/variations", json={"name": "Big"}, headers=from_b
    )
    renamed = client.put(f"/variations/{variation['id']}", json={"name": "Hacked"}, headers=from_b)
    deleted = client.delete(f"/variations/{variation['id']}", headers=from_b)
    lot_changed = client.put(
        f"/lots/{lot['id']}", json={"quantity": 99, "expiration_date": None}, headers=from_b
    )

    assert created.status_code == 400
    assert created.json()["detail"] == "Product not found."
    assert renamed.json()["detail"] == "Variation not found."
    assert deleted.status_code == 400
    assert lot_changed.json()["detail"] == "Lot not found."


def test_stock_movements_and_sales_only_use_products_of_the_active_store(
    client, auth_headers, engine
):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    product = make_product(client, auth_headers, store_a, stock_quantity=5)
    from_b = in_store(auth_headers, store_b)

    movement = client.post(
        "/stock-movements/",
        json={"product_id": product["id"], "type": "in", "quantity": 3},
        headers=from_b,
    )
    sale = client.post(
        "/sales/",
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "payments": [{"amount": 100.0, "method": "pix"}],
        },
        headers=from_b,
    )

    assert movement.status_code == 400
    assert movement.json()["detail"] == "Product not found."
    assert sale.status_code == 400
    assert sale.json()["detail"] == "Product not found."

    # the stock of store A did not move
    in_a = client.get("/products/", headers=in_store(auth_headers, store_a)).json()
    assert in_a[0]["stock_quantity"] == 5


def post_packaging(client, headers, name="Sacola", **extra):
    return client.post("/packagings/", json={"name": name, **extra}, headers=headers)


def test_each_store_has_its_own_packagings(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    from_a = in_store(auth_headers, store_a)
    from_b = in_store(auth_headers, store_b)

    packaging = post_packaging(client, from_a).json()

    assert [item["name"] for item in client.get("/packagings/", headers=from_a).json()] == ["Sacola"]
    assert client.get("/packagings/", headers=from_b).json() == []

    # the same name is fine in another store, but not twice in the same one
    assert post_packaging(client, from_b).status_code == 201
    assert post_packaging(client, from_a).status_code == 400

    other = [
        client.put(f"/packagings/{packaging['id']}", json={"name": "Hacked"}, headers=from_b),
        client.post(
            f"/packagings/{packaging['id']}/purchases",
            json={"quantity": 5, "total_cost": 10.0},
            headers=from_b,
        ),
        client.delete(f"/packagings/{packaging['id']}", headers=from_b),
    ]

    for response in other:
        assert response.status_code == 400
        assert response.json()["detail"] == "Packaging not found."

    # still untouched in its own store
    assert [item["name"] for item in client.get("/packagings/", headers=from_a).json()] == ["Sacola"]


def test_each_store_only_sees_its_own_stock_movements(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    product = make_product(client, auth_headers, store_a, stock_quantity=5)
    from_a = in_store(auth_headers, store_a)
    from_b = in_store(auth_headers, store_b)

    entry = client.post(
        "/stock-movements/",
        json={"product_id": product["id"], "type": "in", "quantity": 3},
        headers=from_a,
    )

    assert entry.status_code == 201
    assert len(client.get("/stock-movements/", headers=from_a).json()) == 1
    assert client.get("/stock-movements/", headers=from_b).json() == []
    assert client.get(
        f"/stock-movements/?product_id={product['id']}", headers=from_b
    ).json() == []


def post_customer(client, headers, name="Ana", phone="11999990000"):
    return client.post("/customers/", json={"name": name, "phone": phone}, headers=headers)


def test_each_store_has_its_own_customers(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    from_a = in_store(auth_headers, store_a)
    from_b = in_store(auth_headers, store_b)

    customer = post_customer(client, from_a).json()

    assert [item["name"] for item in client.get("/customers/", headers=from_a).json()] == ["Ana"]
    assert client.get("/customers/", headers=from_b).json() == []

    # the same phone is fine in another store, but not twice in the same one
    assert post_customer(client, from_b).status_code == 201
    assert post_customer(client, from_a, name="Outra").status_code == 400

    other = [
        client.get(f"/customers/{customer['id']}", headers=in_store(auth_headers, create_store(engine, "Loja C"))),
        client.put(
            f"/customers/{customer['id']}",
            json={"name": "Hacked", "phone": "11888880000"},
            headers=in_store(auth_headers, create_store(engine, "Loja D")),
        ),
        client.delete(
            f"/customers/{customer['id']}",
            headers=in_store(auth_headers, create_store(engine, "Loja E")),
        ),
    ]

    for response in other:
        assert response.status_code in (400, 404)
        assert response.json()["detail"] == "Customer not found."


def test_each_store_only_sees_its_own_sales(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    from_a = in_store(auth_headers, store_a)
    from_b = in_store(auth_headers, store_b)
    product = make_product(client, auth_headers, store_a, stock_quantity=5)

    # a credit sale ("fiado") in store A: nothing paid
    sale = client.post(
        "/sales/",
        json={
            "items": [{"product_id": product["id"], "quantity": 1}],
            "customer_name": "Ana",
        },
        headers=from_a,
    )

    assert sale.status_code == 201
    sale_id = sale.json()["id"]

    assert len(client.get("/sales/", headers=from_a).json()["sales"]) == 1
    assert client.get("/sales/", headers=from_b).json()["sales"] == []
    assert len(client.get("/sales/open-credit", headers=from_a).json()) == 1
    assert client.get("/sales/open-credit", headers=from_b).json() == []

    other = [
        client.get(f"/sales/{sale_id}", headers=from_b),
        client.post(
            f"/sales/{sale_id}/payments", json={"amount": 10.0, "method": "pix"}, headers=from_b
        ),
        client.post(f"/sales/{sale_id}/cancel", headers=from_b),
    ]

    for response in other:
        assert response.status_code == 404
        assert response.json()["detail"] == "Sale not found."

    # a sale cannot use a customer of another store either
    customer = post_customer(client, from_a, name="Bia", phone="11777770000").json()
    product_b = make_product(client, auth_headers, store_b, name="Whey B", stock_quantity=5)
    stolen = client.post(
        "/sales/",
        json={
            "items": [{"product_id": product_b["id"], "quantity": 1}],
            "customer_id": customer["id"],
        },
        headers=from_b,
    )

    assert stolen.status_code == 400
    assert stolen.json()["detail"] == "Customer not found."


def test_the_dashboard_counts_only_the_active_store(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    make_product(client, auth_headers, store_a, price=10.0, stock_quantity=3)
    post_category(client, in_store(auth_headers, store_b), "Roupas")

    in_a = client.get("/reports/dashboard", headers=in_store(auth_headers, store_a)).json()
    in_b = client.get("/reports/dashboard", headers=in_store(auth_headers, store_b)).json()

    assert (in_a["total_products"], in_a["total_categories"], in_a["total_stock_value"]) == (1, 1, 30)
    assert (in_b["total_products"], in_b["total_categories"], in_b["total_stock_value"]) == (0, 1, 0)


def test_low_stock_is_listed_per_store(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    make_product(client, auth_headers, store_a, stock_quantity=1, minimum_stock=5)

    in_a = client.get("/reports/low_stock", headers=in_store(auth_headers, store_a)).json()
    in_b = client.get("/reports/low_stock", headers=in_store(auth_headers, store_b)).json()

    assert [item["name"] for item in in_a] == ["Whey"]
    assert in_b == []


def test_the_result_and_the_profit_belong_to_one_store(client, auth_headers, engine):
    store_a = create_store(engine, "Loja A")
    store_b = create_store(engine, "Loja B")
    product = make_product(
        client, auth_headers, store_a, price=100.0, cost_price=40.0, stock_quantity=5
    )

    sold = client.post(
        "/sales/",
        json={
            "items": [{"product_id": product["id"], "quantity": 2}],
            "payments": [{"amount": 200.0, "method": "pix"}],
        },
        headers=in_store(auth_headers, store_a),
    )

    assert sold.status_code == 201

    in_a = client.get("/reports/result", headers=in_store(auth_headers, store_a)).json()
    in_b = client.get("/reports/result", headers=in_store(auth_headers, store_b)).json()

    assert (in_a["revenue"], in_a["products_cost"], in_a["profit"]) == (200.0, 80.0, 120.0)
    assert (in_b["revenue"], in_b["products_cost"], in_b["profit"]) == (0, 0, 0)
