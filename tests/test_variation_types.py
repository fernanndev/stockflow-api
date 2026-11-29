from tests.helpers import create_variation_type
from tests.test_store_scope import create_store, in_store


def option_names(variation_type):
    return [option["name"] for option in variation_type["options"]]


def test_a_type_is_created_with_its_options_in_order(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Tamanho", ["P", "M", "G"])

    assert created["name"] == "Tamanho"
    assert option_names(created) == ["P", "M", "G"]
    assert created["usage_count"] == 0

    listed = client.get("/variation-types/", headers=auth_headers).json()

    assert [t["name"] for t in listed] == ["Tamanho"]
    assert option_names(listed[0]) == ["P", "M", "G"]


def test_a_type_can_be_created_without_options(client, auth_headers):
    response = client.post("/variation-types/", json={"name": "Cor"}, headers=auth_headers)

    assert response.status_code == 201
    assert response.json()["options"] == []


def test_a_type_name_is_unique_in_the_store_ignoring_case(client, auth_headers):
    create_variation_type(client, auth_headers, "Cor", [])

    duplicated = client.post("/variation-types/", json={"name": "cor"}, headers=auth_headers)

    assert duplicated.status_code == 400


def test_the_same_option_twice_in_a_new_type_is_rejected(client, auth_headers):
    response = client.post(
        "/variation-types/",
        json={"name": "Cor", "options": ["Preta", "preta"]},
        headers=auth_headers,
    )

    assert response.status_code == 400


def test_blank_names_are_rejected(client, auth_headers):
    blank_type = client.post("/variation-types/", json={"name": "   "}, headers=auth_headers)
    blank_option = client.post(
        "/variation-types/", json={"name": "Cor", "options": [" "]}, headers=auth_headers
    )

    assert blank_type.status_code == 422
    assert blank_option.status_code == 422


def test_a_type_can_be_renamed(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Cor", ["Preta"])

    response = client.put(
        f"/variation-types/{created['id']}", json={"name": "Cores"}, headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Cores"


def test_a_type_cannot_be_renamed_to_the_name_of_another(client, auth_headers):
    create_variation_type(client, auth_headers, "Cor", [])
    size = create_variation_type(client, auth_headers, "Tamanho", [])

    response = client.put(
        f"/variation-types/{size['id']}", json={"name": "COR"}, headers=auth_headers
    )

    assert response.status_code == 400


def test_a_new_option_goes_to_the_end_of_the_list(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Tamanho", ["P", "M"])

    response = client.post(
        f"/variation-types/{created['id']}/options", json={"name": "G"}, headers=auth_headers
    )

    assert response.status_code == 201
    assert response.json()["position"] == 2
    listed = client.get("/variation-types/", headers=auth_headers).json()
    assert option_names(listed[0]) == ["P", "M", "G"]


def test_an_option_name_is_unique_inside_its_type_only(client, auth_headers):
    size = create_variation_type(client, auth_headers, "Tamanho", ["P"])
    other = create_variation_type(client, auth_headers, "Peso", [])

    duplicated = client.post(
        f"/variation-types/{size['id']}/options", json={"name": "p"}, headers=auth_headers
    )
    in_other_type = client.post(
        f"/variation-types/{other['id']}/options", json={"name": "P"}, headers=auth_headers
    )

    assert duplicated.status_code == 400
    assert in_other_type.status_code == 201


def test_an_option_can_be_renamed(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Cor", ["Preta", "Branca"])
    option = created["options"][0]

    response = client.put(
        f"/variation-options/{option['id']}", json={"name": "Preto"}, headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Preto"

    clash = client.put(
        f"/variation-options/{option['id']}", json={"name": "branca"}, headers=auth_headers
    )

    assert clash.status_code == 400


def test_options_can_be_reordered(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Tamanho", ["P", "M", "G"])
    ids = {option["name"]: option["id"] for option in created["options"]}

    response = client.put(
        f"/variation-types/{created['id']}/options/order",
        json={"option_ids": [ids["G"], ids["P"], ids["M"]]},
        headers=auth_headers,
    )

    assert response.status_code == 200
    assert option_names(response.json()) == ["G", "P", "M"]
    listed = client.get("/variation-types/", headers=auth_headers).json()
    assert option_names(listed[0]) == ["G", "P", "M"]


def test_a_reorder_must_list_every_option_once(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Tamanho", ["P", "M", "G"])
    first, second, _ = [option["id"] for option in created["options"]]

    missing = client.put(
        f"/variation-types/{created['id']}/options/order",
        json={"option_ids": [first, second]},
        headers=auth_headers,
    )
    repeated = client.put(
        f"/variation-types/{created['id']}/options/order",
        json={"option_ids": [first, first, second]},
        headers=auth_headers,
    )

    assert missing.status_code == 400
    assert repeated.status_code == 400


def test_an_unused_option_and_an_unused_type_can_be_deleted(client, auth_headers):
    created = create_variation_type(client, auth_headers, "Tamanho", ["P", "M"])

    option_deleted = client.delete(
        f"/variation-options/{created['options'][0]['id']}", headers=auth_headers
    )
    type_deleted = client.delete(f"/variation-types/{created['id']}", headers=auth_headers)

    assert option_deleted.status_code == 204
    assert type_deleted.status_code == 204
    assert client.get("/variation-types/", headers=auth_headers).json() == []


def test_unknown_types_and_options_are_not_found(client, auth_headers):
    assert client.put(
        "/variation-types/999", json={"name": "X"}, headers=auth_headers
    ).status_code == 404
    assert client.delete("/variation-types/999", headers=auth_headers).status_code == 404
    assert client.post(
        "/variation-types/999/options", json={"name": "X"}, headers=auth_headers
    ).status_code == 404
    assert client.put(
        "/variation-options/999", json={"name": "X"}, headers=auth_headers
    ).status_code == 404
    assert client.delete("/variation-options/999", headers=auth_headers).status_code == 404


def test_types_require_login(client):
    assert client.get("/variation-types/").status_code == 401


def test_each_store_only_sees_its_own_types(client, auth_headers, engine):
    store_a = in_store(auth_headers, create_store(engine, "Loja A"))
    store_b = in_store(auth_headers, create_store(engine, "Loja B"))
    created = create_variation_type(client, store_a, "Tamanho", ["P", "M"])

    # the other store has none, can reuse the name, and cannot touch the first one
    assert client.get("/variation-types/", headers=store_b).json() == []
    assert create_variation_type(client, store_b, "Tamanho", ["G"])["id"] != created["id"]
    assert client.put(
        f"/variation-types/{created['id']}", json={"name": "Hack"}, headers=store_b
    ).status_code == 404
    assert client.delete(f"/variation-types/{created['id']}", headers=store_b).status_code == 404
    assert client.put(
        f"/variation-options/{created['options'][0]['id']}",
        json={"name": "Hack"},
        headers=store_b,
    ).status_code == 404
    assert client.post(
        f"/variation-types/{created['id']}/options", json={"name": "GG"}, headers=store_b
    ).status_code == 404