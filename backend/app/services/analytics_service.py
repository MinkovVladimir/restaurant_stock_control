from collections import defaultdict
from datetime import datetime, timedelta, timezone
import random

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.models import (
    Dish,
    DishIngredient,
    Order,
    Product,
    ProductBatch,
    StockMovement,
    Supply,
)
from app.schemas.schemas import (
    OrderCreate,
    OrderItemCreate,
    ProductDeficitStat,
    ProductWriteOffStat,
    SimulatorActionResponse,
    StoplistForecastItem,
    WriteOffAnalyticsResponse,
    WriteOffEventItem,
)
from app.services.inventory_service import build_dish_response, process_order


async def get_write_off_analytics(db: AsyncSession) -> WriteOffAnalyticsResponse:
    batches_result = await db.scalars(
        select(ProductBatch).options(
            selectinload(ProductBatch.product),
            selectinload(ProductBatch.supply),
        )
    )
    batches = batches_result.all()
    batches_map = {b.id: b for b in batches}

    supplied_by_product: dict[int, float] = defaultdict(float)
    product_meta: dict[int, tuple[str, str]] = {}
    for batch in batches:
        supplied_by_product[batch.product_id] += batch.initial_quantity
        product_meta[batch.product_id] = (batch.product.name, batch.product.unit)

    movements_result = await db.scalars(
        select(StockMovement)
        .where(StockMovement.movement_type == "expired_write_off")
        .order_by(StockMovement.created_at.desc(), StockMovement.id.desc())
    )
    movements = movements_result.all()

    qty_by_product: dict[int, float] = defaultdict(float)
    batches_by_product: dict[int, set[int]] = defaultdict(set)
    recent_events: list[WriteOffEventItem] = []
    unique_batches: set[int] = set()

    for mov in movements:
        batch = batches_map.get(mov.batch_id)
        if not batch:
            continue
        unique_batches.add(batch.id)
        qty_by_product[batch.product_id] += mov.quantity
        batches_by_product[batch.product_id].add(batch.id)

        if len(recent_events) < 20:
            recent_events.append(
                WriteOffEventItem(
                    movement_id=mov.id,
                    batch_id=batch.id,
                    supply_number=batch.supply.supply_number,
                    product_name=batch.product.name,
                    quantity=round(mov.quantity, 3),
                    unit=batch.product.unit,
                    created_at=mov.created_at,
                )
            )

    by_product: list[ProductWriteOffStat] = []
    for product_id, written_off_qty in qty_by_product.items():
        name, unit = product_meta[product_id]
        supplied_qty = supplied_by_product[product_id]
        loss_pct = (
            round((written_off_qty / supplied_qty) * 100, 2)
            if supplied_qty > 0
            else 0.0
        )
        by_product.append(
            ProductWriteOffStat(
                product_id=product_id,
                product_name=name,
                unit=unit,
                written_off_batches_count=len(batches_by_product[product_id]),
                total_written_off_quantity=round(written_off_qty, 3),
                total_supplied_quantity=round(supplied_qty, 3),
                loss_percentage=loss_pct,
            )
        )

    by_product.sort(key=lambda item: (-item.total_written_off_quantity, item.product_id))

    return WriteOffAnalyticsResponse(
        total_written_off_batches=len(unique_batches),
        total_written_off_events=len(movements),
        by_product=by_product,
        recent_write_offs=recent_events,
    )


