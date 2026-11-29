from sqlalchemy import text

def create_category(client, headers, name="Supplements"):
    response = client.post("/categories/", json={"name": name}, headers=headers)
    assert response.status_code == 201

    return response.json()

def create_product(client, headers, category_id, **overrides):
    payload = {
        "name": "Whey",
        "price": 100.0,
        "cost_price": 60.0,
        "stock_quantity": 10,
        "minimum_stock": 2,
        "category_id": category_id,
    }
    payload.update(overrides)

    response = client.post("/products/", json=payload, headers=headers)
    assert response.status_code == 201

    return response.json()

def register_movement(client, headers, product_id, movement_type, quantity, **extra):
    payload = {"product_id": product_id, "type": movement_type, "quantity": quantity}
    payload.update(extra)

    return client.post("/stock-movements/", json=payload, headers=headers)

def get_product(client, headers, product_id):
    products = client.get("/products/", headers=headers).json()

    return next(product for product in products if product["id"] == product_id)

def create_packaging(client, headers, name="Small bag"):
    response = client.post("/packagings/", json={"name": name}, headers=headers)
    assert response.status_code == 201

    return response.json()

def create_variation(client, headers, product_id, name="Blue"):
    response = client.post(
        f"/products/{product_id}/variations", json={"name": name}, headers=headers
    )
    assert response.status_code == 201

    return response.json()

def post_sale(client, headers, items, **extra):
    payload = {"items": items}
    payload.update(extra)

    return client.post("/sales/", json=payload, headers=headers)

def register_movement(client, headers, product_id, movement_type, quantity, **extra):
    payload = {"product_id": product_id, "type": movement_type, "quantity": quantity}

    # a manual exit always needs a reason; tests that care about it pass their own
    if movement_type == "out":
        payload["reason"] = "other"

    payload.update(extra)

    return client.post("/stock-movements/", json=payload, headers=headers)

def clear_cost(engine, product_id):
    # the API now requires a cost, but products created before that have none
    with engine.begin() as connection:
        connection.execute(
            text("UPDATE products SET cost_price = NULL WHERE id = :id"), {"id": product_id}
        )

def create_variation_type(client, headers, name="Tamanho", options=("P", "M", "G")):
    response = client.post(
        "/variation-types/",
        json={"name": name, "options": list(options)},
        headers=headers,
    )
    assert response.status_code == 201

    return response.json()