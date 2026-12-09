"""Wikipedia & Wikidata adapter implementing DestinationKnowledgeProvider."""

from urllib.parse import quote

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.cache import cache_service
from app.integrations.base import timed_get_json
from app.integrations.protocols import NormalizedKnowledgeSummary


class WikipediaWikidataAdapter:
    """Retrieves verified editorial summaries & Wikidata IDs via Wikipedia REST API."""

    BASE_SEARCH = "https://en.wikipedia.org/w/api.php"
    BASE_REST = "https://en.wikipedia.org/api/rest_v1/page/summary"

    async def fetch_summary(
        self, db: AsyncSession, query: str
    ) -> NormalizedKnowledgeSummary | None:
        cleaned = query.strip()
        if len(cleaned) < 2:
            return None

        cache_key = f"wiki_summary:{cleaned.lower()}"
        cached = await cache_service.get_json(cache_key)
        if cached:
            return NormalizedKnowledgeSummary(**cached)

        # Resolve canonical page title via MediaWiki opensearch/search first
        search_data, err = await timed_get_json(
            db,
            "wikipedia",
            self.BASE_SEARCH,
            params={
                "action": "query",
                "list": "search",
                "srsearch": cleaned,
                "srlimit": 1,
                "format": "json",
            },
            timeout=6.0,
        )
        title = cleaned
        if search_data and not err:
            hits = search_data.get("query", {}).get("search", [])
            if hits:
                title = hits[0].get("title", cleaned)

        summary_url = f"{self.BASE_REST}/{quote(title.replace(' ', '_'))}"
        data, summary_err = await timed_get_json(db, "wikipedia", summary_url, timeout=6.0)
        if not data or summary_err or data.get("type") == "https://mediawiki.org/wiki/HyperSwitch/errors/not_found":
            return None

        coords = data.get("coordinates") or {}
        content_urls = data.get("content_urls", {}).get("desktop", {})
        thumbnail = data.get("thumbnail") or {}

        result = NormalizedKnowledgeSummary(
            title=data.get("title", title),
            summary=(data.get("extract") or "").strip(),
            description=data.get("description"),
            wikipedia_url=content_urls.get("page"),
            wikidata_id=data.get("wikibase_item"),
            latitude=coords.get("lat"),
            longitude=coords.get("lon"),
            thumbnail_url=thumbnail.get("source"),
            source_name="Wikipedia",
            licence_name="CC BY-SA 4.0",
        )
        await cache_service.set_json(cache_key, result.__dict__, ttl_seconds=3600)
        return result


wikipedia_adapter = WikipediaWikidataAdapter()
