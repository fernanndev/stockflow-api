from tests.helpers import (
    create_category,
    create_product,
    create_variation,
    create_variation_type,
    get_product,
    register_movement,
)
from tests.test_store_scope import create_store, in_store


def selection(*pairs):
    """[(type, [option names]), ...] -> the body the screen sends."""
    return {
        "types": [
            {
                "type_id": variation_type["id"],
                "option_ids": [
                    option["id"] for option in variation_type["options"] if option["name"] in names
                ],
            }
            for variation_type, names in pairs
        ]
    }


def generate(client, headers, product_id, body, preview=False):
    suffix = "/preview" if preview else ""

    return client.post(f"/products/{product_id}/variations/generate{suffix}", json=body, headers=headers)


def names(product):
    return sorted(variation["name"] for variation in product["variations"])


def setup_clothes(client, headers):
    category = create_category(client, headers, "Roupas")
    product = create_product(client, headers, category["id"], name="Calça", stock_quantity=0)
    size = create_variation_type(client, headers, "Tamanho", ["P", "M", "G"])
    color = create_variation_type(client, headers, "Cor", ["Preta", "Branca"])

    return product, size, color


def test_every_combination_of_two_types_is_created(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)

    response = generate(
        client, auth_headers, product["id"], selection((size, ["P", "G"]), (color, ["Preta", "Branca"]))
    )

    assert response.status_code == 201
    result = response.json()
    assert result["created"] == 4
    assert result["skipped"] == 0
    assert sorted(v["name"] for v in result["variations"]) == [
        "G / Branca",
        "G / Preta",
        "P / Branca",
        "P / Preta",
    ]
    assert all(v["stock_quantity"] == 0 for v in result["variations"])


def test_the_name_follows_the_order_the_types_were_created_not_the_order_sent(
    client, auth_headers
):
    product, size, color = setup_clothes(client, auth_headers)

    # the color is sent first, but "Tamanho" was created first
    response = generate(
        client, auth_headers, product["id"], selection((color, ["Preta"]), (size, ["M"]))
    )

    assert [v["name"] for v in response.json()["variations"]] == ["M / Preta"]


def test_a_variation_shows_its_options_with_their_types(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((color, ["Preta"]), (size, ["M"])))

    variation = get_product(client, auth_headers, product["id"])["variations"][0]

    assert [(o["type_name"], o["name"]) for o in variation["options"]] == [
        ("Tamanho", "M"),
        ("Cor", "Preta"),
    ]


def test_a_single_type_also_works(client, auth_headers):
    product, size, _ = setup_clothes(client, auth_headers)

    response = generate(client, auth_headers, product["id"], selection((size, ["P", "M", "G"])))

    assert response.json()["created"] == 3
    assert names(get_product(client, auth_headers, product["id"])) == ["G", "M", "P"]


