from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import dishes, orders, products, stock, supplies   
from app.core.database import Base, engine
from app.models import models


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(
    title="Restaurant Stock Control API",
    description="Система мониторинга остатков, сроков годности и стоп-листов",
    version="0.2.0",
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


@app.get("/health", tags=["Система"])
async def health_check():
    return {"status": "ok"}