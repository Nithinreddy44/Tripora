"""Safe authenticated image upload & deletion endpoint (stores validated image metadata, never DB blobs)."""

import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import AuthContext, get_current_auth
from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.models.geography import MediaAsset

router = APIRouter(prefix="/media", tags=["media"])

_ALLOWED_TYPES: dict[str, str] = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}


def _has_valid_magic_bytes(data: bytes, content_type: str) -> bool:
    if content_type == "image/jpeg":
        return data.startswith(b"\xff\xd8\xff")
    if content_type == "image/png":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if content_type == "image/webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


@router.post(
    "/upload",
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit("media_upload", max_requests=20, window_seconds=60))],
)
async def upload_image(
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    settings = get_settings()
    ctype = (file.content_type or "").lower()
    if ctype not in _ALLOWED_TYPES:
        raise HTTPException(status_code=400, detail="Only JPEG, PNG, or WebP images are permitted")

    raw = await file.read(settings.MAX_UPLOAD_BYTES + 1)
    if len(raw) == 0:
        raise HTTPException(status_code=400, detail="Empty file upload")
    if len(raw) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image exceeds 5MB maximum limit")
    if not _has_valid_magic_bytes(raw, ctype):
        raise HTTPException(status_code=400, detail="Invalid or mismatched image file signature")

    ext = _ALLOWED_TYPES[ctype]
    safe_name = f"{uuid.uuid4().hex}{ext}"
    upload_root = Path(settings.UPLOAD_DIR) / str(auth.user.id)
    upload_root.mkdir(parents=True, exist_ok=True)
    dest_path = upload_root / safe_name
    dest_path.write_bytes(raw)

    url_path = f"/uploads/{auth.user.id}/{safe_name}"
    asset = MediaAsset(
        url=url_path,
        alt_text="User uploaded travel photo",
        attribution=f"Uploaded by user {auth.user.id}",
    )
    db.add(asset)
    await db.commit()
    await db.refresh(asset)
    return {"id": str(asset.id), "url": asset.url, "size_bytes": len(raw)}


@router.delete("/{asset_id}")
async def delete_uploaded_image(
    asset_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    asset = (await db.execute(select(MediaAsset).where(MediaAsset.id == asset_id))).scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Media asset not found")

    is_admin = "super_admin" in auth.roles
    expected_prefix = f"/uploads/{auth.user.id}/"
    if not is_admin and not asset.url.startswith(expected_prefix):
        raise HTTPException(status_code=403, detail="Not permitted to delete this upload")

    settings = get_settings()
    rel = asset.url.lstrip("/")
    if rel.startswith("uploads/"):
        file_path = Path(settings.UPLOAD_DIR) / rel[len("uploads/"):]
        if file_path.exists() and file_path.is_file():
            file_path.unlink(missing_ok=True)

    await db.delete(asset)
    await db.commit()
    return {"deleted": True}
