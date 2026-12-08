from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.models import Product, ProductBatch, Supply
from app.schemas.schemas import BatchResponse, SupplyCreate, SupplyResponse

router = APIRouter(prefix="/api/supplies", tags=["Поставки"])


def _serialize_batch(batch: ProductBatch, supply_number: str, now: datetime) -> BatchResponse:
    remaining_hours = round((batch.expires_at - now).total_seconds() / 3600, 2)
    if batch.is_written_off:
        batch_status = "written_off"
    elif remaining_hours <= 0:
        batch_status = "expired"
    elif remaining_hours <= 24:
        batch_status = "expiring_soon"
    else:
        batch_status = "fresh"

    return BatchResponse(
        id=batch.id,
        supply_id=batch.supply_id,
        supply_number=supply_number,
        product_id=batch.product_id,
        product_name=batch.product.name,
        unit=batch.product.unit,
        initial_quantity=batch.initial_quantity,
        remaining_quantity=batch.remaining_quantity,
        shelf_life_hours=batch.shelf_life_hours,
        expires_at=batch.expires_at,
        remaining_hours=remaining_hours,
        status=batch_status,
        is_written_off=batch.is_written_off,
        created_at=batch.created_at,
    )


@router.post("", response_model=SupplyResponse, status_code=status.HTTP_201_CREATED)
async def create_supply(payload: SupplyCreate, db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(
        select(Supply).where(Supply.supply_number == payload.supply_number)
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Поставка с таким номером уже существует",
        )

    product_ids = {item.product_id for item in payload.items}
    products_result = await db.scalars(select(Product).where(Product.id.in_(product_ids)))
    products_map = {p.id: p for p in products_result.all()}

    missing_ids = product_ids - set(products_map.keys())
    if missing_ids:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Продукты не найдены: {sorted(missing_ids)}",
        )

    now = datetime.now(timezone.utc)
    supply = Supply(supply_number=payload.supply_number)
    db.add(supply)
    await db.flush()

    for item in payload.items:
        batch = ProductBatch(
            supply_id=supply.id,
            product_id=item.product_id,
            initial_quantity=item.quantity,
            remaining_quantity=item.quantity,
            shelf_life_hours=item.shelf_life_hours,
            expires_at=now + timedelta(hours=item.shelf_life_hours),
        )
        db.add(batch)

    await db.commit()

    created_supply = await db.scalar(
        select(Supply)
        .where(Supply.id == supply.id)
        .options(selectinload(Supply.batches).selectinload(ProductBatch.product))
    )

    return SupplyResponse(
        id=created_supply.id,
        supply_number=created_supply.supply_number,
        created_at=created_supply.created_at,
        batches=[
            _serialize_batch(b, created_supply.supply_number, now)
            for b in created_supply.batches
        ],
    )


@router.get("", response_model=list[SupplyResponse])
async def list_supplies(db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    result = await db.scalars(
        select(Supply)
        .options(selectinload(Supply.batches).selectinload(ProductBatch.product))
        .order_by(Supply.created_at.desc())
    )
    supplies = result.all()

    return [
        SupplyResponse(
            id=s.id,
            supply_number=s.supply_number,
            created_at=s.created_at,
            batches=[_serialize_batch(b, s.supply_number, now) for b in s.batches],
        )
        for s in supplies
    ]