def test_generating_again_only_creates_the_missing_combinations(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"])))

    response = generate(
        client, auth_headers, product["id"], selection((size, ["P", "M"]), (color, ["Preta"]))
    )

    assert response.json()["created"] == 1
    assert response.json()["skipped"] == 1
    assert names(get_product(client, auth_headers, product["id"])) == ["M / Preta", "P / Preta"]


def test_existing_stock_is_never_touched_by_a_new_generation(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    first = generate(
        client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"]))
    ).json()["variations"][0]
    register_movement(client, auth_headers, product["id"], "in", 7, variation_id=first["id"])

    generate(client, auth_headers, product["id"], selection((size, ["P", "M"]), (color, ["Preta"])))

    updated = get_product(client, auth_headers, product["id"])
    stock = {v["name"]: v["stock_quantity"] for v in updated["variations"]}
    assert stock["P / Preta"] == 7
    assert stock["M / Preta"] == 0


def test_an_old_variation_with_the_same_name_is_not_duplicated(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    create_variation(client, auth_headers, product["id"], "p / preta")

    response = generate(
        client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"]))
    )

    assert response.json()["created"] == 0
    assert response.json()["skipped"] == 1


def test_the_empty_default_variation_is_replaced(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    body = selection((size, ["P"]), (color, ["Preta"]))

    preview = generate(client, auth_headers, product["id"], body, preview=True).json()
    result = generate(client, auth_headers, product["id"], body).json()

    assert preview["removes_default"] is True
    assert result["removed_default"] is True
    assert names(get_product(client, auth_headers, product["id"])) == ["P / Preta"]


def test_the_default_variation_with_stock_is_kept(client, auth_headers):
    category = create_category(client, auth_headers, "Roupas")
    product = create_product(client, auth_headers, category["id"], stock_quantity=5)
    size = create_variation_type(client, auth_headers, "Tamanho", ["P"])

    result = generate(client, auth_headers, product["id"], selection((size, ["P"]))).json()

    assert result["removed_default"] is False
    assert names(get_product(client, auth_headers, product["id"])) == ["P", "Padrão"]


def test_the_default_variation_with_history_is_kept(client, auth_headers):
    category = create_category(client, auth_headers, "Roupas")
    product = create_product(client, auth_headers, category["id"], stock_quantity=5)
    register_movement(client, auth_headers, product["id"], "out", 5)
    size = create_variation_type(client, auth_headers, "Tamanho", ["P"])

    result = generate(client, auth_headers, product["id"], selection((size, ["P"]))).json()

    assert result["removed_default"] is False
    assert "Padrão" in names(get_product(client, auth_headers, product["id"]))


def test_the_preview_shows_what_would_happen_without_saving(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"])))

    preview = generate(
        client,
        auth_headers,
        product["id"],
        selection((size, ["P", "M"]), (color, ["Preta", "Branca"])),
        preview=True,
    ).json()

    assert preview["total"] == 4
    assert preview["to_create"] == 3
    assert preview["existing"] == 1
    assert [(v["name"], v["exists"]) for v in preview["variations"]] == [
        ("P / Preta", True),
        ("P / Branca", False),
        ("M / Preta", False),
        ("M / Branca", False),
    ]
    assert names(get_product(client, auth_headers, product["id"])) == ["P / Preta"]


def test_too_many_combinations_are_rejected(client, auth_headers):
    category = create_category(client, auth_headers, "Roupas")
    product = create_product(client, auth_headers, category["id"])
    big = create_variation_type(client, auth_headers, "Numero", [str(n) for n in range(20)])
    other = create_variation_type(client, auth_headers, "Letra", [chr(97 + n) for n in range(20)])

    response = generate(
        client,
        auth_headers,
        product["id"],
        selection((big, [str(n) for n in range(20)]), (other, [chr(97 + n) for n in range(20)])),
    )

    assert response.status_code == 400
    assert "Too many combinations" in response.json()["detail"]


def test_invalid_selections_are_rejected(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    size_option = size["options"][0]["id"]
    color_option = color["options"][0]["id"]

    empty = generate(client, auth_headers, product["id"], {"types": []})
    no_options = generate(
        client, auth_headers, product["id"], {"types": [{"type_id": size["id"], "option_ids": []}]}
    )
    repeated_type = generate(
        client,
        auth_headers,
        product["id"],
        {
            "types": [
                {"type_id": size["id"], "option_ids": [size_option]},
                {"type_id": size["id"], "option_ids": [size_option]},
            ]
        },
    )
    repeated_option = generate(
        client,
        auth_headers,
        product["id"],
        {"types": [{"type_id": size["id"], "option_ids": [size_option, size_option]}]},
    )
    wrong_option = generate(
        client,
        auth_headers,
        product["id"],
        {"types": [{"type_id": size["id"], "option_ids": [color_option]}]},
    )
    unknown_type = generate(
        client, auth_headers, product["id"], {"types": [{"type_id": 999, "option_ids": [1]}]}
    )
    unknown_product = generate(client, auth_headers, 999, selection((size, ["P"])))

    assert empty.status_code == 422
    assert no_options.status_code == 422
    assert repeated_type.status_code == 400
    assert repeated_option.status_code == 400
    assert wrong_option.status_code == 400
    assert unknown_type.status_code == 400
    assert unknown_product.status_code == 400
    assert names(get_product(client, auth_headers, product["id"])) == ["Padrão"]


def test_types_and_options_in_use_cannot_be_deleted(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"])))

    types = {t["name"]: t for t in client.get("/variation-types/", headers=auth_headers).json()}
    used = next(o for o in types["Tamanho"]["options"] if o["name"] == "P")
    unused = next(o for o in types["Tamanho"]["options"] if o["name"] == "M")

    assert used["usage_count"] == 1
    assert unused["usage_count"] == 0
    assert types["Tamanho"]["usage_count"] == 1
    assert client.delete(f"/variation-options/{used['id']}", headers=auth_headers).status_code == 400
    assert client.delete(f"/variation-options/{unused['id']}", headers=auth_headers).status_code == 204
    assert client.delete(f"/variation-types/{size['id']}", headers=auth_headers).status_code == 400


def test_renaming_an_option_renames_the_variations_made_from_it(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"])))
    preta = color["options"][0]

    response = client.put(
        f"/variation-options/{preta['id']}", json={"name": "Preto"}, headers=auth_headers
    )

    assert response.status_code == 200
    assert names(get_product(client, auth_headers, product["id"])) == ["P / Preto"]


def test_renaming_an_option_cannot_create_a_duplicate_name(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"])))
    create_variation(client, auth_headers, product["id"], "P / Preto")
    preta = color["options"][0]

    response = client.put(
        f"/variation-options/{preta['id']}", json={"name": "Preto"}, headers=auth_headers
    )

    assert response.status_code == 400
    assert "P / Preta" in names(get_product(client, auth_headers, product["id"]))


def test_a_deleted_variation_frees_its_options(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    result = generate(
        client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"]))
    ).json()
    variation = result["variations"][0]

    deleted = client.delete(f"/variations/{variation['id']}", headers=auth_headers)

    # a product needs at least one variation, so make another first
    assert deleted.status_code == 400
    other = create_variation(client, auth_headers, product["id"], "Other")
    assert client.delete(f"/variations/{variation['id']}", headers=auth_headers).status_code == 204
    types = {t["name"]: t for t in client.get("/variation-types/", headers=auth_headers).json()}
    assert types["Tamanho"]["usage_count"] == 0
    assert other["name"] == "Other"


def test_generation_is_limited_to_the_active_store(client, auth_headers, engine):
    store_a = in_store(auth_headers, create_store(engine, "Loja A"))
    store_b = in_store(auth_headers, create_store(engine, "Loja B"))
    category = create_category(client, store_a, "Roupas")
    product = create_product(client, store_a, category["id"])
    size_b = create_variation_type(client, store_b, "Tamanho", ["P"])
    size_a = create_variation_type(client, store_a, "Tamanho", ["P"])

    # a type of another store cannot be used, and another store cannot touch the product
    assert generate(client, store_a, product["id"], selection((size_b, ["P"]))).status_code == 400
    assert generate(client, store_b, product["id"], selection((size_b, ["P"]))).status_code == 400
    assert generate(client, store_a, product["id"], selection((size_a, ["P"]))).status_code == 201


def test_the_product_list_shows_the_options_of_every_variation(client, auth_headers):
    product, size, color = setup_clothes(client, auth_headers)
    generate(
        client, auth_headers, product["id"], selection((size, ["P", "M"]), (color, ["Preta", "Branca"]))
    )

    listed = client.get("/products/", headers=auth_headers).json()[0]

    assert len(listed["variations"]) == 4
    assert all(len(variation["options"]) == 2 for variation in listed["variations"])
