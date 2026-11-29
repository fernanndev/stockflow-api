from tests.helpers import (
    create_category,
    create_product,
    create_variation,
    create_variation_type,
    get_product,
)
from tests.test_variation_generation import generate, selection
from tests.test_store_scope import create_store, in_store


def suggestions(client, headers, product_id):
    response = client.get(f"/products/{product_id}/variations/conversion", headers=headers)
    assert response.status_code == 200

    return {item["name"]: item for item in response.json()}


def convert(client, headers, product_id, items):
    return client.post(
        f"/products/{product_id}/variations/convert", json={"items": items}, headers=headers
    )


def setup(client, headers):
    category = create_category(client, headers, "Roupas")
    product = create_product(client, headers, category["id"], name="Calça", stock_quantity=0)
    size = create_variation_type(client, headers, "Tamanho", ["P", "M", "G"])
    color = create_variation_type(client, headers, "Cor", ["Preta", "Branca", "Azul", "Azul Marinho"])

    return product, size, color


def ids_of(*types_and_names):
    ids = []

    for variation_type, name in types_and_names:
        ids.append(next(o["id"] for o in variation_type["options"] if o["name"] == name))

    return ids


def test_a_typed_name_is_recognized_as_its_options(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "G Preta")

    found = suggestions(client, auth_headers, product["id"])["G Preta"]

    assert found["variation_id"] == old["id"]
    assert found["matched"] is True
    assert found["option_ids"] == ids_of((size, "G"), (color, "Preta"))


