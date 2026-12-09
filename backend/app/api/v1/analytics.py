from typing import Any, Literal

import structlog
from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field

from app.api.deps import AuthContext, get_optional_auth
from app.core.rate_limit import rate_limit

logger = structlog.get_logger("tripora.analytics")

router = APIRouter(prefix="/analytics", tags=["analytics"])


class AnalyticsEventIn(BaseModel):
    event_name: Literal["search", "plan_trip_start", "ai_question", "booking_click"]
    path: str = Field(default="/", max_length=240)
    properties: dict[str, Any] = Field(default_factory=dict)


@router.post(
    "/events",
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit("analytics_events", max_requests=120, window_seconds=60))],
)
async def record_analytics_event(
    payload: AnalyticsEventIn,
    auth: AuthContext | None = Depends(get_optional_auth),
):
    safe_props = {
        str(k)[:40]: (str(v)[:120] if not isinstance(v, (int, float, bool)) else v)
        for k, v in list(payload.properties.items())[:12]
    }
    logger.info(
        "tripora_product_event",
        event_name=payload.event_name,
        path=payload.path,
        user_id=str(auth.user.id) if auth else None,
        properties=safe_props,
    )
    return {"accepted": True, "event_name": payload.event_name}