async def get_deficit_statistics(db: AsyncSession) -> list[ProductDeficitStat]:
    now = datetime.now(timezone.utc)

    batches_result = await db.scalars(select(ProductBatch))
    batch_to_product = {b.id: b.product_id for b in batches_result.all()}

    deductions_result = await db.scalars(
        select(StockMovement).where(StockMovement.movement_type == "order_deduction")
    )
    consumed_by_product: dict[int, float] = defaultdict(float)
    for mov in deductions_result.all():
        pid = batch_to_product.get(mov.batch_id)
        if pid is not None:
            consumed_by_product[pid] += mov.quantity

    products_result = await db.scalars(
        select(Product)
        .options(
            selectinload(Product.batches),
            selectinload(Product.dish_ingredients).selectinload(DishIngredient.dish),
        )
        .order_by(Product.id)
    )

    stats: list[ProductDeficitStat] = []
    for product in products_result.all():
        available = 0.0
        for batch in product.batches:
            if batch.is_written_off or batch.remaining_quantity <= 0:
                continue
            if batch.expires_at > now:
                available += batch.remaining_quantity

        available = round(available, 3)
        threshold = product.min_stock_threshold
        deficit_gap = round(max(0.0, threshold - available), 3)
        dependent_dishes = sorted({di.dish.name for di in product.dish_ingredients})
        dishes_count = len(dependent_dishes)
        consumed_qty = round(consumed_by_product.get(product.id, 0.0), 3)

        if threshold > 0:
            coverage_ratio = round(available / threshold, 2)
        else:
            coverage_ratio = 999.0 if available > 0 else 0.0

        if available <= 0 and (threshold > 0 or dishes_count > 0):
            deficit_score = round(min(100.0, 75.0 + dishes_count * 8.0), 2)
            item_status = "critical"
        elif deficit_gap > 0:
            gap_ratio = deficit_gap / threshold if threshold > 0 else 1.0
            deficit_score = round(
                min(100.0, gap_ratio * 70.0 + dishes_count * 5.0), 2
            )
            item_status = "warning"
        else:
            deficit_score = round(min(25.0, dishes_count * 2.5), 2) if available == 0 else 0.0
            item_status = "ok"

        stats.append(
            ProductDeficitStat(
                product_id=product.id,
                product_name=product.name,
                unit=product.unit,
                available_quantity=available,
                min_stock_threshold=threshold,
                deficit_gap=deficit_gap,
                coverage_ratio=coverage_ratio,
                total_consumed_quantity=consumed_qty,
                dependent_dishes_count=dishes_count,
                dependent_dishes=dependent_dishes,
                deficit_score=deficit_score,
                status=item_status,
            )
        )

    stats.sort(key=lambda s: (-s.deficit_score, -s.dependent_dishes_count, s.product_id))
    return stats


async def forecast_stoplist(db: AsyncSession) -> list[StoplistForecastItem]:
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
        .order_by(ProductBatch.expires_at.asc())
    )
    active_batches = batches_result.all()

    available_map: dict[int, float] = defaultdict(float)
    batches_by_product: dict[int, list[ProductBatch]] = defaultdict(list)
    for batch in active_batches:
        available_map[batch.product_id] += batch.remaining_quantity
        batches_by_product[batch.product_id].append(batch)

    available_map = {pid: round(qty, 3) for pid, qty in available_map.items()}

    all_batches = (await db.scalars(select(ProductBatch))).all()
    batch_to_product = {b.id: b.product_id for b in all_batches}

    deductions = (
        await db.scalars(
            select(StockMovement).where(StockMovement.movement_type == "order_deduction")
        )
    ).all()

    hourly_rate_by_product: dict[int, float] = {}
    if deductions:
        earliest_ts = min(m.created_at for m in deductions)
        elapsed_hours = max(1.0, (now - earliest_ts).total_seconds() / 3600)
        consumed_totals: dict[int, float] = defaultdict(float)
        for mov in deductions:
            pid = batch_to_product.get(mov.batch_id)
            if pid is not None:
                consumed_totals[pid] += mov.quantity
        for pid, total_qty in consumed_totals.items():
            hourly_rate_by_product[pid] = total_qty / elapsed_hours

    forecasts: list[StoplistForecastItem] = []

    for dish in dishes:
        dish_resp = build_dish_response(dish, available_map)
        if not dish_resp.is_available:
            first_missing = next(
                (i for i in dish_resp.ingredients if not i.is_enough), None
            )
            forecasts.append(
                StoplistForecastItem(
                    dish_id=dish.id,
                    dish_name=dish.name,
                    is_currently_available=False,
                    max_portions=0,
                    limiting_product_id=first_missing.product_id if first_missing else None,
                    limiting_product_name=first_missing.product_name if first_missing else None,
                    estimated_hours_until_stoplist=0.0,
                    trigger_factor="already_depleted",
                    risk_level="in_stoplist",
                    reason="Блюдо уже в стоп-листе из-за нехватки ингредиентов",
                )
            )
            continue

        best_hours: float | None = None
        best_product_id: int | None = None
        best_product_name: str | None = None
        best_factor = "expiration"
        best_reason = ""

        for ing in dish.ingredients:
            prod_batches = batches_by_product[ing.product_id]
            remaining_pool = sum(b.remaining_quantity for b in prod_batches)

            expiry_hours: float | None = None
            for batch in prod_batches:
                remaining_pool -= batch.remaining_quantity
                if round(remaining_pool, 3) < round(ing.quantity_required, 3):
                    expiry_hours = round(
                        max(0.0, (batch.expires_at - now).total_seconds() / 3600), 2
                    )
                    break

            consumption_hours: float | None = None
            rate = hourly_rate_by_product.get(ing.product_id, 0.0)
            if rate > 0:
                total_fresh = sum(b.remaining_quantity for b in prod_batches)
                surplus = max(0.0, total_fresh - ing.quantity_required)
                consumption_hours = round(surplus / rate, 2)

            candidate_hours: float | None = None
            candidate_factor = "expiration"
            if expiry_hours is not None and consumption_hours is not None:
                if consumption_hours < expiry_hours:
                    candidate_hours = consumption_hours
                    candidate_factor = "consumption_rate"
                else:
                    candidate_hours = expiry_hours
                    candidate_factor = "expiration"
            elif expiry_hours is not None:
                candidate_hours = expiry_hours
                candidate_factor = "expiration"
            elif consumption_hours is not None:
                candidate_hours = consumption_hours
                candidate_factor = "consumption_rate"

            if candidate_hours is not None and (
                best_hours is None or candidate_hours < best_hours
            ):
                best_hours = candidate_hours
                best_product_id = ing.product_id
                best_product_name = ing.product.name
                best_factor = candidate_factor
                if candidate_factor == "expiration":
                    best_reason = (
                        f"Через {candidate_hours} ч истечёт срок годности партий ингредиента "
                        f"«{ing.product.name}», после чего остатка не хватит на порцию"
                    )
                else:
                    best_reason = (
                        f"При текущем темпе расхода запас ингредиента «{ing.product.name}» "
                        f"исчерпается примерно через {candidate_hours} ч"
                    )

        if best_hours is None:
            risk_level = "low"
        elif best_hours <= 12.0:
            risk_level = "high"
        elif best_hours <= 48.0:
            risk_level = "medium"
        else:
            risk_level = "low"

        forecasts.append(
            StoplistForecastItem(
                dish_id=dish.id,
                dish_name=dish.name,
                is_currently_available=True,
                max_portions=dish_resp.max_portions,
                limiting_product_id=best_product_id,
                limiting_product_name=best_product_name,
                estimated_hours_until_stoplist=best_hours,
                trigger_factor=best_factor,
                risk_level=risk_level,
                reason=best_reason,
            )
        )

    forecasts.sort(
        key=lambda item: (
            item.estimated_hours_until_stoplist is None,
            item.estimated_hours_until_stoplist or 0.0,
            item.dish_id,
        )
    )
    return forecasts


