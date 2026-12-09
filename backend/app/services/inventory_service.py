from collections import defaultdict
from datetime import datetime, timezone
import math

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.models import (
    Dish,
    DishIngredient,
    Order,
    OrderItem,
    ProductBatch,
    StockMovement,
)
from app.schemas.schemas import (
    DishIngredientResponse,
    DishResponse,
    OrderCreate,
    OrderItemResponse,
    OrderResponse,
)


async def get_available_quantities_map(
    db: AsyncSession, now: datetime
) -> dict[int, float]:
    result = await db.scalars(
        select(ProductBatch).where(
            ProductBatch.is_written_off.is_(False),
            ProductBatch.remaining_quantity > 0,
            ProductBatch.expires_at > now,
        )
    )
    totals: dict[int, float] = defaultdict(float)
    for batch in result.all():
        totals[batch.product_id] += batch.remaining_quantity
    return {pid: round(qty, 3) for pid, qty in totals.items()}


def build_dish_response(
    dish: Dish, available_map: dict[int, float]
) -> DishResponse:
    ingredients_resp: list[DishIngredientResponse] = []
    missing: list[str] = []
    portions_limits: list[int] = []

    for item in dish.ingredients:
        avail = available_map.get(item.product_id, 0.0)
        is_enough = avail >= item.quantity_required
        if not is_enough:
            missing.append(
                f"{item.product.name} (нужно {item.quantity_required} {item.product.unit}, доступно {avail} {item.product.unit})"
            )
        possible = (
            math.floor(avail / item.quantity_required)
            if item.quantity_required > 0
            else 0
        )
        portions_limits.append(possible)

        ingredients_resp.append(
            DishIngredientResponse(
                product_id=item.product_id,
                product_name=item.product.name,
                unit=item.product.unit,
                quantity_required=item.quantity_required,
                available_quantity=avail,
                is_enough=is_enough,
            )
        )

    max_portions = min(portions_limits) if portions_limits else 0
    is_available = max_portions > 0

    return DishResponse(
        id=dish.id,
        name=dish.name,
        price=dish.price,
        is_available=is_available,
        max_portions=max_portions,
        missing_ingredients=missing,
        ingredients=ingredients_resp,
    )


async def process_order(db: AsyncSession, payload: OrderCreate) -> OrderResponse:
    existing_order = await db.scalar(
        select(Order).where(Order.order_number == payload.order_number)
    )
    if existing_order:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Заказ с таким номером уже существует",
        )

    dish_ids = {item.dish_id for item in payload.items}
    dishes_result = await db.scalars(
        select(Dish)
        .where(Dish.id.in_(dish_ids))
        .options(selectinload(Dish.ingredients).selectinload(DishIngredient.product))
    )
    dishes_map = {d.id: d for d in dishes_result.all()}

    missing_dishes = dish_ids - set(dishes_map.keys())
    if missing_dishes:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Блюда не найдены: {sorted(missing_dishes)}",
        )

    required_products: dict[int, float] = defaultdict(float)
    product_names: dict[int, tuple[str, str]] = {}
    for item in payload.items:
        dish = dishes_map[item.dish_id]
        for ing in dish.ingredients:
            required_products[ing.product_id] += ing.quantity_required * item.quantity
            product_names[ing.product_id] = (ing.product.name, ing.product.unit)

    now = datetime.now(timezone.utc)
    batches_result = await db.scalars(
        select(ProductBatch)
        .where(
            ProductBatch.product_id.in_(required_products.keys()),
            ProductBatch.is_written_off.is_(False),
            ProductBatch.remaining_quantity > 0,
            ProductBatch.expires_at > now,
        )
        .order_by(ProductBatch.expires_at.asc(), ProductBatch.id.asc())
        .with_for_update()
    )
    batches_by_product: dict[int, list[ProductBatch]] = defaultdict(list)
    for batch in batches_result.all():
        batches_by_product[batch.product_id].append(batch)

    shortages: list[str] = []
    for product_id, needed_qty in required_products.items():
        available_qty = sum(
            b.remaining_quantity for b in batches_by_product[product_id]
        )
        if round(available_qty, 3) < round(needed_qty, 3):
            name, unit = product_names[product_id]
            shortages.append(
                f"{name}: требуется {round(needed_qty, 3)} {unit}, в наличии {round(available_qty, 3)} {unit}"
            )

    if shortages:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={
                "message": "Недостаточно ингредиентов для оформления заказа",
                "shortages": shortages,
            },
        )

    order = Order(order_number=payload.order_number, status="completed")
    db.add(order)
    await db.flush()

    for item in payload.items:
        db.add(
            OrderItem(
                order_id=order.id,
                dish_id=item.dish_id,
                quantity=item.quantity,
            )
        )

    for product_id, needed_qty in required_products.items():
        remaining_to_deduct = needed_qty
        for batch in batches_by_product[product_id]:
            if remaining_to_deduct <= 0:
                break
            deducted = min(batch.remaining_quantity, remaining_to_deduct)
            batch.remaining_quantity = round(batch.remaining_quantity - deducted, 3)
            remaining_to_deduct = round(remaining_to_deduct - deducted, 3)

            db.add(
                StockMovement(
                    batch_id=batch.id,
                    order_id=order.id,
                    movement_type="order_deduction",
                    quantity=round(deducted, 3),
                )
            )

    await db.commit()

    created_order = await db.scalar(
        select(Order)
        .where(Order.id == order.id)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
    )
    return serialize_order(created_order)


def serialize_order(order: Order) -> OrderResponse:
    items_resp: list[OrderItemResponse] = []
    total = 0.0
    for item in order.items:
        subtotal = round(item.quantity * item.dish.price, 2)
        total += subtotal
        items_resp.append(
            OrderItemResponse(
                dish_id=item.dish_id,
                dish_name=item.dish.name,
                quantity=item.quantity,
                price_per_unit=item.dish.price,
                subtotal=subtotal,
            )
        )

    return OrderResponse(
        id=order.id,
        order_number=order.order_number,
        status=order.status,
        total_price=round(total, 2),
        created_at=order.created_at,
        items=items_resp,
    )