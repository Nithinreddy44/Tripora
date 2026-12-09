import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import AuthContext, get_current_auth
from app.api.v1.destinations import to_attraction_out, to_destination_summary
from app.core.database import get_db
from app.models.geography import Attraction, Destination, DestinationImage
from app.models.trips import SavedCollection, SavedCollectionItem, SavedPlace
from app.schemas.community import (
    CollectionCreateIn,
    CollectionItemAddIn,
    CollectionPatchIn,
    SavedItemPatchIn,
)
from app.schemas.trips import SavedPlaceIn
from app.services.notification_service import record_user_activity

router = APIRouter(prefix="/saved-places", tags=["saved-places"])
saved_alias_router = APIRouter(prefix="/saved", tags=["saved"])
collections_router = APIRouter(prefix="/collections", tags=["collections"])


async def _load_saved_list(
    db: AsyncSession,
    user_id: uuid.UUID,
    q: str | None = None,
    destination_slug: str | None = None,
    category: str | None = None,
    favorites_only: bool = False,
):
    stmt = (
        select(SavedPlace)
        .where(SavedPlace.user_id == user_id)
        .order_by(SavedPlace.created_at.desc())
    )
    if favorites_only:
        stmt = stmt.where(SavedPlace.is_favorite.is_(True))
    rows = (await db.execute(stmt)).scalars().all()

    dest_ids = [r.destination_id for r in rows if r.destination_id]
    attr_ids = [r.attraction_id for r in rows if r.attraction_id]
    sp_ids = [r.id for r in rows]

    dest_map = {}
    if dest_ids:
        dests = (
            await db.execute(
                select(Destination)
                .where(Destination.id.in_(dest_ids))
                .options(
                    selectinload(Destination.country),
                    selectinload(Destination.region),
                    selectinload(Destination.data_source),
                    selectinload(Destination.images).selectinload(DestinationImage.media_asset),
                )
            )
        ).scalars().all()
        dest_map = {d.id: to_destination_summary(d) for d in dests}

    attr_map = {}
    if attr_ids:
        attrs = (
            await db.execute(
                select(Attraction)
                .where(Attraction.id.in_(attr_ids))
                .options(
                    selectinload(Attraction.category),
                    selectinload(Attraction.media_asset),
                    selectinload(Attraction.data_source),
                    selectinload(Attraction.destination),
                )
            )
        ).scalars().all()
        attr_map = {a.id: to_attraction_out(a) for a in attrs}

    coll_links: dict[uuid.UUID, list[dict[str, str]]] = {}
    if sp_ids:
        col_rows = (
            await db.execute(
                select(SavedCollectionItem, SavedCollection)
                .join(SavedCollection, SavedCollection.id == SavedCollectionItem.collection_id)
                .where(
                    SavedCollectionItem.saved_place_id.in_(sp_ids),
                    SavedCollection.user_id == user_id,
                )
            )
        ).all()
        for ci, col in col_rows:
            coll_links.setdefault(ci.saved_place_id, []).append(
                {"id": str(col.id), "name": col.name}
            )

    results = []
    ql = q.strip().lower() if q else ""
    for r in rows:
        dest_out = dest_map.get(r.destination_id) if r.destination_id else None
        attr_out = attr_map.get(r.attraction_id) if r.attraction_id else None
        if destination_slug:
            d_match = dest_out and dest_out["slug"] == destination_slug
            a_match = attr_out and attr_out.get("destination_slug") == destination_slug
            if not (d_match or a_match):
                continue
        if category:
            if not attr_out or attr_out.get("category") != category:
                continue
        if ql:
            haystack = " ".join(
                filter(
                    None,
                    [
                        r.note,
                        dest_out["name"] if dest_out else None,
                        attr_out["name"] if attr_out else None,
                    ],
                )
            ).lower()
            if ql not in haystack:
                continue

        results.append(
            {
                "id": str(r.id),
                "note": r.note,
                "is_favorite": r.is_favorite,
                "collections": coll_links.get(r.id, []),
                "created_at": r.created_at,
                "destination": dest_out,
                "attraction": attr_out,
            }
        )
    return results


