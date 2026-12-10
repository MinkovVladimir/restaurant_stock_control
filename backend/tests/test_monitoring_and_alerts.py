from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app.models.models import ProductBatch


@pytest.mark.asyncio
async def test_expiring_batches_alerts_and_supply_analysis(client):
    salmon = (
        await client.post(
            "/api/products",
            json={"name": "Лосось", "unit": "г", "min_stock_threshold": 1000},
        )
    ).json()

    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-SALMON-1",
            "items": [
                {"product_id": salmon["id"], "quantity": 800, "shelf_life_hours": 10},
            ],
        },
    )
    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-SALMON-2",
            "items": [
                {"product_id": salmon["id"], "quantity": 600, "shelf_life_hours": 72},
            ],
        },
    )

    await client.post(
        "/api/dishes",
        json={
            "name": "Ролл Филадельфия",
            "price": 620.0,
            "ingredients": [{"product_id": salmon["id"], "quantity_required": 150}],
        },
    )

    expiring = (await client.get("/api/stock/expiring?hours=24")).json()
    assert len(expiring) == 1
    assert expiring[0]["supply_number"] == "SUP-SALMON-1"
    assert expiring[0]["status"] == "expiring_soon"

    alerts = (await client.get("/api/stock/alerts")).json()
    assert len(alerts) == 1
    assert alerts[0]["alert_type"] == "expiring_soon"
    assert alerts[0]["severity"] == "warning"

    recommendations = (await client.get("/api/stock/recommendations")).json()
    assert len(recommendations) == 1
    assert recommendations[0]["product_name"] == "Лосось"
    assert recommendations[0]["available_quantity"] == 1400
    assert recommendations[0]["projected_available_quantity"] == 600
    assert recommendations[0]["urgency"] == "medium"
    assert recommendations[0]["recommended_order_quantity"] == 900.0
    assert "Ролл Филадельфия" in recommendations[0]["dependent_dishes"]


@pytest.mark.asyncio
async def test_expired_batch_signaling_and_write_off(client, db_session):
    cream = (
        await client.post(
            "/api/products",
            json={"name": "Сливки 33%", "unit": "мл", "min_stock_threshold": 500},
        )
    ).json()

    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-CREAM",
            "items": [
                {"product_id": cream["id"], "quantity": 1000, "shelf_life_hours": 4},
            ],
        },
    )

    batch = await db_session.scalar(select(ProductBatch))
    batch.expires_at = datetime.now(timezone.utc) - timedelta(hours=2)
    await db_session.commit()

    alerts = (await client.get("/api/stock/alerts")).json()
    alert_types = {a["alert_type"] for a in alerts}
    assert "expired" in alert_types
    assert "low_stock" in alert_types

    write_off = (await client.post("/api/stock/write-off-expired")).json()
    assert write_off["written_off_batches_count"] == 1
    assert write_off["total_written_off_quantity"] == 1000.0

    alerts_after = (await client.get("/api/stock/alerts")).json()
    assert all(a["alert_type"] != "expired" for a in alerts_after)