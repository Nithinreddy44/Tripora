"""Phase 6 AI Travel Assistant, Conversation History, Suggestions, Action Confirmation & Health APIs."""

import json
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth, get_optional_auth
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.integrations.ai import get_ai_provider
from app.models.community import AIConversation, AIMessage, KnowledgeDocument
from app.models.operations import FeatureFlag
from app.schemas.ai import (
    AIActionConfirmIn,
    AIActionConfirmOut,
    AIChatRequestIn,
    AIConversationMessageIn,
)
from app.services.ai_orchestrator import (
    confirm_and_execute_planner_action,
    orchestrate_ai_reply,
)
from app.services.audit import write_audit_log
from app.services.rag_service import retrieve_travel_knowledge

router = APIRouter(prefix="/ai", tags=["ai"])

DEFAULT_PROMPT_SUGGESTIONS = [
    "What are the best places to visit in Rameswaram?",
    "Create a two-day Rameswaram itinerary with a balanced pace.",
    "What is the best time to visit Kyoto?",
    "Suggest budget-friendly destinations for a family vacation.",
    "Compare Rameswaram and Jaipur.",
]


async def _handle_chat_turn(
    db: AsyncSession,
    auth: AuthContext | None,
    conv: AIConversation | None,
    message: str,
    destination_slug: str | None = None,
    trip_id: uuid.UUID | None = None,
) -> tuple[AIConversation, dict]:
    if conv is None:
        conv = AIConversation(
            user_id=auth.user.id if auth else None,
            title=message[:90],
            context_json=json.dumps({"destination_slug": destination_slug}),
        )
        db.add(conv)
        await db.flush()

    db.add(AIMessage(conversation_id=conv.id, role="user", content=message))
    await db.flush()

    reply, _ = await orchestrate_ai_reply(
        db=db,
        user_id=auth.user.id if auth else None,
        conversation_id=conv.id,
        question=message,
        destination_slug=destination_slug,
        trip_id=trip_id,
    )

    assistant_msg = AIMessage(
        conversation_id=conv.id,
        role="assistant",
        content=reply.answer,
        response_type=reply.response_type,
        provider=reply.provider,
        model=reply.model,
        confidence=reply.confidence,
        structured_payload_json=json.dumps(reply.model_dump(mode="json")),
        sources_json=json.dumps([s.model_dump(mode="json") for s in reply.sources]),
    )
    db.add(assistant_msg)
    await db.commit()
    await db.refresh(assistant_msg)

    dest_out = reply.destinations[0].slug if reply.destinations else destination_slug
    return conv, {
        "conversation_id": str(conv.id),
        "message_id": str(assistant_msg.id),
        "destination_slug": dest_out,
        **reply.model_dump(mode="json"),
    }