@router.get("")
@saved_alias_router.get("")
async def list_saved_places(
    q: str | None = None,
    destination_slug: str | None = None,
    category: str | None = None,
    favorites_only: bool = False,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    return await _load_saved_list(
        db,
        auth.user.id,
        q=q,
        destination_slug=destination_slug,
        category=category,
        favorites_only=favorites_only,
    )


@router.post("", status_code=status.HTTP_201_CREATED)
@saved_alias_router.post("", status_code=status.HTTP_201_CREATED)
async def save_place(
    payload: SavedPlaceIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    if not payload.destination_id and not payload.attraction_id:
        raise HTTPException(status_code=400, detail="Provide destination_id or attraction_id")

    existing = (
        await db.execute(
            select(SavedPlace).where(
                SavedPlace.user_id == auth.user.id,
                SavedPlace.destination_id == payload.destination_id,
                SavedPlace.attraction_id == payload.attraction_id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        if payload.is_favorite:
            existing.is_favorite = True
        if payload.note is not None:
            existing.note = payload.note
        await db.commit()
        return {"id": str(existing.id), "saved": True, "is_favorite": existing.is_favorite}

    label = "Saved place"
    if payload.destination_id:
        d = (await db.execute(select(Destination).where(Destination.id == payload.destination_id))).scalar_one_or_none()
        if d:
            label = f"Saved {d.name}"
    elif payload.attraction_id:
        a = (await db.execute(select(Attraction).where(Attraction.id == payload.attraction_id))).scalar_one_or_none()
        if a:
            label = f"Saved {a.name}"

    sp = SavedPlace(
        user_id=auth.user.id,
        destination_id=payload.destination_id,
        attraction_id=payload.attraction_id,
        note=payload.note,
        is_favorite=payload.is_favorite,
    )
    db.add(sp)
    await record_user_activity(
        db,
        user_id=auth.user.id,
        activity_type="saved_item",
        entity_type="destination" if payload.destination_id else "attraction",
        entity_id=str(payload.destination_id or payload.attraction_id),
        title=label,
    )
    await db.commit()
    return {"id": str(sp.id), "saved": True, "is_favorite": sp.is_favorite}


@router.patch("/{saved_id}")
@saved_alias_router.patch("/{saved_id}")
async def update_saved_place(
    saved_id: uuid.UUID,
    payload: SavedItemPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    sp = (
        await db.execute(
            select(SavedPlace).where(SavedPlace.id == saved_id, SavedPlace.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if not sp:
        raise HTTPException(status_code=404, detail="Saved place not found")
    if payload.note is not None:
        sp.note = payload.note.strip() or None
    if payload.is_favorite is not None:
        sp.is_favorite = payload.is_favorite
    await db.commit()
    return {"id": str(sp.id), "note": sp.note, "is_favorite": sp.is_favorite}


@router.delete("/{saved_id}")
@saved_alias_router.delete("/{saved_id}")
async def remove_saved_place(
    saved_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    sp = (
        await db.execute(
            select(SavedPlace).where(SavedPlace.id == saved_id, SavedPlace.user_id == auth.user.id)
        )
    ).scalar_one_or_none()
    if not sp:
        raise HTTPException(status_code=404, detail="Saved place not found")
    await db.delete(sp)
    await db.commit()
    return {"deleted": True}


@collections_router.get("")
async def list_collections(
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(SavedCollection)
            .where(SavedCollection.user_id == auth.user.id)
            .options(selectinload(SavedCollection.items))
            .order_by(SavedCollection.created_at.desc())
        )
    ).scalars().all()
    return [
        {
            "id": str(c.id),
            "name": c.name,
            "description": c.description,
            "is_public": c.is_public,
            "item_ids": [str(it.saved_place_id) for it in c.items],
            "items_count": len(c.items),
            "created_at": c.created_at,
        }
        for c in rows
    ]


@collections_router.post("", status_code=status.HTTP_201_CREATED)
async def create_collection(
    payload: CollectionCreateIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    col = SavedCollection(
        user_id=auth.user.id,
        name=payload.name.strip(),
        description=payload.description.strip() if payload.description else None,
        is_public=payload.is_public,
    )
    db.add(col)
    await db.commit()
    await db.refresh(col)
    return {
        "id": str(col.id),
        "name": col.name,
        "description": col.description,
        "is_public": col.is_public,
        "item_ids": [],
        "items_count": 0,
        "created_at": col.created_at,
    }


@collections_router.patch("/{collection_id}")
async def update_collection(
    collection_id: uuid.UUID,
    payload: CollectionPatchIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    col = (
        await db.execute(
            select(SavedCollection)
            .where(SavedCollection.id == collection_id, SavedCollection.user_id == auth.user.id)
            .options(selectinload(SavedCollection.items))
        )
    ).scalar_one_or_none()
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")
    if payload.name is not None:
        col.name = payload.name.strip()
    if payload.description is not None:
        col.description = payload.description.strip() or None
    if payload.is_public is not None:
        col.is_public = payload.is_public
    await db.commit()
    return {
        "id": str(col.id),
        "name": col.name,
        "description": col.description,
        "is_public": col.is_public,
        "item_ids": [str(it.saved_place_id) for it in col.items],
        "items_count": len(col.items),
    }


@collections_router.delete("/{collection_id}")
async def delete_collection(
    collection_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    col = (
        await db.execute(
            select(SavedCollection).where(
                SavedCollection.id == collection_id, SavedCollection.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")
    await db.delete(col)
    await db.commit()
    return {"deleted": True}


@collections_router.post("/{collection_id}/items", status_code=status.HTTP_201_CREATED)
async def add_item_to_collection(
    collection_id: uuid.UUID,
    payload: CollectionItemAddIn,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    col = (
        await db.execute(
            select(SavedCollection).where(
                SavedCollection.id == collection_id, SavedCollection.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")

    sp = (
        await db.execute(
            select(SavedPlace).where(
                SavedPlace.id == payload.saved_place_id, SavedPlace.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not sp:
        raise HTTPException(status_code=404, detail="Saved place not found")

    existing = (
        await db.execute(
            select(SavedCollectionItem).where(
                SavedCollectionItem.collection_id == col.id,
                SavedCollectionItem.saved_place_id == sp.id,
            )
        )
    ).scalar_one_or_none()
    if existing:
        return {"added": True, "collection_id": str(col.id), "saved_place_id": str(sp.id)}

    db.add(SavedCollectionItem(collection_id=col.id, saved_place_id=sp.id))
    await db.commit()
    return {"added": True, "collection_id": str(col.id), "saved_place_id": str(sp.id)}


@collections_router.delete("/{collection_id}/items/{saved_place_id}")
async def remove_item_from_collection(
    collection_id: uuid.UUID,
    saved_place_id: uuid.UUID,
    auth: AuthContext = Depends(get_current_auth),
    db: AsyncSession = Depends(get_db),
):
    col = (
        await db.execute(
            select(SavedCollection).where(
                SavedCollection.id == collection_id, SavedCollection.user_id == auth.user.id
            )
        )
    ).scalar_one_or_none()
    if not col:
        raise HTTPException(status_code=404, detail="Collection not found")
    item = (
        await db.execute(
            select(SavedCollectionItem).where(
                SavedCollectionItem.collection_id == col.id,
                SavedCollectionItem.saved_place_id == saved_place_id,
            )
        )
    ).scalar_one_or_none()
    if item:
        await db.delete(item)
        await db.commit()
    return {"removed": True}
