# Tripora — AI Architecture & Provider Design

Tripora's AI Travel Assistant (`backend/app/integrations/ai.py`, `backend/app/services/ai_orchestrator.py`) uses a provider-independent, grounded RAG architecture designed so external LLMs are never trusted blindly and the platform works gracefully even with `AI_PROVIDER=disabled` or no API key configured.

## 1. Provider Abstraction (`app/integrations/ai.py`)
- **`AIProvider` Protocol**: Standardizes `provider_name`, `is_configured`, and `async generate(...) -> AIProviderResult`.
- **Supported Adapters**:
  - `OpenAIProvider` (`AI_PROVIDER=openai`, customizable `AI_BASE_URL`, default `https://api.openai.com/v1`)
  - `GeminiProvider` (`AI_PROVIDER=gemini`, Gemini `generateContent` REST endpoint)
  - `CatalogRAGProvider` (graceful deterministic fallback when `AI_PROVIDER=disabled` or `AI_API_KEY` is blank)
- **Resilience**: HTTP timeouts (`AI_TIMEOUT_SECONDS`), automatic single retry with backoff on transient errors, output token bounds (`AI_MAX_OUTPUT_TOKENS`), and automatic fallback to grounded `CatalogRAGProvider` when an upstream provider errors or times out.
- **No Fake Keys / Client Exposure**: Keys remain strictly server-side (`get_settings()`); UI surfaces `llm_configured: false` and `"Catalog RAG Grounded Mode"` transparently.

## 2. Structured Response Validation (`app/schemas/ai.py`)
Every response returns a typed `AssistantStructuredReply` serialized into JSON:
- `response_type`: `text_answer`, `destination_recommendations`, `attraction_recommendations`, `destination_comparison`, `itinerary_suggestion`, `budget_estimate`, `travel_tips`, `clarification_required`, `insufficient_information`
- `destinations`, `attractions`: Verified database records only (strictly bound to published/verified catalog rows — external LLMs cannot inject unverified IDs or synthetic places)
- `sources`: `SourceCitation` chips (`type`, `id`, `name`, `source_name`, `source_url`, `licence_name`, `verification_status`, `last_verified_at`, `is_seed_data`)
- `budget_estimate`: Uses verified catalog fee notes / baseline data with explicit estimation disclaimers
- `proposed_action`: Optional `PlannerActionProposal` (`generate_itinerary`, `add_stop`, `relax_day`, `adjust_budget`) with `requires_confirmation: true`

## 3. Two-Step Planner Action Confirmation (`POST /api/v1/ai/actions/confirm`)
The LLM/RAG engine never mutates database trips directly. Instead:
1. Chat response includes `proposed_action` rendered via `ItineraryActionCard` in the UI.
2. When the authenticated traveler clicks **Confirm & Save Itinerary**, the frontend posts to `POST /api/v1/ai/actions/confirm`.
3. `confirm_and_execute_planner_action` verifies authentication (`get_current_auth`), trip ownership (`owner_id == user_id`), destination/attraction validity, delegates to Phase 5 `generate_and_persist_trip` / `update_trip_service` / `add_attraction_stop_to_trip`, writes an `AuditLog` entry, and returns the persisted `trip_id`.
