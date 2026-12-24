from contextlib import asynccontextmanager
from pathlib import Path

import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1.router import api_router
from app.core.config import get_settings
from app.core.database import AsyncSessionLocal, Base, engine
from app.core.logging import configure_logging
from app.core.mongodb import close_mongo, get_mongo_db, is_mongo_configured, ping_mongo
from app.services.mongo_schema import ensure_mongo_indexes_and_validators, sync_sql_to_mongo
from app.services.seed import ensure_seed_data

settings = get_settings()
configure_logging(settings.LOG_LEVEL)
logger = structlog.get_logger("tripora.api")


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        from sqlalchemy import text
        for ddl in (
            "ALTER TABLE media_assets ADD COLUMN thumbnail_url VARCHAR(800)",
            "ALTER TABLE media_assets ADD COLUMN source_website VARCHAR(120)",
            "ALTER TABLE media_assets ADD COLUMN creator_name VARCHAR(200)",
            "ALTER TABLE media_assets ADD COLUMN licence_name VARCHAR(120)",
            "ALTER TABLE media_assets ADD COLUMN image_category VARCHAR(48) NOT NULL DEFAULT 'main_destination'",
            "ALTER TABLE media_assets ADD COLUMN verification_status VARCHAR(32) NOT NULL DEFAULT 'verified'",
            "ALTER TABLE media_assets ADD COLUMN last_verified_at TIMESTAMP WITH TIME ZONE",
            "ALTER TABLE media_assets ADD COLUMN country_name VARCHAR(120)",
            "ALTER TABLE media_assets ADD COLUMN region_name VARCHAR(120)",
            "ALTER TABLE media_assets ADD COLUMN city_name VARCHAR(120)",
            "ALTER TABLE media_assets ADD COLUMN attraction_name VARCHAR(180)",
        ):
            try:
                async with conn.begin_nested():
                    await conn.execute(text(ddl))
            except Exception:
                pass
    async with AsyncSessionLocal() as db:
        await ensure_seed_data(db)
        if is_mongo_configured():
            mongo_ping = await ping_mongo()
            if mongo_ping["status"] == "connected":
                mdb = get_mongo_db()
                if mdb is not None:
                    existing_dest = await mdb["destinations"].count_documents({}, limit=1)
                    if existing_dest == 0:
                        await ensure_mongo_indexes_and_validators(mdb)
                        await sync_sql_to_mongo(db, mdb)
                logger.info("mongodb_auto_connected", database=mongo_ping["database"])
            else:
                logger.warning("mongodb_auto_connect_pending", detail=mongo_ping.get("detail"))
    logger.info("tripora_api_started", env=settings.APP_ENV)
    yield
    await close_mongo()
    await engine.dispose()


app = FastAPI(
    title="Tripora API",
    version="0.1.0",
    description="Global Travel Discovery, Planning & AI Travel Assistant Platform API",
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
    docs_url=f"{settings.API_V1_PREFIX}/docs",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)

uploads_path = Path(settings.UPLOAD_DIR)
uploads_path.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(uploads_path)), name="uploads")
