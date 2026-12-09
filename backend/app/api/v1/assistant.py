"""Backwards-compatible /assistant router delegating directly to the Phase 6 AI/RAG engine."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.api.v1.ai import _handle_chat_turn, get_ai_conversation, list_ai_conversations
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.community import AIConversation
from app.schemas.trips import AssistantChatIn

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.post(
    "/chat",
    dependencies=[Depends(rate_limit("ai_chat", max_requests=35, window_seconds=60))],
)
async def chat_with_assistant(
    payload: AssistantChatIn,
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    conv: AIConversation | None = None
    if payload.conversation_id:
        if not auth:
            raise HTTPException(status_code=401, detail="Authentication required for saved conversations")
        conv = (
            await db.execute(
                select(AIConversation).where(
                    AIConversation.id == payload.conversation_id,
                    AIConversation.user_id == auth.user.id,
                    AIConversation.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()

    _, response_payload = await _handle_chat_turn(
        db=db,
        auth=auth,
        conv=conv,
        message=payload.message,
        destination_slug=payload.destination_slug,
    )
    return response_payload


@router.get("/conversations")
async def list_conversations(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    res = await list_ai_conversations(limit=20, offset=0, auth=auth, db=db)
    return res["conversations"]


@router.get("/conversations/{conversation_id}")
async def get_conversation(
    conversation_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await get_ai_conversation(conversation_id=conversation_id, auth=auth, db=db)