@router.post(
    "/chat",
    dependencies=[Depends(rate_limit("ai_chat", max_requests=35, window_seconds=60))],
)
async def ai_chat(
    payload: AIChatRequestIn,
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
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found")

    conv, response_payload = await _handle_chat_turn(
        db=db,
        auth=auth,
        conv=conv,
        message=payload.message,
        destination_slug=payload.destination_slug,
        trip_id=payload.trip_id,
    )

    if payload.stream:
        async def _sse_stream():
            words = response_payload["answer"].split(" ")
            for i in range(0, len(words), 6):
                chunk = " ".join(words[i : i + 6])
                if i > 0:
                    chunk = " " + chunk
                yield f"data: {json.dumps({'type': 'delta', 'content': chunk})}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'payload': response_payload})}\n\n"

        return StreamingResponse(_sse_stream(), media_type="text/event-stream")

    return response_payload


@router.get("/conversations")
async def list_ai_conversations(
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    total = (
        await db.execute(
            select(func.count(AIConversation.id)).where(
                AIConversation.user_id == auth.user.id,
                AIConversation.deleted_at.is_(None),
            )
        )
    ).scalar() or 0

    rows = (
        await db.execute(
            select(AIConversation)
            .where(AIConversation.user_id == auth.user.id, AIConversation.deleted_at.is_(None))
            .order_by(AIConversation.updated_at.desc())
            .offset(offset)
            .limit(limit)
        )
    ).scalars().all()

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "conversations": [
            {
                "id": str(c.id),
                "title": c.title,
                "created_at": c.created_at,
                "updated_at": c.updated_at,
            }
            for c in rows
        ],
    }


@router.get("/conversations/{conversation_id}")
async def get_ai_conversation(
    conversation_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    conv = (
        await db.execute(
            select(AIConversation)
            .where(
                AIConversation.id == conversation_id,
                AIConversation.user_id == auth.user.id,
                AIConversation.deleted_at.is_(None),
            )
            .options(selectinload(AIConversation.messages))
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    formatted_msgs = []
    for m in conv.messages:
        structured = None
        if m.structured_payload_json:
            try:
                structured = json.loads(m.structured_payload_json)
            except Exception:
                structured = None
        formatted_msgs.append(
            {
                "id": str(m.id),
                "role": m.role,
                "content": m.content,
                "response_type": m.response_type,
                "provider": m.provider,
                "model": m.model,
                "confidence": m.confidence,
                "sources": json.loads(m.sources_json or "[]"),
                "structured": structured,
                "created_at": m.created_at,
            }
        )

    return {
        "id": str(conv.id),
        "title": conv.title,
        "created_at": conv.created_at,
        "updated_at": conv.updated_at,
        "messages": formatted_msgs,
    }


@router.delete("/conversations/{conversation_id}")
async def delete_ai_conversation(
    conversation_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    conv = (
        await db.execute(
            select(AIConversation).where(
                AIConversation.id == conversation_id,
                AIConversation.user_id == auth.user.id,
                AIConversation.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    conv.deleted_at = datetime.now(timezone.utc)
    await write_audit_log(db, auth.user.id, "ai.conversation_deleted", "ai_conversation", str(conv.id))
    await db.commit()
    return {"deleted": True}


@router.post(
    "/conversations/{conversation_id}/messages",
    dependencies=[Depends(rate_limit("ai_chat", max_requests=35, window_seconds=60))],
)
async def append_conversation_message(
    conversation_id: uuid.UUID,
    payload: AIConversationMessageIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    conv = (
        await db.execute(
            select(AIConversation).where(
                AIConversation.id == conversation_id,
                AIConversation.user_id == auth.user.id,
                AIConversation.deleted_at.is_(None),
            )
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    _, response_payload = await _handle_chat_turn(
        db=db,
        auth=auth,
        conv=conv,
        message=payload.message,
        destination_slug=payload.destination_slug,
        trip_id=payload.trip_id,
    )
    return response_payload


@router.post(
    "/conversations/{conversation_id}/regenerate",
    dependencies=[Depends(rate_limit("ai_chat", max_requests=25, window_seconds=60))],
)
async def regenerate_last_reply(
    conversation_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    conv = (
        await db.execute(
            select(AIConversation)
            .where(
                AIConversation.id == conversation_id,
                AIConversation.user_id == auth.user.id,
                AIConversation.deleted_at.is_(None),
            )
            .options(selectinload(AIConversation.messages))
        )
    ).scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    last_user_msg = next((m for m in reversed(conv.messages) if m.role == "user"), None)
    if not last_user_msg:
        raise HTTPException(status_code=400, detail="No user message found to regenerate")

    ctx = {}
    if conv.context_json:
        try:
            ctx = json.loads(conv.context_json)
        except Exception:
            ctx = {}

    reply, _ = await orchestrate_ai_reply(
        db=db,
        user_id=auth.user.id,
        conversation_id=conv.id,
        question=last_user_msg.content,
        destination_slug=ctx.get("destination_slug"),
    )
    assistant_msg = AIMessage(
        conversation_id=conv.id,
        role="assistant",
        content=reply.answer,
        response_type=reply.response_type,
        provider=reply.provider,
        model=reply.model,
        confidence=reply.confidence,
        structured_payload_json=json.dumps(reply.model_dump(mode="json")),
        sources_json=json.dumps([s.model_dump(mode="json") for s in reply.sources]),
    )
    db.add(assistant_msg)
    await db.commit()
    await db.refresh(assistant_msg)

    return {
        "conversation_id": str(conv.id),
        "message_id": str(assistant_msg.id),
        **reply.model_dump(mode="json"),
    }


@router.post("/actions/confirm", response_model=AIActionConfirmOut)
async def confirm_planner_action(
    payload: AIActionConfirmIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await confirm_and_execute_planner_action(db, auth.user.id, payload)


@router.get("/suggestions")
async def ai_suggestions(
    destination_slug: str | None = Query(default=None, max_length=120),
    auth: AuthContext | None = Depends(get_optional_auth),
    db: AsyncSession = Depends(get_db),
):
    retrieval = await retrieve_travel_knowledge(
        db=db,
        question=f"recommended destinations {destination_slug or ''}",
        user_id=auth.user.id if auth else None,
        destination_slug=destination_slug,
    )
    recs = [
        {
            "id": str(d.id),
            "slug": d.slug,
            "name": d.name,
            "country_name": d.country.name if d.country else "",
            "reason": reason,
        }
        for _, reason, d in retrieval["recommended_destinations"][:3]
    ]
    return {
        "prompts": DEFAULT_PROMPT_SUGGESTIONS,
        "recommended_destinations": recs,
    }


@router.get("/health")
async def ai_health(db: AsyncSession = Depends(get_db)):
    settings = get_settings()
    provider = get_ai_provider()
    flag = (
        await db.execute(select(FeatureFlag).where(FeatureFlag.key == "ai_assistant_enabled"))
    ).scalar_one_or_none()
    chunks_count = (
        await db.execute(
            select(func.count(KnowledgeDocument.id)).where(KnowledgeDocument.deleted_at.is_(None))
        )
    ).scalar() or 0
    return {
        "ai_enabled": flag.is_enabled if flag else True,
        "provider": settings.AI_PROVIDER if provider.is_configured else "catalog-rag",
        "model": settings.AI_MODEL if provider.is_configured else "deterministic-grounded-v1",
        "llm_configured": provider.is_configured,
        "knowledge_chunks_indexed": chunks_count,
    }
