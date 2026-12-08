import pytest


@pytest.mark.asyncio
async def test_create_products_and_supplies_with_batches(client):
    tomato_resp = await client.post(
        "/api/products",
        json={"name": "Томаты", "unit": "г", "min_stock_threshold": 2000},
    )
    assert tomato_resp.status_code == 201
    tomato_id = tomato_resp.json()["id"]

    cheese_resp = await client.post(
        "/api/products",
        json={"name": "Моцарелла", "unit": "г", "min_stock_threshold": 1500},
    )
    assert cheese_resp.status_code == 201
    cheese_id = cheese_resp.json()["id"]

    supply_1 = await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-001",
            "items": [
                {"product_id": tomato_id, "quantity": 1000, "shelf_life_hours": 12},
                {"product_id": cheese_id, "quantity": 2000, "shelf_life_hours": 72},
            ],
        },
    )
    assert supply_1.status_code == 201
    assert len(supply_1.json()["batches"]) == 2

    supply_2 = await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-002",
            "items": [
                {"product_id": tomato_id, "quantity": 500, "shelf_life_hours": 48},
            ],
        },
    )
    assert supply_2.status_code == 201

    stock_resp = await client.get("/api/stock")
    assert stock_resp.status_code == 200
    stock_data = {item["product_name"]: item for item in stock_resp.json()}

    assert stock_data["Томаты"]["available_quantity"] == 1500
    assert stock_data["Томаты"]["expiring_soon_quantity"] == 1000
    assert stock_data["Томаты"]["active_batches_count"] == 2
    assert stock_data["Томаты"]["needs_restock"] is True
    assert stock_data["Томаты"]["recommended_order_quantity"] == 1500.0

    assert stock_data["Моцарелла"]["available_quantity"] == 2000
    assert stock_data["Моцарелла"]["expiring_soon_quantity"] == 0
    assert stock_data["Моцарелла"]["needs_restock"] is False

    batches_resp = await client.get("/api/stock/batches")
    assert batches_resp.status_code == 200
    batches = batches_resp.json()
    assert batches[0]["supply_number"] == "SUP-001"
    assert batches[0]["status"] == "expiring_soon"