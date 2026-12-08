from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.models import Product
from app.schemas.schemas import ProductCreate, ProductResponse

router = APIRouter(prefix="/api/products", tags=["Продукты"])


@router.post("", response_model=ProductResponse, status_code=status.HTTP_201_CREATED)
async def create_product(payload: ProductCreate, db: AsyncSession = Depends(get_db)):
    existing = await db.scalar(select(Product).where(Product.name == payload.name))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Продукт с таким названием уже существует",
        )

    product = Product(
        name=payload.name,
        unit=payload.unit,
        min_stock_threshold=payload.min_stock_threshold,
    )
    db.add(product)
    await db.commit()
    await db.refresh(product)
    return product


@router.get("", response_model=list[ProductResponse])
async def list_products(db: AsyncSession = Depends(get_db)):
    result = await db.scalars(select(Product).order_by(Product.id))
    return list(result.all())