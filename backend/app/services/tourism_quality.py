"""Deterministic tourism data-quality scoring and editorial workflow helpers."""

import json
from typing import Any

from app.models.geography import Attraction, Destination

VALID_EDITORIAL_STATUSES = (
    "draft",
    "review",
    "verified",
    "published",
    "needs_update",
    "archived",
)


def _coords_valid(lat: float | None, lon: float | None) -> bool:
    if lat is None or lon is None:
        return False
    if not (-90.0 <= float(lat) <= 90.0) or not (-180.0 <= float(lon) <= 180.0):
        return False
    if abs(float(lat)) < 1e-6 and abs(float(lon)) < 1e-6:
        return False
    return True


def _grade(score: int) -> str:
    if score >= 85:
        return "A"
    if score >= 70:
        return "B"
    if score >= 50:
        return "C"
    return "D"


def _safe_json_list(raw: str | None) -> list[Any]:
    if not raw:
        return []
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, list) else []
    except Exception:
        return []


def compute_destination_quality(dest: Destination) -> dict[str, Any]:
    """Compute a transparent 0-100 data-quality breakdown for a destination."""
    score = 0
    missing: list[str] = []
    checks: list[dict[str, Any]] = []

    coords_ok = _coords_valid(dest.latitude, dest.longitude)
    if coords_ok:
        score += 15
    else:
        missing.append("coordinates")
    checks.append({"key": "coordinates_valid", "passed": coords_ok, "weight": 15})

    summary_ok = bool((dest.summary or "").strip()) and len((dest.summary or "").strip()) >= 40
    history_ok = bool((dest.historical_background or "").strip()) or bool((dest.culture_and_traditions or "").strip())
    if summary_ok:
        score += 12
    else:
        missing.append("detailed_summary")
    if history_ok:
        score += 8
    else:
        missing.append("historical_or_cultural_context")
    checks.append({"key": "summary_and_history", "passed": summary_ok and history_ok, "weight": 20})

    season_ok = bool((dest.best_season or "").strip())
    budget_ok = dest.estimated_daily_budget_usd is not None
    if season_ok:
        score += 8
    else:
        missing.append("best_season")
    if budget_ok:
        score += 7
    else:
        missing.append("estimated_daily_budget")
    checks.append({"key": "season_and_budget", "passed": season_ok and budget_ok, "weight": 15})

    transit_ok = bool((dest.transportation_info or "").strip())
    tips_ok = len(_safe_json_list(dest.travel_tips_json)) > 0
    if transit_ok:
        score += 8
    else:
        missing.append("transportation_info")
    if tips_ok:
        score += 7
    else:
        missing.append("travel_tips")
    checks.append({"key": "transit_and_tips", "passed": transit_ok and tips_ok, "weight": 15})

    source_ok = dest.data_source_id is not None or bool((dest.official_website_url or "").strip())
    if source_ok:
        score += 15
    else:
        missing.append("data_source_reference")
    checks.append({"key": "source_attributed", "passed": source_ok, "weight": 15})

    verified_ok = dest.verification_status == "verified"
    if verified_ok:
        score += 10
    else:
        missing.append("verification_review")
    checks.append({"key": "verified_status", "passed": verified_ok, "weight": 10})

    media_ok = len(dest.__dict__.get("images") or []) > 0
    if media_ok:
        score += 10
    else:
        missing.append("licensed_images")
    checks.append({"key": "licensed_media", "passed": media_ok, "weight": 10})

    return {
        "score": min(100, score),
        "grade": _grade(score),
        "editorial_status": getattr(dest, "editorial_status", "draft") or "draft",
        "verification_status": dest.verification_status,
        "checks": checks,
        "missing_fields": missing,
        "last_updated_at": dest.updated_at.isoformat() if dest.updated_at else None,
        "verified_at": dest.verified_at.isoformat() if dest.verified_at else None,
    }


def compute_attraction_quality(attr: Attraction) -> dict[str, Any]:
    """Compute a transparent 0-100 data-quality breakdown for an attraction."""
    score = 0
    missing: list[str] = []
    checks: list[dict[str, Any]] = []

    coords_ok = _coords_valid(attr.latitude, attr.longitude)
    if coords_ok:
        score += 15
    else:
        missing.append("coordinates")
    checks.append({"key": "coordinates_valid", "passed": coords_ok, "weight": 15})

    desc_ok = bool((attr.description or "").strip()) and len((attr.description or "").strip()) >= 30
    hist_ok = bool((getattr(attr, "history_significance", "") or "").strip())
    if desc_ok:
        score += 12
    else:
        missing.append("description")
    if hist_ok:
        score += 8
    else:
        missing.append("history_significance")
    checks.append({"key": "description_and_history", "passed": desc_ok and hist_ok, "weight": 20})

    hours_ok = bool((attr.opening_hours_notes or "").strip()) and "not verified" not in (attr.opening_hours_notes or "").lower()
    fee_ok = bool((attr.entry_fee_notes or "").strip()) or attr.estimated_entry_fee is not None
    if hours_ok:
        score += 8
    else:
        missing.append("verified_opening_hours")
    if fee_ok:
        score += 7
    else:
        missing.append("entry_fee_info")
    checks.append({"key": "hours_and_fee_noted", "passed": hours_ok and fee_ok, "weight": 15})

    access_ok = bool((attr.accessibility_notes or "").strip())
    rules_ok = bool((getattr(attr, "visitor_rules", "") or "").strip()) or bool(
        (getattr(attr, "photography_rules", "") or "").strip()
    )
    if access_ok:
        score += 8
    else:
        missing.append("accessibility_notes")
    if rules_ok:
        score += 7
    else:
        missing.append("visitor_or_photography_rules")
    checks.append({"key": "accessibility_and_rules", "passed": access_ok and rules_ok, "weight": 15})

    source_ok = attr.data_source_id is not None or bool((attr.website_url or "").strip())
    if source_ok:
        score += 15
    else:
        missing.append("data_source_reference")
    checks.append({"key": "source_attributed", "passed": source_ok, "weight": 15})

    verified_ok = attr.verification_status == "verified"
    if verified_ok:
        score += 10
    else:
        missing.append("verification_review")
    checks.append({"key": "verified_status", "passed": verified_ok, "weight": 10})

    media_ok = attr.media_asset_id is not None
    if media_ok:
        score += 10
    else:
        missing.append("licensed_media")
    checks.append({"key": "licensed_media", "passed": media_ok, "weight": 10})

    return {
        "score": min(100, score),
        "grade": _grade(score),
        "editorial_status": getattr(attr, "editorial_status", "draft") or "draft",
        "verification_status": attr.verification_status,
        "checks": checks,
        "missing_fields": missing,
        "last_updated_at": attr.updated_at.isoformat() if attr.updated_at else None,
        "verified_at": attr.verified_at.isoformat() if attr.verified_at else None,
    }