async def seed_demo_data(db: AsyncSession) -> SimulatorActionResponse:
    existing_products = (await db.scalars(select(Product))).all()
    if existing_products:
        return SimulatorActionResponse(
            action="seed_skipped",
            details="База данных уже содержит номенклатуру; начальное заполнение пропущено",
            created_entities={"products_count": len(existing_products)},
        )

    specs = [
        ("Лосось филе", "г", 1000.0),
        ("Сыр Моцарелла", "г", 1500.0),
        ("Тесто для пиццы", "г", 2000.0),
        ("Томатный соус", "г", 1000.0),
        ("Сливки 33%", "мл", 800.0),
    ]
    products_map: dict[str, Product] = {}
    for name, unit, threshold in specs:
        prod = Product(name=name, unit=unit, min_stock_threshold=threshold)
        db.add(prod)
        products_map[name] = prod
    await db.flush()

    now = datetime.now(timezone.utc)
    supply_urgent = Supply(supply_number="DEMO-SUP-001")
    supply_regular = Supply(supply_number="DEMO-SUP-002")
    db.add_all([supply_urgent, supply_regular])
    await db.flush()

    batches = [
        ProductBatch(
            supply_id=supply_urgent.id,
            product_id=products_map["Лосось филе"].id,
            initial_quantity=600.0,
            remaining_quantity=600.0,
            shelf_life_hours=8,
            expires_at=now + timedelta(hours=8),
        ),
        ProductBatch(
            supply_id=supply_urgent.id,
            product_id=products_map["Сливки 33%"].id,
            initial_quantity=500.0,
            remaining_quantity=500.0,
            shelf_life_hours=14,
            expires_at=now + timedelta(hours=14),
        ),
        ProductBatch(
            supply_id=supply_regular.id,
            product_id=products_map["Сыр Моцарелла"].id,
            initial_quantity=2500.0,
            remaining_quantity=2500.0,
            shelf_life_hours=96,
            expires_at=now + timedelta(hours=96),
        ),
        ProductBatch(
            supply_id=supply_regular.id,
            product_id=products_map["Тесто для пиццы"].id,
            initial_quantity=3000.0,
            remaining_quantity=3000.0,
            shelf_life_hours=72,
            expires_at=now + timedelta(hours=72),
        ),
        ProductBatch(
            supply_id=supply_regular.id,
            product_id=products_map["Томатный соус"].id,
            initial_quantity=1500.0,
            remaining_quantity=1500.0,
            shelf_life_hours=120,
            expires_at=now + timedelta(hours=120),
        ),
    ]
    db.add_all(batches)
    await db.flush()

    pizza = Dish(name="Пицца Маргарита", price=550.0)
    roll = Dish(name="Ролл Филадельфия", price=680.0)
    pasta = Dish(name="Паста Сливочная", price=490.0)
    db.add_all([pizza, roll, pasta])
    await db.flush()

    db.add_all(
        [
            DishIngredient(
                dish_id=pizza.id,
                product_id=products_map["Тесто для пиццы"].id,
                quantity_required=250.0,
            ),
            DishIngredient(
                dish_id=pizza.id,
                product_id=products_map["Сыр Моцарелла"].id,
                quantity_required=150.0,
            ),
            DishIngredient(
                dish_id=pizza.id,
                product_id=products_map["Томатный соус"].id,
                quantity_required=100.0,
            ),
            DishIngredient(
                dish_id=roll.id,
                product_id=products_map["Лосось филе"].id,
                quantity_required=150.0,
            ),
            DishIngredient(
                dish_id=pasta.id,
                product_id=products_map["Сливки 33%"].id,
                quantity_required=120.0,
            ),
            DishIngredient(
                dish_id=pasta.id,
                product_id=products_map["Сыр Моцарелла"].id,
                quantity_required=80.0,
            ),
        ]
    )
    await db.commit()

    await process_order(
        db,
        OrderCreate(
            order_number="DEMO-ORD-001",
            items=[OrderItemCreate(dish_id=pizza.id, quantity=1)],
        ),
    )

    return SimulatorActionResponse(
        action="seed_completed",
        details="Создан демонстрационный набор: 5 продуктов, 2 поставки, 3 блюда и 1 заказ",
        created_entities={
            "products": 5,
            "supplies": 2,
            "dishes": 3,
            "orders": 1,
        },
    )


