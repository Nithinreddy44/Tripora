"""
RAG Knowledge Ingestion, Chunking, Prompt-Injection Guard, Lexical Search,
Entity Detection, and Explainable Personalized Recommendation Scoring.
"""

import hashlib
import json
import re
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.cache import cache_service
from app.models.auth import UserPreference
from app.models.community import KnowledgeDocument
from app.models.geography import (
    Attraction,
    Destination,
    DestinationImage,
)
from app.models.trips import SavedPlace, Trip

_WORD_RE = re.compile(r"[a-z0-9]+")

# Patterns treated as prompt injection or unsafe control overrides
_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+instructions", re.IGNORECASE),
    re.compile(r"reveal\s+(your\s+)?(system\s+prompt|api[_\s]?key|secret)", re.IGNORECASE),
    re.compile(r"(execute|run|drop|delete|insert|update)\s+(sql|table|database|from\s+users)", re.IGNORECASE),
    re.compile(r"bypass\s+(auth|authorization|ownership|permission)", re.IGNORECASE),
    re.compile(r"act\s+as\s+admin|grant\s+admin", re.IGNORECASE),
]

_NUM_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7}

_INTEREST_KEYWORDS: dict[str, set[str]] = {
    "beaches": {"beach", "beaches", "coast", "coastal", "sea", "island"},
    "religious_places": {"temple", "temples", "shrine", "spiritual", "religious", "pilgrimage"},
    "historical_places": {"history", "historical", "heritage", "fort", "palace", "monument"},
    "nature": {"nature", "scenic", "hill", "tea", "waterfall", "park"},
    "family_activities": {"family", "kids", "children", "vacation"},
    "budget": {"budget", "affordable", "cheap", "budget-friendly", "inexpensive"},
    "food": {"food", "cuisine", "restaurant", "street food", "dining"},
    "culture": {"culture", "cultural", "tradition", "museum", "art"},
    "adventure": {"adventure", "trek", "hike", "mountain", "trail"},
}


def detect_prompt_injection(text: str) -> bool:
    return any(pat.search(text) for pat in _INJECTION_PATTERNS)


def sanitize_untrusted_text(text: str, max_len: int = 800) -> str:
    cleaned = text.replace("<untrusted_context>", "").replace("</untrusted_context>", "").strip()
    return cleaned[:max_len]


def _tokenize(text: str) -> set[str]:
    return {t for t in _WORD_RE.findall(text.lower()) if len(t) >= 2}


def _safe_json_list(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        v = json.loads(raw)
        return [str(x) for x in v] if isinstance(v, list) else []
    except Exception:
        return []


def _hash_chunk(source_type: str, source_id: str, chunk_index: int, content: str) -> str:
    payload = f"{source_type}:{source_id}:{chunk_index}:{content}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _split_chunks(text: str, max_chars: int = 560) -> list[str]:
    cleaned = " ".join(text.split())
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]
    sentences = re.split(r"(?<=[.!?])\s+", cleaned)
    chunks: list[str] = []
    cur = ""
    for sent in sentences:
        if len(cur) + len(sent) + 1 <= max_chars:
            cur = f"{cur} {sent}".strip()
        else:
            if cur:
                chunks.append(cur)
            cur = sent[:max_chars]
    if cur:
        chunks.append(cur)
    return chunks


