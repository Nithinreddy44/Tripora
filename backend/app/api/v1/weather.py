import uuid

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.integrations.currency import get_exchange_rates
from app.integrations.weather import fetch_destination_weather
from app.models.geography import Destination

router = APIRouter(tags=["weather-and-currency"])


@router.get("/weather/destination/{destination_id}")
async def get_destination_weather(destination_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    dest = (
        await db.execute(select(Destination).where(Destination.id == destination_id))
    ).scalar_one_or_none()
    if not dest:
        raise HTTPException(status_code=404, detail="Destination not found")
    return await fetch_destination_weather(db, dest.slug, dest.latitude, dest.longitude)


@router.get("/currency/rates")
async def currency_rates(
    base: str = Query(default="USD", min_length=3, max_length=3, pattern="^[A-Za-z]{3}$"),
    db: AsyncSession = Depends(get_db),
):
    return await get_exchange_rates(db, base_currency=base.upper())
