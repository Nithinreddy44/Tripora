"""Centralized MongoDB Atlas async connection manager using PyMongo AsyncMongoClient."""

import time
from typing import Any

import structlog
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import get_settings

logger = structlog.get_logger("tripora.mongodb")

_mongo_client: AsyncMongoClient | None = None


def is_mongo_configured() -> bool:
    settings = get_settings()
    return bool((settings.MONGODB_URI or "").strip())


def get_mongo_client() -> AsyncMongoClient | None:
    """Return a singleton AsyncMongoClient when MONGODB_URI is configured."""
    global _mongo_client
    settings = get_settings()
    uri = (settings.MONGODB_URI or "").strip()
    if not uri:
        return None
    if _mongo_client is None:
        _mongo_client = AsyncMongoClient(
            uri,
            serverSelectionTimeoutMS=5000,
            connectTimeoutMS=5000,
            socketTimeoutMS=15000,
            maxPoolSize=20,
            minPoolSize=1,
            retryWrites=True,
        )
    return _mongo_client


def get_mongo_db() -> AsyncDatabase | None:
    """Return the configured MongoDB database handle, or None if unconfigured."""
    client = get_mongo_client()
    if client is None:
        return None
    settings = get_settings()
    return client[settings.MONGODB_DATABASE or "tripora"]


async def ping_mongo() -> dict[str, Any]:
    """Run a live ping against MongoDB Atlas without leaking credentials."""
    settings = get_settings()
    db_name = settings.MONGODB_DATABASE or "tripora"
    client = get_mongo_client()
    if client is None:
        return {
            "status": "not_configured",
            "database": db_name,
            "latency_ms": None,
            "detail": "Set MONGODB_URI in the backend environment to connect MongoDB Atlas.",
        }

    started = time.perf_counter()
    try:
        await client.admin.command("ping")
        latency_ms = round((time.perf_counter() - started) * 1000, 2)
        return {
            "status": "connected",
            "database": db_name,
            "latency_ms": latency_ms,
        }
    except PyMongoError as exc:
        logger.warning("mongodb_ping_failed", error_type=type(exc).__name__)
        return {
            "status": "error",
            "database": db_name,
            "latency_ms": None,
            "detail": f"MongoDB ping failed ({type(exc).__name__}). Check MONGODB_URI and Atlas IP allowlist.",
        }


async def close_mongo() -> None:
    """Close the MongoDB client cleanly on FastAPI shutdown."""
    global _mongo_client
    if _mongo_client is not None:
        try:
            await _mongo_client.close()
        finally:
            _mongo_client = None
