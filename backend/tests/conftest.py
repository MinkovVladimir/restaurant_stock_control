import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.core.database import Base, get_db
from app.main import app

ADMIN_DB_URL = "postgresql+asyncpg://postgres:postgres@db:5432/postgres"
TEST_DB_URL = "postgresql+asyncpg://postgres:postgres@db:5432/restaurant_test_db"


@pytest_asyncio.fixture(scope="session", autouse=True)
async def prepare_test_database():
    admin_engine = create_async_engine(ADMIN_DB_URL, isolation_level="AUTOCOMMIT", poolclass=NullPool)
    async with admin_engine.connect() as conn:
        exists = await conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = 'restaurant_test_db'")
        )
        if not exists:
            await conn.execute(text("CREATE DATABASE restaurant_test_db"))
    await admin_engine.dispose()


@pytest_asyncio.fixture
async def db_session():
    test_engine = create_async_engine(TEST_DB_URL, poolclass=NullPool)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    session_maker = async_sessionmaker(test_engine, class_=AsyncSession, expire_on_commit=False)
    async with session_maker() as session:
        yield session

    await test_engine.dispose()


@pytest_asyncio.fixture
async def client(db_session):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app.dependency_overrides.clear()