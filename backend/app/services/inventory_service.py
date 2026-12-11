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
    Product,
    ProductBatch,
    StockMovement,
)

from app.schemas.schemas import (
    DishIngredientResponse,
    DishResponse,
    HotOfferIngredientDetail,
    HotOfferResponse,
    OrderCreate,
    OrderItemResponse,
    OrderResponse,
    StockAlertResponse,
    SupplyRecommendationResponse,
    WriteOffResponse,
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
    
async def write_off_expired_batches(db: AsyncSession) -> WriteOffResponse:
    now = datetime.now(timezone.utc)
    result = await db.scalars(
        select(ProductBatch)
        .where(
            ProductBatch.is_written_off.is_(False),
            ProductBatch.remaining_quantity > 0,
            ProductBatch.expires_at <= now,
        )
        .with_for_update()
    )
    expired_batches = result.all()

    total_qty = 0.0
    for batch in expired_batches:
        total_qty += batch.remaining_quantity
        db.add(
            StockMovement(
                batch_id=batch.id,
                order_id=None,
                movement_type="expired_write_off",
                quantity=round(batch.remaining_quantity, 3),
            )
        )
        batch.remaining_quantity = 0.0
        batch.is_written_off = True

    await db.commit()
    return WriteOffResponse(
        written_off_batches_count=len(expired_batches),
        total_written_off_quantity=round(total_qty, 3),
    )


async def get_stock_alerts(
    db: AsyncSession, hours_threshold: int = 24
) -> list[StockAlertResponse]:
    now = datetime.now(timezone.utc)
    alerts: list[StockAlertResponse] = []

    batches_result = await db.scalars(
        select(ProductBatch)
        .where(
            ProductBatch.is_written_off.is_(False),
            ProductBatch.remaining_quantity > 0,
        )
        .options(
            selectinload(ProductBatch.product),
            selectinload(ProductBatch.supply),
        )
        .order_by(ProductBatch.expires_at.asc())
    )

    available_by_product: dict[int, float] = defaultdict(float)

    for batch in batches_result.all():
        remaining_hours = round((batch.expires_at - now).total_seconds() / 3600, 2)
        if remaining_hours <= 0:
            alerts.append(
                StockAlertResponse(
                    alert_type="expired",
                    severity="critical",
                    product_id=batch.product_id,
                    product_name=batch.product.name,
                    batch_id=batch.id,
                    supply_number=batch.supply.supply_number,
                    quantity=round(batch.remaining_quantity, 3),
                    unit=batch.product.unit,
                    remaining_hours=remaining_hours,
                    message=(
                        f"Партия {batch.supply.supply_number} ({batch.product.name}, "
                        f"{batch.remaining_quantity} {batch.product.unit}) просрочена и требует списания"
                    ),
                )
            )
        else:
            available_by_product[batch.product_id] += batch.remaining_quantity
            if remaining_hours <= hours_threshold:
                alerts.append(
                    StockAlertResponse(
                        alert_type="expiring_soon",
                        severity="warning",
                        product_id=batch.product_id,
                        product_name=batch.product.name,
                        batch_id=batch.id,
                        supply_number=batch.supply.supply_number,
                        quantity=round(batch.remaining_quantity, 3),
                        unit=batch.product.unit,
                        remaining_hours=remaining_hours,
                        message=(
                            f"Партия {batch.supply.supply_number} ({batch.product.name}, "
                            f"{batch.remaining_quantity} {batch.product.unit}) истекает через "
                            f"{remaining_hours} ч — использовать в первую очередь (FEFO)"
                        ),
                    )
                )

    products_result = await db.scalars(select(Product).order_by(Product.id))
    for product in products_result.all():
        avail = round(available_by_product.get(product.id, 0.0), 3)
        if avail < product.min_stock_threshold:
            alerts.append(
                StockAlertResponse(
                    alert_type="low_stock",
                    severity="warning",
                    product_id=product.id,
                    product_name=product.name,
                    quantity=avail,
                    unit=product.unit,
                    message=(
                        f"Низкий остаток: {product.name} ({avail} {product.unit} "
                        f"при минимальном пороге {product.min_stock_threshold} {product.unit})"
                    ),
                )
            )

    severity_order = {"critical": 0, "warning": 1}
    alerts.sort(key=lambda a: severity_order.get(a.severity, 2))
    return alerts


async def analyze_supply_recommendations(
    db: AsyncSession,
) -> list[SupplyRecommendationResponse]:
    now = datetime.now(timezone.utc)
    result = await db.scalars(
        select(Product)
        .options(
            selectinload(Product.batches),
            selectinload(Product.dish_ingredients).selectinload(DishIngredient.dish),
        )
        .order_by(Product.id)
    )
    recommendations: list[SupplyRecommendationResponse] = []

    for product in result.all():
        available = 0.0
        expiring_soon = 0.0

        for batch in product.batches:
            if batch.is_written_off or batch.remaining_quantity <= 0:
                continue
            remaining_hours = (batch.expires_at - now).total_seconds() / 3600
            if remaining_hours > 0:
                available += batch.remaining_quantity
                if remaining_hours <= 24:
                    expiring_soon += batch.remaining_quantity

        available = round(available, 3)
        expiring_soon = round(expiring_soon, 3)
        projected_available = round(available - expiring_soon, 3)

        dependent_dishes = sorted({di.dish.name for di in product.dish_ingredients})
        menu_round_need = sum(
            di.quantity_required for di in product.dish_ingredients
        )
        target_stock = max(product.min_stock_threshold * 1.5, menu_round_need * 3)

        urgency: str | None = None
        reason: str | None = None

        if available < product.min_stock_threshold:
            urgency = "high"
            reason = "Текущий свежий остаток ниже минимального порога"
        elif product.min_stock_threshold > 0 and projected_available < product.min_stock_threshold:
            urgency = "medium"
            reason = "После истечения срока годности ближайших партий остаток опустится ниже минимального порога"
        elif menu_round_need > 0 and available < menu_round_need:
            urgency = "medium"
            reason = "Недостаточно запаса для приготовления всех позиций меню с этим ингредиентом"

        if urgency and reason:
            recommended_qty = round(max(target_stock - projected_available, 0.0), 2)
            if recommended_qty > 0:
                recommendations.append(
                    SupplyRecommendationResponse(
                        product_id=product.id,
                        product_name=product.name,
                        unit=product.unit,
                        available_quantity=available,
                        expiring_soon_quantity=expiring_soon,
                        projected_available_quantity=projected_available,
                        min_stock_threshold=product.min_stock_threshold,
                        recommended_order_quantity=recommended_qty,
                        urgency=urgency,
                        reason=reason,
                        dependent_dishes=dependent_dishes,
                    )
                )

    urgency_order = {"high": 0, "medium": 1}
    recommendations.sort(key=lambda r: (urgency_order.get(r.urgency, 2), r.product_id))
    return recommendations


async def calculate_hot_offers(
    db: AsyncSession, hours_threshold: int = 48
) -> list[HotOfferResponse]:
    now = datetime.now(timezone.utc)

    dishes_result = await db.scalars(
        select(Dish)
        .options(selectinload(Dish.ingredients).selectinload(DishIngredient.product))
        .order_by(Dish.id)
    )
    dishes = dishes_result.all()

    batches_result = await db.scalars(
        select(ProductBatch)
        .where(
            ProductBatch.is_written_off.is_(False),
            ProductBatch.remaining_quantity > 0,
            ProductBatch.expires_at > now,
        )
        .options(selectinload(ProductBatch.supply))
        .order_by(ProductBatch.expires_at.asc())
    )
    active_batches = batches_result.all()

    available_map: dict[int, float] = defaultdict(float)
    batches_by_product: dict[int, list[ProductBatch]] = defaultdict(list)
    for batch in active_batches:
        available_map[batch.product_id] += batch.remaining_quantity
        batches_by_product[batch.product_id].append(batch)

    available_map = {pid: round(qty, 3) for pid, qty in available_map.items()}

    available_dishes: list[tuple[Dish, DishResponse]] = []
    product_dishes_map: dict[int, list[str]] = defaultdict(list)

    for dish in dishes:
        dish_resp = build_dish_response(dish, available_map)
        if dish_resp.is_available:
            available_dishes.append((dish, dish_resp))
            for ing in dish.ingredients:
                product_dishes_map[ing.product_id].append(dish.name)

    hot_offers: list[HotOfferResponse] = []

    for dish, dish_resp in available_dishes:
        expiring_details: list[HotOfferIngredientDetail] = []
        reasons: list[str] = []

        for ing in dish.ingredients:
            dish_names_for_product = product_dishes_map[ing.product_id]
            usage_count = max(1, len(dish_names_for_product))
            exclusivity_multiplier = 1.0 + (1.0 / usage_count)
            other_dishes = [
                name for name in dish_names_for_product if name != dish.name
            ]

            for batch in batches_by_product[ing.product_id]:
                remaining_hours = (batch.expires_at - now).total_seconds() / 3600
                if 0 < remaining_hours <= hours_threshold:
                    urgency_points = (
                        (hours_threshold - remaining_hours) / hours_threshold
                    ) * 40.0
                    portions_to_clear = (
                        batch.remaining_quantity / ing.quantity_required
                    )
                    volume_points = min(10.0, portions_to_clear * 2.5)
                    ingredient_score = round(
                        (urgency_points + volume_points) * exclusivity_multiplier, 2
                    )

                    expiring_details.append(
                        HotOfferIngredientDetail(
                            product_id=ing.product_id,
                            product_name=ing.product.name,
                            unit=ing.product.unit,
                            batch_id=batch.id,
                            supply_number=batch.supply.supply_number,
                            batch_remaining_quantity=round(batch.remaining_quantity, 3),
                            quantity_required=ing.quantity_required,
                            portions_to_clear_batch=round(portions_to_clear, 2),
                            remaining_hours=round(remaining_hours, 2),
                            dishes_using_product_count=usage_count,
                            ingredient_score=ingredient_score,
                        )
                    )

                    if not other_dishes:
                        usage_text = "используется только в этом блюде"
                    else:
                        usage_text = (
                            f"также используется в блюдах: {', '.join(other_dishes)}"
                        )

                    reasons.append(
                        f"Продукт «{ing.product.name}» (партия {batch.supply.supply_number}, "
                        f"остаток {round(batch.remaining_quantity, 3)} {ing.product.unit}) "
                        f"истекает через {round(remaining_hours, 1)} ч; расход "
                        f"{ing.quantity_required} {ing.product.unit}/порц. ({usage_text})"
                    )

        if not expiring_details:
            continue

        expiring_details.sort(key=lambda d: d.ingredient_score, reverse=True)
        primary_score = expiring_details[0].ingredient_score
        secondary_bonus = sum(d.ingredient_score for d in expiring_details[1:]) * 0.2
        priority_score = round(min(100.0, primary_score + secondary_bonus), 2)

        if priority_score >= 65.0:
            priority_level = "high"
        elif priority_score >= 35.0:
            priority_level = "medium"
        else:
            priority_level = "low"

        hot_offers.append(
            HotOfferResponse(
                dish_id=dish.id,
                dish_name=dish.name,
                price=dish.price,
                max_portions=dish_resp.max_portions,
                priority_score=priority_score,
                priority_level=priority_level,
                recommendation_reason="; ".join(reasons),
                reasons=reasons,
                expiring_ingredients=expiring_details,
            )
        )

    hot_offers.sort(key=lambda item: (-item.priority_score, item.dish_id))
    return hot_offers