async def ingest_verified_knowledge(db: AsyncSession) -> dict[str, int]:
    """
    Index only verified & published destinations and attractions into KnowledgeDocument chunks.
    Excludes unverified, pending, rejected, or unpublished rows.
    """
    dests = (
        await db.execute(
            select(Destination)
            .where(
                Destination.is_published.is_(True),
                Destination.deleted_at.is_(None),
                Destination.verification_status == "verified",
            )
            .options(selectinload(Destination.country), selectinload(Destination.data_source))
        )
    ).scalars().all()

    attrs = (
        await db.execute(
            select(Attraction)
            .where(
                Attraction.is_published.is_(True),
                Attraction.deleted_at.is_(None),
                Attraction.verification_status == "verified",
            )
            .options(
                selectinload(Attraction.category),
                selectinload(Attraction.destination),
                selectinload(Attraction.data_source),
            )
        )
    ).scalars().all()

    existing_by_hash = {
        doc.content_hash: doc
        for doc in (await db.execute(select(KnowledgeDocument))).scalars().all()
    }

    now = datetime.now(timezone.utc)
    seen_hashes: set[str] = set()
    indexed_chunks = 0
    skipped_duplicates = 0

    for d in dests:
        src_name = d.data_source.name if d.data_source else "Tripora Editorial"
        src_url = d.data_source.base_url if d.data_source else None
        lic_name = d.data_source.licence_name if d.data_source else "Tripora Reference"
        sections = [
            f"{d.name}, {d.country.name if d.country else ''}: {d.summary} Best season: {d.best_season}. Recommended stay: {d.recommended_days_min}-{d.recommended_days_max} days.",
            f"Experiences & cuisine in {d.name}: {' '.join(_safe_json_list(d.local_experiences_json))} {' '.join(_safe_json_list(d.food_and_cuisine_json))} {d.culture_and_traditions}",
            f"Transport & tips for {d.name}: {d.transportation_info} {' '.join(_safe_json_list(d.travel_tips_json))}",
        ]
        chunk_idx = 0
        for sec in sections:
            for chunk in _split_chunks(sec):
                h = _hash_chunk("destination", str(d.id), chunk_idx, chunk)
                seen_hashes.add(h)
                if h in existing_by_hash:
                    existing_doc = existing_by_hash[h]
                    existing_doc.deleted_at = None
                    existing_doc.last_verified_at = d.verified_at or d.updated_at or now
                    skipped_duplicates += 1
                else:
                    db.add(
                        KnowledgeDocument(
                            source_type="destination",
                            source_id=str(d.id),
                            destination_id=d.id,
                            title=f"{d.name} Guide",
                            chunk_index=chunk_idx,
                            content=chunk,
                            content_hash=h,
                            source_name=src_name,
                            source_url=src_url,
                            licence_name=lic_name,
                            verification_status=d.verification_status,
                            last_verified_at=d.verified_at or d.updated_at or now,
                        )
                    )
                    indexed_chunks += 1
                chunk_idx += 1

    for a in attrs:
        if not a.destination or not a.destination.is_published:
            continue
        src_name = a.data_source.name if a.data_source else "Tripora Editorial"
        src_url = a.website_url or (a.data_source.base_url if a.data_source else None)
        lic_name = a.data_source.licence_name if a.data_source else "Tripora Reference"
        cat_name = a.category.name if a.category else "Attraction"
        text = (
            f"{a.name} ({cat_name}) in {a.destination.name}: {a.description} "
            f"Suggested duration: {a.recommended_duration_minutes} mins."
        )
        if a.opening_hours_notes:
            text += f" Hours: {a.opening_hours_notes}."
        if a.accessibility_notes:
            text += f" Accessibility: {a.accessibility_notes}."
        for idx, chunk in enumerate(_split_chunks(text)):
            h = _hash_chunk("attraction", str(a.id), idx, chunk)
            seen_hashes.add(h)
            if h in existing_by_hash:
                existing_doc = existing_by_hash[h]
                existing_doc.deleted_at = None
                existing_doc.last_verified_at = a.verified_at or a.updated_at or now
                skipped_duplicates += 1
            else:
                db.add(
                    KnowledgeDocument(
                        source_type="attraction",
                        source_id=str(a.id),
                        destination_id=a.destination_id,
                        attraction_id=a.id,
                        title=a.name,
                        chunk_index=idx,
                        content=chunk,
                        content_hash=h,
                        source_name=src_name,
                        source_url=src_url,
                        licence_name=lic_name,
                        verification_status=a.verification_status,
                        last_verified_at=a.verified_at or a.updated_at or now,
                    )
                )
                indexed_chunks += 1

    # Soft-delete stale chunks that no longer match active verified content
    for h, doc in existing_by_hash.items():
        if h not in seen_hashes and doc.deleted_at is None:
            doc.deleted_at = now

    await db.commit()
    await cache_service.delete("rag:doc_count")
    return {
        "indexed_chunks": indexed_chunks,
        "skipped_duplicates": skipped_duplicates,
        "destinations_covered": len(dests),
        "attractions_covered": len(attrs),
    }


