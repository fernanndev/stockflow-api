RULES = {"enabled": True, "mode": "amount", "threshold": 500, "percent": 10}


def test_loyalty_rules_start_turned_off(client, auth_headers):
    response = client.get("/store/loyalty", headers=auth_headers)

    assert response.status_code == 200
    assert response.json() == {
        "enabled": False,
        "mode": "purchases",
        "threshold": 10,
        "percent": 10,
    }


def test_loyalty_rules_require_login(client):
    assert client.get("/store/loyalty").status_code == 401
    assert client.put("/store/loyalty", json=RULES).status_code == 401


def test_the_owner_edits_the_rules(client, auth_headers):
    response = client.put("/store/loyalty", json=RULES, headers=auth_headers)

    assert response.status_code == 200
    assert response.json() == RULES

    assert client.get("/store/loyalty", headers=auth_headers).json() == RULES


def test_the_rules_are_not_in_the_public_store(client, auth_headers):
    client.put("/store/loyalty", json=RULES, headers=auth_headers)

    assert "loyalty_enabled" not in client.get("/store/").json()


def test_invalid_rules_are_rejected(client, auth_headers):
    bad_rules = [
        {**RULES, "threshold": 0},
        {**RULES, "percent": -1},
        {**RULES, "percent": 101},
        {**RULES, "mode": "points"},
        {**RULES, "mode": "purchases", "threshold": 2.5},  # purchases must be whole
    ]

    for bad in bad_rules:
        response = client.put("/store/loyalty", json=bad, headers=auth_headers)

        assert response.status_code == 422, bad


def test_the_suggested_percent_can_be_zero(client, auth_headers):
    # 0 = the seller is told the goal was reached, but no value is suggested
    response = client.put(
        "/store/loyalty", json={**RULES, "percent": 0}, headers=auth_headers
    )

    assert response.status_code == 200
    assert response.json()["percent"] == 0


def test_each_store_has_its_own_rules(client, auth_headers):
    client.put("/store/loyalty", json=RULES, headers=auth_headers)

    second = client.post("/stores/", json={"name": "Outra loja"}, headers=auth_headers)
    other_headers = {**auth_headers, "X-Store-Id": str(second.json()["id"])}

    assert client.get("/store/loyalty", headers=other_headers).json()["enabled"] is False