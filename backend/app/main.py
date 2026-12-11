import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import analytics, dishes, orders, products, stock, supplies
from app.core.database import Base, async_session_maker, engine
from app.models import models
from app.services.inventory_service import write_off_expired_batches


async def auto_write_off_worker(interval_seconds: int = 60):
    while True:
        await asyncio.sleep(interval_seconds)
        async with async_session_maker() as session:
            await write_off_expired_batches(session)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    worker_task = asyncio.create_task(auto_write_off_worker())
    try:
        yield
    finally:
        worker_task.cancel()
        with suppress(asyncio.CancelledError):
            await worker_task


app = FastAPI(
    title="Restaurant Stock Control API",
    description="Система мониторинга остатков, сроков годности и стоп-листов",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(products.router)
app.include_router(supplies.router)
app.include_router(stock.router)
app.include_router(dishes.router)
app.include_router(orders.router)
app.include_router(analytics.router)


@app.get("/health", tags=["Система"])
async def health_check():
    return {"status": "ok"}