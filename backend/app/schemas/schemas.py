from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class ProductCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    unit: str = Field(min_length=1, max_length=32)
    min_stock_threshold: float = Field(default=0.0, ge=0)


class ProductResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    unit: str
    min_stock_threshold: float


class SupplyItemCreate(BaseModel):
    product_id: int
    quantity: float = Field(gt=0)
    shelf_life_hours: int = Field(gt=0)


class SupplyCreate(BaseModel):
    supply_number: str = Field(min_length=1, max_length=100)
    items: list[SupplyItemCreate] = Field(min_length=1)


class BatchResponse(BaseModel):
    id: int
    supply_id: int
    supply_number: str
    product_id: int
    product_name: str
    unit: str
    initial_quantity: float
    remaining_quantity: float
    shelf_life_hours: int
    expires_at: datetime
    remaining_hours: float
    status: str
    is_written_off: bool
    created_at: datetime


class SupplyResponse(BaseModel):
    id: int
    supply_number: str
    created_at: datetime
    batches: list[BatchResponse]


class ProductStockResponse(BaseModel):
    product_id: int
    product_name: str
    unit: str
    min_stock_threshold: float
    available_quantity: float
    expiring_soon_quantity: float
    expired_quantity: float
    active_batches_count: int
    needs_restock: bool
    recommended_order_quantity: float