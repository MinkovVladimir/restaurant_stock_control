from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.models.models import Order, OrderItem
from app.schemas.schemas import OrderCreate, OrderResponse
from app.services.inventory_service import process_order, serialize_order

router = APIRouter(prefix="/api/orders", tags=["Заказы"])


@router.post("", response_model=OrderResponse, status_code=status.HTTP_201_CREATED)
async def create_order(payload: OrderCreate, db: AsyncSession = Depends(get_db)):
    return await process_order(db, payload)


@router.get("", response_model=list[OrderResponse])
async def list_orders(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(
        select(Order)
        .options(selectinload(Order.items).selectinload(OrderItem.dish))
        .order_by(Order.created_at.desc())
    )
    return [serialize_order(order) for order in result.all()]