from datetime import datetime, timedelta, timezone
import json

import pytest
from sqlalchemy import select

from app.api import analytics as analytics_api
from app.models.models import ProductBatch


@pytest.mark.asyncio
async def test_write_off_analytics_deficits_and_stoplist_forecast(client, db_session):
    beef = (
        await client.post(
            "/api/products",
            json={"name": "Говядина", "unit": "г", "min_stock_threshold": 1000},
        )
    ).json()
    bun = (
        await client.post(
            "/api/products",
            json={"name": "Булочка", "unit": "шт", "min_stock_threshold": 10},
        )
    ).json()

    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-AN-1",
            "items": [
                {"product_id": beef["id"], "quantity": 600, "shelf_life_hours": 10},
                {"product_id": bun["id"], "quantity": 4, "shelf_life_hours": 72},
            ],
        },
    )
    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-AN-EXPIRED",
            "items": [
                {"product_id": beef["id"], "quantity": 400, "shelf_life_hours": 2},
            ],
        },
    )

    burger = (
        await client.post(
            "/api/dishes",
            json={
                "name": "Бургер Классик",
                "price": 450.0,
                "ingredients": [
                    {"product_id": beef["id"], "quantity_required": 200},
                    {"product_id": bun["id"], "quantity_required": 1},
                ],
            },
        )
    ).json()

    batches = (await db_session.scalars(select(ProductBatch))).all()
    for batch in batches:
        if batch.initial_quantity == 400:
            batch.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
    await db_session.commit()

    await client.post("/api/stock/write-off-expired")

    await client.post(
        "/api/orders",
        json={
            "order_number": "ORD-AN-1",
            "items": [{"dish_id": burger["id"], "quantity": 1}],
        },
    )

    write_off_stats = (await client.get("/api/analytics/write-offs")).json()
    assert write_off_stats["total_written_off_batches"] == 1
    assert write_off_stats["by_product"][0]["product_name"] == "Говядина"
    assert write_off_stats["by_product"][0]["total_written_off_quantity"] == 400.0
    assert write_off_stats["by_product"][0]["loss_percentage"] == 40.0

    deficits = (await client.get("/api/analytics/deficits")).json()
    assert len(deficits) == 2
    assert deficits[0]["status"] == "warning"
    assert deficits[0]["deficit_score"] > 0

    forecasts = (await client.get("/api/analytics/stoplist-forecast")).json()
    assert len(forecasts) == 1
    assert forecasts[0]["dish_name"] == "Бургер Классик"
    assert forecasts[0]["is_currently_available"] is True
    assert forecasts[0]["estimated_hours_until_stoplist"] is not None
    assert forecasts[0]["risk_level"] == "high"


@pytest.mark.asyncio
async def test_simulator_and_sse_stream(client, db_session, monkeypatch):
    seed_resp = await client.post("/api/simulator/seed")
    assert seed_resp.status_code == 200
    assert seed_resp.json()["action"] == "seed_completed"

    event_resp = await client.post("/api/simulator/event?event_type=order")
    assert event_resp.status_code == 200
    assert event_resp.json()["action"] == "simulated_order"

    class DummySessionContext:
        async def __aenter__(self):
            return db_session

        async def __aexit__(self, exc_type, exc, tb):
            return False

    monkeypatch.setattr(analytics_api, "async_session_maker", lambda: DummySessionContext())

    stream_resp = await client.get("/api/analytics/stream?interval_seconds=0.1&max_events=1")
    assert stream_resp.status_code == 200
    lines = [line for line in stream_resp.text.splitlines() if line.startswith("data: ")]
    assert len(lines) == 1
    payload = json.loads(lines[0].removeprefix("data: "))
    assert "stock" in payload
    assert "alerts_count" in payload