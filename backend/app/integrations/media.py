"""Wikimedia Commons adapter implementing ImageProvider with explicit attribution metadata."""

import re

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.integrations.base import timed_get_json
from app.integrations.protocols import NormalizedMediaCandidate

_TAG_RE = re.compile(r"<[^>]+>")


def _strip_html(val: str | None) -> str:
    if not val:
        return ""
    return _TAG_RE.sub("", val).strip()


class WikimediaCommonsImageAdapter:
    """Queries Wikimedia Commons file namespace with full creator & licence metadata."""

    API_URL = "https://commons.wikimedia.org/w/api.php"

    async def search_images(
        self, db: AsyncSession, query: str, limit: int = 5
    ) -> list[NormalizedMediaCandidate]:
        cleaned = query.strip()
        if len(cleaned) < 2:
            return []

        cache_key = f"wikimedia_img:{cleaned.lower()}:{limit}"
        cached = await cache_service.get_json(cache_key)
        if cached:
            return [NormalizedMediaCandidate(**item) for item in cached]

        data, err = await timed_get_json(
            db,
            "wikimedia",
            self.API_URL,
            params={
                "action": "query",
                "generator": "search",
                "gsrsearch": f"{cleaned} filetype:bitmap",
                "gsrnamespace": 6,
                "gsrlimit": min(max(limit, 1), 10),
                "prop": "imageinfo",
                "iiprop": "url|size|extmetadata",
                "iiurlwidth": 1200,
                "format": "json",
            },
            timeout=7.0,
        )
        if not data or err:
            return []

        pages = (data.get("query") or {}).get("pages") or {}
        results: list[NormalizedMediaCandidate] = []
        for page in pages.values():
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            info = infos[0]
            thumb_url = info.get("thumburl") or info.get("url")
            full_url = info.get("url") or thumb_url
            if not full_url:
                continue
            meta = info.get("extmetadata") or {}
            creator = _strip_html((meta.get("Artist") or {}).get("value")) or "Wikimedia Contributor"
            licence_short = _strip_html((meta.get("LicenseShortName") or {}).get("value")) or "CC-BY-SA"
            licence_url = _strip_html((meta.get("LicenseUrl") or {}).get("value"))
            title = str(page.get("title", cleaned)).replace("File:", "")
            attribution = f"{title} — Photo by {creator} ({licence_short}) via Wikimedia Commons"
            results.append(
                NormalizedMediaCandidate(
                    url=thumb_url,
                    thumbnail_url=thumb_url,
                    title=title,
                    creator=creator,
                    licence_name=licence_short,
                    licence_code=licence_short.replace(" ", "-").upper()[:36],
                    attribution_text=attribution,
                    source_url=info.get("descriptionurl"),
                    width=info.get("width"),
                    height=info.get("height"),
                    metadata={"original_url": full_url, "licence_url": licence_url},
                )
            )

        await cache_service.set_json(cache_key, [r.__dict__ for r in results], ttl_seconds=3600)
        return results


wikimedia_image_adapter = WikimediaCommonsImageAdapter()
