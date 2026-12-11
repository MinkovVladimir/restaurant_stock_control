import asyncio
from datetime import datetime, timezone
import json

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dishes import get_stop_list
from app.api.stock import get_stock_summary
from app.core.database import async_session_maker, get_db
from app.schemas.schemas import (
    ProductDeficitStat,
    SimulatorActionResponse,
    StoplistForecastItem,
    WriteOffAnalyticsResponse,
)
from app.services.analytics_service import (
    forecast_stoplist,
    generate_random_event,
    get_deficit_statistics,
    get_write_off_analytics,
    seed_demo_data,
)
from app.services.inventory_service import calculate_hot_offers, get_stock_alerts

router = APIRouter(tags=["Аналитика, прогнозы и симуляция"])


@router.get("/api/analytics/write-offs", response_model=WriteOffAnalyticsResponse)
async def read_write_off_analytics(db: AsyncSession = Depends(get_db)):
    return await get_write_off_analytics(db)


@router.get("/api/analytics/deficits", response_model=list[ProductDeficitStat])
async def read_deficit_statistics(db: AsyncSession = Depends(get_db)):
    return await get_deficit_statistics(db)


@router.get("/api/analytics/stoplist-forecast", response_model=list[StoplistForecastItem])
async def read_stoplist_forecast(db: AsyncSession = Depends(get_db)):
    return await forecast_stoplist(db)


@router.post("/api/simulator/seed", response_model=SimulatorActionResponse)
async def run_demo_seed(db: AsyncSession = Depends(get_db)):
    return await seed_demo_data(db)


@router.post("/api/simulator/event", response_model=SimulatorActionResponse)
async def run_simulated_event(
    event_type: str = Query(default="auto"),
    db: AsyncSession = Depends(get_db),
):
    return await generate_random_event(db, event_type=event_type)


@router.get("/api/analytics/stream")
async def stream_stock_state(
    interval_seconds: float = Query(default=3.0, ge=0.1, le=60.0),
    max_events: int | None = Query(default=None, ge=1),
):
    async def event_generator():
        sent = 0
        while max_events is None or sent < max_events:
            async with async_session_maker() as session:
                stock_items = await get_stock_summary(session)
                alerts = await get_stock_alerts(session)
                stop_list = await get_stop_list(session)
                hot_offers = await calculate_hot_offers(session)

            payload = {
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "alerts_count": len(alerts),
                "stop_list_count": len(stop_list),
                "hot_offers_count": len(hot_offers),
                "stock": [item.model_dump() for item in stock_items],
            }
            yield f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"
            sent += 1
            if max_events is not None and sent >= max_events:
                break
            await asyncio.sleep(interval_seconds)

    return StreamingResponse(event_generator(), media_type="text/event-stream")