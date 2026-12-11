import pytest


@pytest.mark.asyncio
async def test_hot_offers_priority_and_dynamic_update_on_order(client):
    salmon = (
        await client.post("/api/products", json={"name": "Лосось", "unit": "г"})
    ).json()
    cream = (
        await client.post("/api/products", json={"name": "Сливки", "unit": "мл"})
    ).json()
    rice = (
        await client.post("/api/products", json={"name": "Рис", "unit": "г"})
    ).json()

    await client.post(
        "/api/supplies",
        json={
            "supply_number": "SUP-HOT-1",
            "items": [
                {"product_id": salmon["id"], "quantity": 300, "shelf_life_hours": 6},
                {"product_id": cream["id"], "quantity": 400, "shelf_life_hours": 24},
                {"product_id": rice["id"], "quantity": 2000, "shelf_life_hours": 240},
            ],
        },
    )

    roll = (
        await client.post(
            "/api/dishes",
            json={
                "name": "Ролл Филадельфия",
                "price": 650.0,
                "ingredients": [
                    {"product_id": salmon["id"], "quantity_required": 150},
                    {"product_id": rice["id"], "quantity_required": 100},
                ],
            },
        )
    ).json()

    pasta = (
        await client.post(
            "/api/dishes",
            json={
                "name": "Паста Альфредо",
                "price": 490.0,
                "ingredients": [
                    {"product_id": cream["id"], "quantity_required": 100},
                ],
            },
        )
    ).json()

    await client.post(
        "/api/dishes",
        json={
            "name": "Крем-суп",
            "price": 350.0,
            "ingredients": [
                {"product_id": cream["id"], "quantity_required": 100},
            ],
        },
    )

    await client.post(
        "/api/dishes",
        json={
            "name": "Онигири",
            "price": 220.0,
            "ingredients": [
                {"product_id": rice["id"], "quantity_required": 150},
            ],
        },
    )

    offers_before = (await client.get("/api/dishes/hot-offers")).json()
    offer_names = [o["dish_name"] for o in offers_before]

    assert "Онигири" not in offer_names
    assert offers_before[0]["dish_name"] == "Ролл Филадельфия"
    assert offers_before[0]["priority_level"] == "high"
    assert offers_before[0]["priority_score"] > offers_before[1]["priority_score"]
    assert "Лосось" in offers_before[0]["recommendation_reason"]
    assert "SUP-HOT-1" in offers_before[0]["recommendation_reason"]

    order_resp = await client.post(
        "/api/orders",
        json={
            "order_number": "ORD-HOT-1",
            "items": [{"dish_id": roll["id"], "quantity": 2}],
        },
    )
    assert order_resp.status_code == 201

    offers_after = (await client.get("/api/dishes/hot-offers")).json()
    offer_names_after = [o["dish_name"] for o in offers_after]

    assert "Ролл Филадельфия" not in offer_names_after
    assert offers_after[0]["dish_id"] == pasta["id"]