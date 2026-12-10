import pytest


@pytest.mark.asyncio
async def test_fefo_order_deduction_stoplist_and_shortage_rejection(client):
    dough = (
        await client.post("/api/products", json={"name": "Тесто", "unit": "г"})
    ).json()
    sauce = (
        await client.post("/api/products", json={"name": "Соус", "unit": "г"})
    ).json()

    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-EARLY",
            "items": [
                {"product_id": dough["id"], "quantity": 300, "shelf_life_hours": 10},
                {"product_id": sauce["id"], "quantity": 200, "shelf_life_hours": 48},
            ],
        },
    )
    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-LATE",
            "items": [
                {"product_id": dough["id"], "quantity": 500, "shelf_life_hours": 72},
            ],
        },
    )

    pizza = (
        await client.post(
            "/api/dishes",
            json={
                "name": "Маргарита",
                "price": 550.0,
                "ingredients": [
                    {"product_id": dough["id"], "quantity_required": 250},
                    {"product_id": sauce["id"], "quantity_required": 100},
                ],
            },
        )
    ).json()

    assert pizza["is_available"] is True
    assert pizza["max_portions"] == 2

    order_resp = await client.post(
        "/api/orders",
        json={
            "order_number": "ORD-001",
            "items": [{"dish_id": pizza["id"], "quantity": 2}],
        },
    )
    assert order_resp.status_code == 201
    assert order_resp.json()["total_price"] == 1100.0

    batches = (await client.get("/api/stock/batches")).json()
    dough_batches = [b for b in batches if b["product_name"] == "Тесто"]
    assert len(dough_batches) == 1
    assert dough_batches[0]["supply_number"] == "SUP-LATE"
    assert dough_batches[0]["remaining_quantity"] == 300

    stop_list = (await client.get("/api/dishes/stop-list")).json()
    assert len(stop_list) == 1
    assert stop_list[0]["name"] == "Маргарита"

    failed_order = await client.post(
        "/api/orders",
        json={
            "order_number": "ORD-002",
            "items": [{"dish_id": pizza["id"], "quantity": 1}],
        },
    )
    assert failed_order.status_code == 400