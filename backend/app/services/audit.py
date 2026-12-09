import json
import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models.operations import AuditLog


async def write_audit_log(
    db: AsyncSession,
    actor_id: uuid.UUID | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    ip_address: str | None = None,
    metadata: dict | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            ip_address=ip_address,
            metadata_json=json.dumps(metadata or {}, default=str),
        )
    )
    await db.flush()
