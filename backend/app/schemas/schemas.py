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
    
    
class DishIngredientCreate(BaseModel):
    product_id: int
    quantity_required: float = Field(gt=0)


class DishCreate(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    price: float = Field(gt=0)
    ingredients: list[DishIngredientCreate] = Field(min_length=1)


class DishIngredientResponse(BaseModel):
    product_id: int
    product_name: str
    unit: str
    quantity_required: float
    available_quantity: float
    is_enough: bool


class DishResponse(BaseModel):
    id: int
    name: str
    price: float
    is_available: bool
    max_portions: int
    missing_ingredients: list[str]
    ingredients: list[DishIngredientResponse]


class OrderItemCreate(BaseModel):
    dish_id: int
    quantity: int = Field(gt=0)


class OrderCreate(BaseModel):
    order_number: str = Field(min_length=1, max_length=100)
    items: list[OrderItemCreate] = Field(min_length=1)


class OrderItemResponse(BaseModel):
    dish_id: int
    dish_name: str
    quantity: int
    price_per_unit: float
    subtotal: float


class OrderResponse(BaseModel):
    id: int
    order_number: str
    status: str
    total_price: float
    created_at: datetime
    items: list[OrderItemResponse]
    
    
class WriteOffResponse(BaseModel):
    written_off_batches_count: int
    total_written_off_quantity: float


class StockAlertResponse(BaseModel):
    alert_type: str
    severity: str
    product_id: int
    product_name: str
    batch_id: int | None = None
    supply_number: str | None = None
    quantity: float
    unit: str
    remaining_hours: float | None = None
    message: str


class SupplyRecommendationResponse(BaseModel):
    product_id: int
    product_name: str
    unit: str
    available_quantity: float
    expiring_soon_quantity: float
    projected_available_quantity: float
    min_stock_threshold: float
    recommended_order_quantity: float
    urgency: str
    reason: str
    dependent_dishes: list[str]
    
class HotOfferIngredientDetail(BaseModel):
    product_id: int
    product_name: str
    unit: str
    batch_id: int
    supply_number: str
    batch_remaining_quantity: float
    quantity_required: float
    portions_to_clear_batch: float
    remaining_hours: float
    dishes_using_product_count: int
    ingredient_score: float


class HotOfferResponse(BaseModel):
    dish_id: int
    dish_name: str
    price: float
    max_portions: int
    priority_score: float
    priority_level: str
    recommendation_reason: str
    reasons: list[str]
    expiring_ingredients: list[HotOfferIngredientDetail]
    
    
class ProductWriteOffStat(BaseModel):
    product_id: int
    product_name: str
    unit: str
    written_off_batches_count: int
    total_written_off_quantity: float
    total_supplied_quantity: float
    loss_percentage: float


class WriteOffEventItem(BaseModel):
    movement_id: int
    batch_id: int
    supply_number: str
    product_name: str
    quantity: float
    unit: str
    created_at: datetime


class WriteOffAnalyticsResponse(BaseModel):
    total_written_off_batches: int
    total_written_off_events: int
    by_product: list[ProductWriteOffStat]
    recent_write_offs: list[WriteOffEventItem]


class ProductDeficitStat(BaseModel):
    product_id: int
    product_name: str
    unit: str
    available_quantity: float
    min_stock_threshold: float
    deficit_gap: float
    coverage_ratio: float
    total_consumed_quantity: float
    dependent_dishes_count: int
    dependent_dishes: list[str]
    deficit_score: float
    status: str


class StoplistForecastItem(BaseModel):
    dish_id: int
    dish_name: str
    is_currently_available: bool
    max_portions: int
    limiting_product_id: int | None = None
    limiting_product_name: str | None = None
    estimated_hours_until_stoplist: float | None = None
    trigger_factor: str
    risk_level: str
    reason: str


class SimulatorActionResponse(BaseModel):
    action: str
    details: str
    created_entities: dict[str, int | str]