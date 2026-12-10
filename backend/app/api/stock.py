from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.supplies import _serialize_batch
from app.core.database import get_db
from app.models.models import Product, ProductBatch
from app.schemas.schemas import (
    BatchResponse,
    ProductStockResponse,
    StockAlertResponse,
    SupplyRecommendationResponse,
    WriteOffResponse,
)
from app.services.inventory_service import (
    analyze_supply_recommendations,
    get_stock_alerts,
    write_off_expired_batches,
)

router = APIRouter(prefix="/api/stock", tags=["Склад и сроки годности"])


@router.get("", response_model=list[ProductStockResponse])
async def get_stock_summary(db: AsyncSession = Depends(get_db)):
    now = datetime.now(timezone.utc)
    result = await db.scalars(
        select(Product).options(selectinload(Product.batches)).order_by(Product.id)
    )
    products = result.all()

    summary: list[ProductStockResponse] = []
    for product in products:
        available = 0.0
        expiring_soon = 0.0
        expired = 0.0
        active_batches = 0

        for batch in product.batches:
            if batch.is_written_off or batch.remaining_quantity <= 0:
                continue

            remaining_hours = (batch.expires_at - now).total_seconds() / 3600
            if remaining_hours <= 0:
                expired += batch.remaining_quantity
            else:
                available += batch.remaining_quantity
                active_batches += 1
                if remaining_hours <= 24:
                    expiring_soon += batch.remaining_quantity

        available = round(available, 3)
        expiring_soon = round(expiring_soon, 3)
        expired = round(expired, 3)
        needs_restock = available < product.min_stock_threshold
        recommended = (
            round(product.min_stock_threshold * 1.5 - available, 2)
            if needs_restock
            else 0.0
        )

        summary.append(
            ProductStockResponse(
                product_id=product.id,
                product_name=product.name,
                unit=product.unit,
                min_stock_threshold=product.min_stock_threshold,
                available_quantity=available,
                expiring_soon_quantity=expiring_soon,
                expired_quantity=expired,
                active_batches_count=active_batches,
                needs_restock=needs_restock,
                recommended_order_quantity=recommended,
            )
        )

    return summary


@router.get("/batches", response_model=list[BatchResponse])
async def get_batches(
    include_empty: bool = False,
    status_filter: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    query = (
        select(ProductBatch)
        .options(
            selectinload(ProductBatch.product),
            selectinload(ProductBatch.supply),
        )
        .order_by(ProductBatch.expires_at.asc())
    )
    if not include_empty:
        query = query.where(ProductBatch.remaining_quantity > 0)

    result = await db.scalars(query)
    batches = [_serialize_batch(b, b.supply.supply_number, now) for b in result.all()]
    if status_filter:
        return [b for b in batches if b.status == status_filter]
    return batches


@router.get("/expiring", response_model=list[BatchResponse])
async def get_expiring_batches(
    hours: int = Query(default=24, gt=0),
    db: AsyncSession = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    deadline = now + timedelta(hours=hours)
    result = await db.scalars(
        select(ProductBatch)
        .where(
            ProductBatch.is_written_off.is_(False),
            ProductBatch.remaining_quantity > 0,
            ProductBatch.expires_at > now,
            ProductBatch.expires_at <= deadline,
        )
        .options(
            selectinload(ProductBatch.product),
            selectinload(ProductBatch.supply),
        )
        .order_by(ProductBatch.expires_at.asc())
    )
    return [_serialize_batch(b, b.supply.supply_number, now) for b in result.all()]


@router.get("/alerts", response_model=list[StockAlertResponse])
async def list_stock_alerts(
    hours: int = Query(default=24, gt=0),
    db: AsyncSession = Depends(get_db),
):
    return await get_stock_alerts(db, hours_threshold=hours)


@router.get("/recommendations", response_model=list[SupplyRecommendationResponse])
async def get_restock_recommendations(db: AsyncSession = Depends(get_db)):
    return await analyze_supply_recommendations(db)


@router.post("/write-off-expired", response_model=WriteOffResponse)
async def trigger_expired_write_off(db: AsyncSession = Depends(get_db)):
    return await write_off_expired_batches(db)