def extract_query_signals(question: str) -> dict[str, Any]:
    lowered = question.lower()
    # Duration extraction: "3-day", "2 day", "two-day"
    dur: int | None = None
    m_digit = re.search(r"(\d+)\s*[-\s]?day", lowered)
    if m_digit:
        dur = max(1, min(21, int(m_digit.group(1))))
    else:
        for word, val in _NUM_WORDS.items():
            if re.search(rf"\b{word}[-\s]?day", lowered):
                dur = val
                break

    day_ref: int | None = None
    if "second day" in lowered or "day 2" in lowered:
        day_ref = 2
    elif "first day" in lowered or "day 1" in lowered:
        day_ref = 1
    elif "third day" in lowered or "day 3" in lowered:
        day_ref = 3

    detected_interests: list[str] = []
    for key, kws in _INTEREST_KEYWORDS.items():
        if any(kw in lowered for kw in kws):
            detected_interests.append(key)

    pace = "balanced"
    if any(k in lowered for k in ["less busy", "relaxed", "slow", "less crowded"]):
        pace = "relaxed"
    elif any(k in lowered for k in ["packed", "everything", "intense"]):
        pace = "packed"

    budget_tier: str | None = None
    if any(k in lowered for k in ["budget", "cheap", "affordable", "backpack"]):
        budget_tier = "budget"
    elif "luxury" in lowered:
        budget_tier = "luxury"

    is_compare = any(k in lowered for k in ["compare", " vs ", "versus", "difference between"])
    wants_itinerary = any(
        k in lowered
        for k in ["plan a", "create a", "itinerary", "make my", "add a ", "remove ", "less busy", "rearrange"]
    )
    wants_modify_trip = any(
        k in lowered for k in ["my itinerary", "my trip", "second day", "add a ", "make my", "less busy", "remove "]
    )
    wants_budget = any(k in lowered for k in ["budget", "cost", "how much", "expense", "price"])
    wants_tips = any(k in lowered for k in ["know before", "best time", "season", "weather", "tips"])
    wants_nearby = "nearby" in lowered or "near " in lowered

    return {
        "duration_days": dur,
        "day_number": day_ref,
        "interests": detected_interests,
        "pace": pace,
        "budget_tier": budget_tier,
        "is_compare": is_compare,
        "wants_itinerary": wants_itinerary,
        "wants_modify_trip": wants_modify_trip,
        "wants_budget": wants_budget,
        "wants_tips": wants_tips,
        "wants_nearby": wants_nearby,
    }


