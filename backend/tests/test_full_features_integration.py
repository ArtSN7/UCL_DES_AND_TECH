from datetime import date


def _setup_payload(*, custom_token_rate=None):
    return {
        "income": 5000,
        "savingsPercent": 20,
        "fixedCosts": {
            "rent": 500,
            "utilities": 100,
            "subscriptions": 50,
        },
        "weeklyNecessities": {
            "groceries": 10,
            "transport": 10,
            "laundry": 10,
        },
        "customTokenRate": custom_token_rate,
    }


def test_fixed_recurring_transaction_has_zero_token_delta(authed_client):
    setup_res = authed_client.put("/v1/setup", json=_setup_payload(custom_token_rate=2.0))
    assert setup_res.status_code == 200, setup_res.text

    create_res = authed_client.post(
        "/v1/transactions",
        json={
            "type": "fixed_recurring",
            "category": "subscription",
            "amount": 39.99,
            "note": "Music app",
            "override": False,
        },
    )
    assert create_res.status_code == 201, create_res.text
    tx_id = create_res.json()["id"]

    snapshot_res = authed_client.get("/v1/snapshot")
    assert snapshot_res.status_code == 200, snapshot_res.text
    body = snapshot_res.json()
    ledger_entry = next(entry for entry in body["ledger"] if entry["transactionId"] == tx_id)
    assert ledger_entry["tokensDelta"] == 0.0
    assert ledger_entry["reason"] == "fixed_recurring"


def test_weekly_necessity_category_cap_blocks_extra_earn(authed_client):
    setup_res = authed_client.put("/v1/setup", json=_setup_payload(custom_token_rate=2.0))
    assert setup_res.status_code == 200, setup_res.text

    first = authed_client.post(
        "/v1/transactions",
        json={
            "type": "necessity",
            "category": "groceries",
            "amount": 10,
            "note": "first grocery spend",
            "override": False,
        },
    )
    assert first.status_code == 201, first.text
    first_id = first.json()["id"]

    second = authed_client.post(
        "/v1/transactions",
        json={
            "type": "necessity",
            "category": "groceries",
            "amount": 10,
            "note": "second grocery spend",
            "override": False,
        },
    )
    assert second.status_code == 201, second.text
    second_id = second.json()["id"]

    snapshot = authed_client.get("/v1/snapshot")
    assert snapshot.status_code == 200, snapshot.text
    body = snapshot.json()

    first_ledger = next(entry for entry in body["ledger"] if entry["transactionId"] == first_id)
    second_ledger = next(entry for entry in body["ledger"] if entry["transactionId"] == second_id)

    assert first_ledger["tokensDelta"] > 0
    assert second_ledger["tokensDelta"] == 0.0
    assert second_ledger["reason"] == "necessity_no_earn_over_target"


def test_recurring_rule_crud_and_lazy_renewal_idempotent(authed_client):
    setup_res = authed_client.put("/v1/setup", json=_setup_payload(custom_token_rate=1.0))
    assert setup_res.status_code == 200, setup_res.text

    today = date.today()
    create_rule_res = authed_client.post(
        "/v1/recurring",
        json={
            "name": "Phone Plan",
            "category": "subscription",
            "amount": 15.0,
            "frequency": "monthly",
            "dueDay": today.day,
            "startDate": today.isoformat(),
            "active": True,
        },
    )
    assert create_rule_res.status_code == 201, create_rule_res.text
    rule = create_rule_res.json()
    rule_id = rule["id"]
    assert rule["category"] == "subscription"
    assert rule["frequency"] == "monthly"

    list_res = authed_client.get("/v1/recurring")
    assert list_res.status_code == 200, list_res.text
    assert any(item["id"] == rule_id for item in list_res.json())

    patch_res = authed_client.patch(
        f"/v1/recurring/{rule_id}",
        json={"amount": 17.5, "name": "Phone Plan Updated"},
    )
    assert patch_res.status_code == 200, patch_res.text
    assert patch_res.json()["amount"] == 17.5

    # First read should generate the due monthly charge.
    first_snapshot = authed_client.get("/v1/snapshot")
    assert first_snapshot.status_code == 200, first_snapshot.text

    # Second read should not duplicate it.
    second_snapshot = authed_client.get("/v1/snapshot")
    assert second_snapshot.status_code == 200, second_snapshot.text

    txs_res = authed_client.get("/v1/transactions")
    assert txs_res.status_code == 200, txs_res.text
    generated = [
        tx
        for tx in txs_res.json()
        if tx["type"] == "fixed_recurring" and tx["note"] == "[Auto Renewal] Phone Plan Updated"
    ]
    assert len(generated) == 1

    delete_res = authed_client.delete(f"/v1/recurring/{rule_id}")
    assert delete_res.status_code == 204

    list_after_delete = authed_client.get("/v1/recurring")
    assert list_after_delete.status_code == 200, list_after_delete.text
    assert all(item["id"] != rule_id for item in list_after_delete.json())


def test_recurring_rules_are_tenant_scoped(authed_client, auth_context):
    today = date.today()
    create_rule_res = authed_client.post(
        "/v1/recurring",
        json={
            "name": "Tenant A Rule",
            "category": "subscription",
            "amount": 12.0,
            "frequency": "monthly",
            "dueDay": today.day,
            "startDate": today.isoformat(),
            "active": True,
        },
    )
    assert create_rule_res.status_code == 201, create_rule_res.text
    rule_id = create_rule_res.json()["id"]

    auth_context["user_id"] = "user_b"
    auth_context["email"] = "user_b@example.com"

    list_res = authed_client.get("/v1/recurring")
    assert list_res.status_code == 200, list_res.text
    assert list_res.json() == []

    patch_res = authed_client.patch(f"/v1/recurring/{rule_id}", json={"name": "x"})
    assert patch_res.status_code == 404

    delete_res = authed_client.delete(f"/v1/recurring/{rule_id}")
    assert delete_res.status_code == 404
