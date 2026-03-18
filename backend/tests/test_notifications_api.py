from datetime import UTC, datetime, timedelta
from uuid import uuid4

from app.models.notification import Notification


def test_notifications_list_read_and_count(authed_client, db_session):
    now = datetime.now(UTC)
    db_session.add_all(
        [
            Notification(
                id=str(uuid4()),
                user_id="user_a",
                type="safety_state_transition",
                title="Safety moved to YELLOW",
                message="Status changed",
                payload_json={"previousState": "GREEN", "nextState": "YELLOW"},
                is_read=False,
                created_at=now - timedelta(minutes=2),
                read_at=None,
            ),
            Notification(
                id=str(uuid4()),
                user_id="user_a",
                type="safety_state_transition",
                title="Safety moved to GREEN",
                message="Status changed",
                payload_json={"previousState": "YELLOW", "nextState": "GREEN"},
                is_read=True,
                created_at=now - timedelta(minutes=1),
                read_at=now - timedelta(minutes=1),
            ),
            Notification(
                id=str(uuid4()),
                user_id="user_b",
                type="safety_state_transition",
                title="Other user",
                message="Should not leak",
                payload_json=None,
                is_read=False,
                created_at=now,
                read_at=None,
            ),
        ]
    )
    db_session.commit()

    list_res = authed_client.get("/v1/notifications")
    assert list_res.status_code == 200, list_res.text
    body = list_res.json()
    assert body["total"] == 2
    assert len(body["items"]) == 2

    unread_only = authed_client.get("/v1/notifications?unreadOnly=true")
    assert unread_only.status_code == 200, unread_only.text
    unread_body = unread_only.json()
    assert unread_body["total"] == 1
    target_id = unread_body["items"][0]["id"]

    count_before = authed_client.get("/v1/notifications/unread-count")
    assert count_before.status_code == 200, count_before.text
    assert count_before.json()["unreadCount"] == 1

    patch_res = authed_client.patch(f"/v1/notifications/{target_id}/read")
    assert patch_res.status_code == 200, patch_res.text
    assert patch_res.json()["isRead"] is True

    count_after = authed_client.get("/v1/notifications/unread-count")
    assert count_after.status_code == 200, count_after.text
    assert count_after.json()["unreadCount"] == 0

    mark_all = authed_client.post("/v1/notifications/read-all")
    assert mark_all.status_code == 200, mark_all.text
    assert mark_all.json()["markedCount"] == 0


def test_notifications_tenant_isolation(authed_client, auth_context, db_session):
    item = Notification(
        id=str(uuid4()),
        user_id="user_a",
        type="safety_state_transition",
        title="A only",
        message="A message",
        payload_json=None,
        is_read=False,
        created_at=datetime.now(UTC),
        read_at=None,
    )
    db_session.add(item)
    db_session.commit()

    auth_context["user_id"] = "user_b"
    auth_context["email"] = "user_b@example.com"

    list_res = authed_client.get("/v1/notifications")
    assert list_res.status_code == 200, list_res.text
    assert list_res.json()["items"] == []

    patch_res = authed_client.patch(f"/v1/notifications/{item.id}/read")
    assert patch_res.status_code == 404