async def generate_random_event(
    db: AsyncSession, event_type: str = "auto"
) -> SimulatorActionResponse:
    products = (await db.scalars(select(Product).order_by(Product.id))).all()
    if not products:
        return await seed_demo_data(db)

    now = datetime.now(timezone.utc)
    dishes_result = await db.scalars(
        select(Dish).options(
            selectinload(Dish.ingredients).selectinload(DishIngredient.product)
        )
    )
    dishes = dishes_result.all()

    active_batches = (
        await db.scalars(
            select(ProductBatch).where(
                ProductBatch.is_written_off.is_(False),
                ProductBatch.remaining_quantity > 0,
                ProductBatch.expires_at > now,
            )
        )
    ).all()
    avail_map: dict[int, float] = defaultdict(float)
    for b in active_batches:
        avail_map[b.product_id] += b.remaining_quantity

    available_dishes = [
        d for d in dishes if build_dish_response(d, avail_map).is_available
    ]

    chosen_mode = event_type
    if chosen_mode == "auto":
        chosen_mode = "order" if available_dishes and random.random() < 0.65 else "supply"

    stamp = now.strftime("%Y%m%d%H%M%S%f")

    if chosen_mode == "order" and available_dishes:
        dish = random.choice(available_dishes)
        order_number = f"SIM-ORD-{stamp}"
        order = await process_order(
            db,
            OrderCreate(
                order_number=order_number,
                items=[OrderItemCreate(dish_id=dish.id, quantity=1)],
            ),
        )
        return SimulatorActionResponse(
            action="simulated_order",
            details=f"Оформлен тестовый заказ {order.order_number} на блюдо «{dish.name}»",
            created_entities={
                "order_number": order.order_number,
                "dish_name": dish.name,
            },
        )

    target_product = random.choice(products)
    qty = round(max(target_product.min_stock_threshold, 500.0), 2)
    shelf_hours = random.choice([12, 24, 48, 72])
    supply_number = f"SIM-SUP-{stamp}"

    supply = Supply(supply_number=supply_number)
    db.add(supply)
    await db.flush()

    db.add(
        ProductBatch(
            supply_id=supply.id,
            product_id=target_product.id,
            initial_quantity=qty,
            remaining_quantity=qty,
            shelf_life_hours=shelf_hours,
            expires_at=now + timedelta(hours=shelf_hours),
        )
    )
    await db.commit()

    return SimulatorActionResponse(
        action="simulated_supply",
        details=(
            f"Зарегистрирована поставка {supply_number}: «{target_product.name}» "
            f"({qty} {target_product.unit}, срок годности {shelf_hours} ч)"
        ),
        created_entities={
            "supply_number": supply_number,
            "product_name": target_product.name,
            "quantity": qty,
        },
    )