def test_the_order_case_accents_and_separators_do_not_matter(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    for name in ["preta g", "g/PRETA", "G - Preta", "M, Branca"]:
        create_variation(client, auth_headers, product["id"], name)

    found = suggestions(client, auth_headers, product["id"])

    assert all(item["matched"] for item in found.values())
    assert found["preta g"]["option_ids"] == ids_of((size, "G"), (color, "Preta"))
    assert found["M, Branca"]["option_ids"] == ids_of((size, "M"), (color, "Branca"))


def test_an_option_with_two_words_wins_over_a_shorter_one(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    create_variation(client, auth_headers, product["id"], "M Azul Marinho")
    create_variation(client, auth_headers, product["id"], "M Azul")

    found = suggestions(client, auth_headers, product["id"])

    assert found["M Azul Marinho"]["option_ids"] == ids_of((size, "M"), (color, "Azul Marinho"))
    assert found["M Azul"]["option_ids"] == ids_of((size, "M"), (color, "Azul"))


def test_a_name_that_is_not_fully_understood_is_not_matched(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    create_variation(client, auth_headers, product["id"], "G Dourada")
    create_variation(client, auth_headers, product["id"], "Dourada")

    found = suggestions(client, auth_headers, product["id"])

    assert found["G Dourada"]["matched"] is False
    # what was understood is still offered, to pre-fill the screen
    assert found["G Dourada"]["option_ids"] == ids_of((size, "G"))
    assert found["Dourada"]["matched"] is False
    assert found["Dourada"]["option_ids"] == []


def test_two_options_of_the_same_type_are_not_matched(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    create_variation(client, auth_headers, product["id"], "Preta Branca")

    found = suggestions(client, auth_headers, product["id"])["Preta Branca"]

    assert found["matched"] is False


def test_a_word_that_is_an_option_of_two_types_is_ambiguous(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    create_variation_type(client, auth_headers, "Estampa", ["Preta"])
    create_variation(client, auth_headers, product["id"], "G Preta")

    assert suggestions(client, auth_headers, product["id"])["G Preta"]["matched"] is False


def test_the_default_and_already_converted_variations_are_not_suggested(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    generate(client, auth_headers, product["id"], selection((size, ["P"]), (color, ["Preta"])))
    create_variation(client, auth_headers, product["id"], "G Branca")

    found = suggestions(client, auth_headers, product["id"])

    assert list(found) == ["G Branca"]


def test_the_suggestion_can_be_applied(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "preta g")

    response = convert(
        client,
        auth_headers,
        product["id"],
        [{"variation_id": old["id"], "option_ids": ids_of((size, "G"), (color, "Preta"))}],
    )

    assert response.status_code == 200
    assert response.json()["converted"] == 1
    updated = get_product(client, auth_headers, product["id"])
    converted = next(v for v in updated["variations"] if v["id"] == old["id"])
    assert converted["name"] == "G / Preta"
    assert [(o["type_name"], o["name"]) for o in converted["options"]] == [
        ("Tamanho", "G"),
        ("Cor", "Preta"),
    ]


def test_converting_keeps_the_stock_and_the_history(client, auth_headers):
    from tests.helpers import register_movement

    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "G Preta")
    register_movement(client, auth_headers, product["id"], "in", 6, variation_id=old["id"])

    convert(
        client,
        auth_headers,
        product["id"],
        [{"variation_id": old["id"], "option_ids": ids_of((size, "G"), (color, "Preta"))}],
    )

    updated = get_product(client, auth_headers, product["id"])
    converted = next(v for v in updated["variations"] if v["id"] == old["id"])
    assert converted["stock_quantity"] == 6
    movements = client.get("/stock-movements/", headers=auth_headers).json()
    assert any(m["quantity"] == 6 for m in movements)


def test_after_converting_the_generator_does_not_duplicate_it(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "preta g")
    convert(
        client,
        auth_headers,
        product["id"],
        [{"variation_id": old["id"], "option_ids": ids_of((size, "G"), (color, "Preta"))}],
    )

    result = generate(
        client, auth_headers, product["id"], selection((size, ["G"]), (color, ["Preta", "Branca"]))
    ).json()

    assert result["created"] == 1
    assert result["skipped"] == 1


def test_several_variations_are_converted_together(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    first = create_variation(client, auth_headers, product["id"], "P Preta")
    second = create_variation(client, auth_headers, product["id"], "M Branca")

    response = convert(
        client,
        auth_headers,
        product["id"],
        [
            {"variation_id": first["id"], "option_ids": ids_of((size, "P"), (color, "Preta"))},
            {"variation_id": second["id"], "option_ids": ids_of((size, "M"), (color, "Branca"))},
        ],
    )

    assert response.json()["converted"] == 2
    assert sorted(v["name"] for v in response.json()["variations"]) == [
        "M / Branca",
        "P / Preta",
        "Padrão",
    ]


def test_invalid_conversions_are_rejected_and_change_nothing(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "G Preta")
    other_product = create_product(client, auth_headers, product["category"]["id"], name="Other")
    foreign = create_variation(client, auth_headers, other_product["id"], "G Preta")
    good = ids_of((size, "G"), (color, "Preta"))

    two_of_a_type = convert(
        client,
        auth_headers,
        product["id"],
        [{"variation_id": old["id"], "option_ids": ids_of((color, "Preta"), (color, "Branca"))}],
    )
    unknown_option = convert(
        client, auth_headers, product["id"], [{"variation_id": old["id"], "option_ids": [9999]}]
    )
    other_variation = convert(
        client, auth_headers, product["id"], [{"variation_id": foreign["id"], "option_ids": good}]
    )
    twice = convert(
        client,
        auth_headers,
        product["id"],
        [
            {"variation_id": old["id"], "option_ids": good},
            {"variation_id": old["id"], "option_ids": good},
        ],
    )
    nothing = convert(client, auth_headers, product["id"], [])
    unknown_product = convert(client, auth_headers, 9999, [{"variation_id": 1, "option_ids": good}])

    assert two_of_a_type.status_code == 400
    assert unknown_option.status_code == 400
    assert other_variation.status_code == 400
    assert twice.status_code == 400
    assert nothing.status_code == 422
    assert unknown_product.status_code == 400
    assert sorted(
        v["name"] for v in get_product(client, auth_headers, product["id"])["variations"]
    ) == ["G Preta", "Padrão"]


def test_a_converted_variation_cannot_be_converted_again(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "G Preta")
    items = [{"variation_id": old["id"], "option_ids": ids_of((size, "G"), (color, "Preta"))}]
    convert(client, auth_headers, product["id"], items)

    again = convert(client, auth_headers, product["id"], items)

    assert again.status_code == 400


def test_two_variations_cannot_end_up_with_the_same_combination(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    first = create_variation(client, auth_headers, product["id"], "G Preta")
    second = create_variation(client, auth_headers, product["id"], "Preta G")
    good = ids_of((size, "G"), (color, "Preta"))

    response = convert(
        client,
        auth_headers,
        product["id"],
        [
            {"variation_id": first["id"], "option_ids": good},
            {"variation_id": second["id"], "option_ids": good},
        ],
    )

    assert response.status_code == 400


def test_a_new_name_cannot_clash_with_an_existing_variation(client, auth_headers):
    product, size, color = setup(client, auth_headers)
    old = create_variation(client, auth_headers, product["id"], "G Preta")
    create_variation(client, auth_headers, product["id"], "G / Preta")

    response = convert(
        client,
        auth_headers,
        product["id"],
        [{"variation_id": old["id"], "option_ids": ids_of((size, "G"), (color, "Preta"))}],
    )

    assert response.status_code == 400


def test_conversion_only_sees_the_options_of_the_active_store(client, auth_headers, engine):
    store_a = in_store(auth_headers, create_store(engine, "Loja A"))
    store_b = in_store(auth_headers, create_store(engine, "Loja B"))
    category = create_category(client, store_a, "Roupas")
    product = create_product(client, store_a, category["id"])
    old = create_variation(client, store_a, product["id"], "G")
    size_a = create_variation_type(client, store_a, "Tamanho", ["G"])
    size_b = create_variation_type(client, store_b, "Tamanho", ["G"])

    assert suggestions(client, store_a, product["id"])["G"]["option_ids"] == ids_of((size_a, "G"))
    # the option of the other store is rejected, and the other store cannot see the product
    assert convert(
        client, store_a, product["id"],
        [{"variation_id": old["id"], "option_ids": ids_of((size_b, "G"))}],
    ).status_code == 400
    assert client.get(
        f"/products/{product['id']}/variations/conversion", headers=store_b
    ).status_code == 400