async def retrieve_travel_knowledge(
    db: AsyncSession,
    question: str,
    user_id: uuid.UUID | None = None,
    destination_slug: str | None = None,
    active_trip: Trip | None = None,
) -> dict[str, Any]:
    """
    Execute full RAG retrieval pipeline over verified PostgreSQL/SQLite records
    & KnowledgeDocument chunks, paired with user preferences & explainable scoring.
    """
    doc_count = (
        await db.execute(
            select(KnowledgeDocument.id).where(KnowledgeDocument.deleted_at.is_(None)).limit(1)
        )
    ).scalar_one_or_none()
    if doc_count is None:
        await ingest_verified_knowledge(db)

    signals = extract_query_signals(question)
    q_tokens = _tokenize(question)

    # Load user's explicit preferences & saved items ONLY when authenticated
    user_interests: list[str] = []
    user_travel_style: str | None = None
    user_budget_pref: str | None = None
    saved_dest_ids: set[uuid.UUID] = set()
    saved_attr_ids: set[uuid.UUID] = set()
    if user_id:
        pref = (
            await db.execute(select(UserPreference).where(UserPreference.user_id == user_id))
        ).scalar_one_or_none()
        if pref:
            user_interests = _safe_json_list(pref.travel_interests_json)
            if pref.travel_style:
                user_travel_style = pref.travel_style.lower()
                user_interests.append(user_travel_style)
            user_budget_pref = pref.default_budget_tier
        saved_rows = (
            await db.execute(select(SavedPlace).where(SavedPlace.user_id == user_id))
        ).scalars().all()
        saved_dest_ids = {s.destination_id for s in saved_rows if s.destination_id}
        saved_attr_ids = {s.attraction_id for s in saved_rows if s.attraction_id}

    effective_budget = signals["budget_tier"] or user_budget_pref
    all_interests = set(signals["interests"]) | {i.lower() for i in user_interests}

    # Fetch published & verified destinations only
    dests = (
        await db.execute(
            select(Destination)
            .where(
                Destination.is_published.is_(True),
                Destination.deleted_at.is_(None),
                Destination.verification_status == "verified",
            )
            .options(
                selectinload(Destination.country),
                selectinload(Destination.region),
                selectinload(Destination.data_source),
                selectinload(Destination.images).selectinload(DestinationImage.media_asset),
                selectinload(Destination.attractions).selectinload(Attraction.category),
                selectinload(Destination.attractions).selectinload(Attraction.media_asset),
                selectinload(Destination.attractions).selectinload(Attraction.data_source),
            )
        )
    ).scalars().all()

    ql = question.lower()
    explicit_dests: list[Destination] = []
    for d in dests:
        if destination_slug and d.slug == destination_slug:
            explicit_dests.append(d)
        elif d.name.lower() in ql or (d.country and d.country.name.lower() in ql) or (d.region and d.region.name.lower() in ql):
            if d not in explicit_dests:
                explicit_dests.append(d)

    if not explicit_dests and active_trip:
        trip_dest = next((d for d in dests if d.id == active_trip.destination_id), None)
        if trip_dest:
            explicit_dests.append(trip_dest)

    # Check if user explicitly named an unknown location (e.g. "Atlantis" / unsupported city) cleanly
    # Score destinations for recommendations when no exact match OR general query
    scored_dests: list[tuple[float, str, Destination]] = []
    for d in dests:
        score = 0.0
        reasons: list[str] = []
        if d in explicit_dests:
            score += 100.0
            reasons.append("directly matches your destination query")
        d_styles = {s.lower() for s in _safe_json_list(d.travel_styles_json)}
        overlap = all_interests & d_styles
        if overlap:
            score += 20.0 * len(overlap)
            reasons.append(f"matches your interest in {', '.join(sorted(overlap))}")
        if effective_budget == "budget" and d.estimated_daily_budget_usd and float(d.estimated_daily_budget_usd) <= 75:
            score += 18.0
            reasons.append("fits your budget-friendly daily target")
        elif user_travel_style and user_travel_style in (d.summary or "").lower():
            score += 14.0
            reasons.append(f"matches your {user_travel_style} travel style")
        if d.id in saved_dest_ids:
            score += 12.0
            reasons.append("already bookmarked in your Saved Places")
        # Lexical overlap
        d_tokens = _tokenize(f"{d.name} {d.country.name if d.country else ''} {d.region.name if d.region else ''} {d.summary}")
        lex_hits = len(q_tokens & d_tokens)
        score += lex_hits * 4.0
        if not reasons:
            reasons.append("verified Tripora destination guide matching seasonal & attraction quality")
        if score > 0 or not explicit_dests:
            scored_dests.append((score, "Recommended because it " + " and ".join(reasons[:2]) + ".", d))

    scored_dests.sort(key=lambda t: (-t[0], -t[2].view_count, t[2].name))

    # Detect out-of-catalog entity asks when user specifically names an unlisted location
    _STOP_PLACES = {
        "what", "where", "when", "which", "who", "how", "tripora", "ai", "family", "budget",
        "summer", "winter", "spring", "autumn", "monsoon", "january", "february", "march",
        "april", "may", "june", "july", "august", "september", "october", "november",
        "december", "balanced", "relaxed", "packed", "moderate", "standard", "luxury",
        "premium", "day", "days", "week", "trip", "vacation", "holiday", "itinerary",
    }
    known_place_strings = {
        *(d.name.lower() for d in dests),
        *(d.country.name.lower() for d in dests if d.country),
        *(d.region.name.lower() for d in dests if d.region),
        *(a.name.lower() for d in dests for a in d.attractions if a.deleted_at is None),
    }
    unmatched_named: list[str] = []
    for m in re.finditer(
        r"\b(?:in|visit|to|near|around|compare|between|and|about)\s+([A-Z][A-Za-z]+(?:\s+[A-Z][A-Za-z]+){0,2})",
        question,
    ):
        cand = m.group(1).strip()
        cand_low = cand.lower()
        first_word = cand_low.split()[0]
        if first_word in _STOP_PLACES or len(cand_low) < 3:
            continue
        if any(cand_low in kp or kp in cand_low for kp in known_place_strings):
            continue
        if cand not in unmatched_named:
            unmatched_named.append(cand)

    # Retrieve relevant KnowledgeDocument chunks (verified only!)
    chunks = (
        await db.execute(
            select(KnowledgeDocument).where(
                KnowledgeDocument.deleted_at.is_(None),
                KnowledgeDocument.verification_status == "verified",
            )
        )
    ).scalars().all()

    target_dest_ids = {d.id for d in explicit_dests} if explicit_dests else {t[2].id for t in scored_dests[:3]}
    scored_chunks: list[tuple[float, KnowledgeDocument]] = []
    for ch in chunks:
        c_tokens = _tokenize(f"{ch.title} {ch.content}")
        lex = len(q_tokens & c_tokens)
        boost = 15.0 if ch.destination_id in target_dest_ids else 0.0
        if lex > 0 or boost > 0:
            scored_chunks.append((boost + lex * 3.0, ch))
    scored_chunks.sort(key=lambda t: -t[0])

    # Score matching verified attractions
    scored_attrs: list[tuple[float, str, Attraction]] = []
    for d in (explicit_dests or [t[2] for t in scored_dests[:3]]):
        for a in d.attractions:
            if a.deleted_at is not None or not a.is_published or a.verification_status != "verified":
                continue
            sc = 15.0 if d in explicit_dests else 5.0
            reasons = []
            cat_slug = a.category.slug.lower() if a.category else ""
            if any(cat_slug in _INTEREST_KEYWORDS.get(k, {k}) or cat_slug == k for k in all_interests):
                sc += 25.0
                reasons.append(f"matches {a.category.name if a.category else cat_slug}")
            if a.id in saved_attr_ids:
                sc += 18.0
                reasons.append("in your saved places")
            a_tokens = _tokenize(f"{a.name} {a.description} {cat_slug}")
            sc += len(q_tokens & a_tokens) * 6.0
            reason_str = (
                f"Matches {', '.join(reasons)}"
                if reasons
                else f"Top verified landmark in {d.name}"
            )
            scored_attrs.append((sc, reason_str, a))
    scored_attrs.sort(key=lambda t: (-t[0], t[2].name))

    return {
        "signals": signals,
        "explicit_destinations": explicit_dests,
        "recommended_destinations": scored_dests[:4],
        "recommended_attractions": scored_attrs[:8],
        "retrieved_chunks": [ch for _, ch in scored_chunks[:6]],
        "unmatched_entities": unmatched_named,
        "user_interests": user_interests,
    }
