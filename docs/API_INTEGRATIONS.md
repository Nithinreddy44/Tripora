# Tripora — External API Integrations

All secret-bearing external API requests execute exclusively on the FastAPI backend (`backend/app/integrations/`). No secret keys are bundled into Next.js client code. Provider contracts live in `backend/app/integrations/protocols.py`.

| Provider | Interface | Auth Required | Fallback & Provenance Behavior |
| :--- | :--- | :--- | :--- |
| **Geoapify** | `GeocodingProvider`, `PlacesProvider` (`geocoding.py`) | `GEOAPIFY_API_KEY` (server-only) | Falls back to Wikipedia GeoSearch landmarks & local normalized search when key is omitted |
| **Wikipedia & Wikidata** | `DestinationKnowledgeProvider` (`knowledge.py`) | None (REST API + `User-Agent`) | Returns `None` gracefully on HTTP error; carries CC BY-SA 4.0 & Wikidata QID provenance |
| **Wikimedia Commons** | `ImageProvider` (`media.py`) | None (MediaWiki API + `User-Agent`) | Preserves image creator, licence short name, attribution text & Wikimedia Commons source URL |
| **Open-Meteo** | `WeatherProvider` (`weather.py`) | None | Returns `status: "unavailable"` without breaking destination guide |
| **OpenRouteService** | `RoutingProvider` (`routing.py`) | `OPENROUTESERVICE_API_KEY` | Haversine distance + estimated transit speed (`is_estimate: true`) |
| **Open Exchange Rates** | Currency FX (`currency.py`) | Optional (`CURRENCY_API_BASE_URL`) | Defaults safely to `USD` (`1.0`) if offline |
| **MapLibre / OpenFreeMap** | Interactive vector map tiles | Public style URL (`NEXT_PUBLIC_MAPLIBRE_STYLE_URL`) | Interactive coordinate pin & click selection remain functional |
| **AI LLM (`gemini` / `openai`)** | Grounded travel assistant synthesis (`ai/client.py`) | `AI_PROVIDER` + `AI_API_KEY` | Deterministic Catalog RAG summary grounded strictly in DB records (`llm_configured: false`) |
