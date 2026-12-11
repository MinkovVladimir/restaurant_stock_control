from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.models import Dish, DishIngredient, Product
from app.schemas.schemas import DishCreate, DishResponse, HotOfferResponse
from app.services.inventory_service import (
    build_dish_response,
    calculate_hot_offers,
    get_available_quantities_map,
)

router = APIRouter(prefix="/api/dishes", tags=["Блюда и стоп-лист"])


@router.post("", response_model=DishResponse, status_code=status.HTTP_201_CREATED)
async def create_dish(payload: DishCreate, db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(select(Dish).where(Dish.name == payload.name))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Блюдо с таким названием уже существует",
        )

    product_ids = {item.product_id for item in payload.ingredients}
    if len(product_ids) != len(payload.ingredients):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Ингредиенты в составе блюда не должны дублироваться",
        )

    products_result = await db.scalars(
        select(Product).where(Product.id.in_(product_ids))
    )
    found_ids = {p.id for p in products_result.all()}
    missing_ids = product_ids - found_ids
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Продукты не найдены: {sorted(missing_ids)}",
        )

    dish = Dish(name=payload.name, price=payload.price)
    db.add(dish)
    await db.flush()

    for item in payload.ingredients:
        db.add(
            DishIngredient(
                dish_id=dish.id,
                product_id=item.product_id,
                quantity_required=item.quantity_required,
            )
        )

    await db.commit()

    created_dish = await db.scalar(
        select(Dish)
        .where(Dish.id == dish.id)
        .options(selectinload(Dish.ingredients).selectinload(DishIngredient.product))
    )
    now = datetime.now(timezone.utc)
    available_map = await get_available_quantities_map(db, now)
    return build_dish_response(created_dish, available_map)


@router.get("", response_model=list[DishResponse])
async def list_dishes(db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    available_map = await get_available_quantities_map(db, now)
    result = await db.scalars(
        select(Dish)
        .options(selectinload(Dish.ingredients).selectinload(DishIngredient.product))
        .order_by(Dish.id)
    )
    return [build_dish_response(dish, available_map) for dish in result.all()]


@router.get("/stop-list", response_model=list[DishResponse])
async def get_stop_list(db: AsyncSession = Depends(get_db)):
    dishes = await list_dishes(db)
    return [dish for dish in dishes if not dish.is_available]

@router.get("/hot-offers", response_model=list[HotOfferResponse])
async def get_hot_offers(
    hours: int = Query(default=48, gt=0),
    db: AsyncSession = Depends(get_db),
):
    return await calculate_hot_offers(db, hours_threshold=hours)