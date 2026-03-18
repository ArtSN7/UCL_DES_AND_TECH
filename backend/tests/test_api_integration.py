def _setup_payload(*, custom_token_rate=None):
    return {
        "income": 3000,
        "savingsPercent": 20,
        "fixedCosts": {
            "rent": 900,
            "utilities": 200,
            "subscriptions": 100,
        },
        "weeklyNecessities": {
            "groceries": 80,
            "transport": 40,
            "laundry": 20,
        },
        "customTokenRate": custom_token_rate,
    }


def test_jwt_guard_rejects_missing_token(public_client):
    response = public_client.get("/v1/me")
    assert response.status_code == 401
    body = response.json()
    assert body["code"] == "AUTH_INVALID"


def test_jwt_guard_rejects_invalid_token(public_client):
    response = public_client.get(
        "/v1/me",
        headers={"Authorization": "Bearer invalid.token.value"},
    )
    assert response.status_code == 401
    body = response.json()
    assert body["code"] == "AUTH_INVALID"


def test_tenant_isolation_across_transaction_crud(authed_client, auth_context):
    setup_res = authed_client.put("/v1/setup", json=_setup_payload(custom_token_rate=1.0))
    assert setup_res.status_code == 200, setup_res.text

    create_res = authed_client.post(
        "/v1/transactions",
        json={
            "type": "necessity",
            "category": "groceries",
            "amount": 25,
            "note": "weekly shop",
            "override": False,
        },
    )
    assert create_res.status_code == 201, create_res.text
    tx_id = create_res.json()["id"]

    auth_context["user_id"] = "user_b"
    auth_context["email"] = "user_b@example.com"

    list_res = authed_client.get("/v1/transactions")
    assert list_res.status_code == 200, list_res.text
    assert list_res.json() == []

    patch_res = authed_client.patch(f"/v1/transactions/{tx_id}", json={"amount": 10})
    assert patch_res.status_code == 404

    delete_res = authed_client.delete(f"/v1/transactions/{tx_id}")
    assert delete_res.status_code == 404


def test_fun_spend_409_override_flow(authed_client):
    setup_res = authed_client.put("/v1/setup", json=_setup_payload())
    assert setup_res.status_code == 200, setup_res.text

    blocked_res = authed_client.post(
        "/v1/transactions",
        json={
            "type": "fun",
            "category": "shopping",
            "amount": 20,
            "note": "new game",
            "override": False,
        },
    )
    assert blocked_res.status_code == 409
    blocked_body = blocked_res.json()
    assert blocked_body["code"] == "SAFETY_OVERRIDE_REQUIRED"
    assert "status" in blocked_body["details"]
    assert "projectedSavingsImpact" in blocked_body["details"]

    override_res = authed_client.post(
        "/v1/transactions",
        json={
            "type": "fun",
            "category": "shopping",
            "amount": 20,
            "note": "new game",
            "override": True,
        },
    )
    assert override_res.status_code == 201, override_res.text
    assert override_res.json()["override"] is True


def test_edit_and_delete_transaction_recompute_snapshot(authed_client):
    setup_res = authed_client.put(
        "/v1/setup",
        json={
            **_setup_payload(custom_token_rate=1.0),
            "income": 4000,
            "fixedCosts": {"rent": 400, "utilities": 50, "subscriptions": 50},
            "weeklyNecessities": {"groceries": 20, "transport": 5, "laundry": 5},
        },
    )
    assert setup_res.status_code == 200, setup_res.text

    need_res = authed_client.post(
        "/v1/transactions",
        json={
            "type": "necessity",
            "category": "groceries",
            "amount": 10,
            "note": "essentials",
            "override": False,
        },
    )
    assert need_res.status_code == 201, need_res.text
    necessity_id = need_res.json()["id"]

    fun_res = authed_client.post(
        "/v1/transactions",
        json={
            "type": "fun",
            "category": "entertainment",
            "amount": 5,
            "note": "movie",
            "override": False,
        },
    )
    assert fun_res.status_code == 201, fun_res.text
    fun_id = fun_res.json()["id"]

    patch_fun = authed_client.patch(f"/v1/transactions/{fun_id}", json={"amount": 8})
    assert patch_fun.status_code == 200, patch_fun.text

    snapshot_after_patch = authed_client.get("/v1/snapshot")
    assert snapshot_after_patch.status_code == 200, snapshot_after_patch.text
    assert snapshot_after_patch.json()["availableTokens"] == 2.0

    delete_need = authed_client.delete(f"/v1/transactions/{necessity_id}")
    assert delete_need.status_code == 204

    snapshot_after_delete = authed_client.get("/v1/snapshot")
    assert snapshot_after_delete.status_code == 200, snapshot_after_delete.text
    assert snapshot_after_delete.json()["availableTokens"] == 0.0
