"""Centralized MongoDB Atlas async connection manager using PyMongo AsyncMongoClient."""

import asyncio
import time
from typing import Any

import structlog
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

try:
    import certifi
except ImportError:  # pragma: no cover
    certifi = None

from app.core.config import get_settings

logger = structlog.get_logger("tripora.mongodb")

_mongo_clients: dict[int, AsyncMongoClient] = {}


def is_mongo_configured() -> bool:
    settings = get_settings()
    return bool((settings.MONGODB_URI or "").strip())


def get_mongo_client() -> AsyncMongoClient | None:
    """Return an AsyncMongoClient bound to the current running event loop."""
    settings = get_settings()
    uri = (settings.MONGODB_URI or "").strip()
    if not uri:
        return None
    try:
        loop_id = id(asyncio.get_running_loop())
    except RuntimeError:
        loop_id = 0
    client = _mongo_clients.get(loop_id)
    if client is None:
        kwargs: dict[str, Any] = {
            "serverSelectionTimeoutMS": 10000,
            "connectTimeoutMS": 10000,
            "socketTimeoutMS": 20000,
            "maxPoolSize": 20,
            "minPoolSize": 1,
            "retryWrites": True,
        }
        if certifi is not None:
            kwargs["tlsCAFile"] = certifi.where()
        client = AsyncMongoClient(uri, **kwargs)
        _mongo_clients[loop_id] = client
    return client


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
    """Close all loop-bound MongoDB clients cleanly on FastAPI shutdown."""
    clients = list(_mongo_clients.values())
    _mongo_clients.clear()
    for client in clients:
        try:
            await client.close()
        except Exception:
            pass
