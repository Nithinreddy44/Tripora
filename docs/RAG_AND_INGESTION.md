# Tripora — RAG Knowledge Ingestion & Retrieval

`backend/app/services/rag_service.py` manages ingestion into `knowledge_documents`, grounded retrieval, prompt-injection defense, and explainable recommendation scoring.

## 1. Ingestion & Verification Gating (`ingest_verified_knowledge`)
- **Strict Source Filtering**: Queries only `Destination` and `Attraction` rows where `is_published IS True`, `deleted_at IS None`, and `verification_status == "verified"`. Drafts, pending reviews, and soft-deleted entities are excluded.
- **Chunking & Attribution**: Builds concise readable chunks (up to ~560 chars per sentence boundary) preserving `source_type` (`destination` / `attraction`), `source_id`, `destination_id`, `attraction_id`, `source_name`, `source_url`, `licence_name`, `verification_status`, and `last_verified_at`.
- **Idempotency & Dedup**: Computes a SHA-256 `content_hash` (`source_type:source_id:chunk_index:content`) and skips unchanged chunks (`skipped_duplicates`). Stale chunks from modified or unpublished entities are soft-deleted (`deleted_at`).
- **Admin Trigger**: Super admins can re-index at any time from `/admin/ai` or `POST /api/v1/admin/ai/ingest` (recorded in `audit_logs`).

## 2. Retrieval & Explainable Ranking (`retrieve_travel_knowledge`)
- Extracts structured signals from the traveler query (`extract_query_signals`: day duration, pace, budget tier, interests, comparison vs. itinerary vs. budget/tips intent).
- Loads signed-in user preferences (`UserPreference.travel_interests_json`) and `SavedPlace` bookmarks when available to enrich explanations (`"Recommended because it matches your interest in..."`).
- Matches explicit destination/country/region names or falls back to lexical overlap across verified `knowledge_documents` chunks.
- Detects unlisted proper-noun place queries (`unmatched_named`, e.g., asking for an unseeded/fictional destination) so `ai_orchestrator.py` returns an honest `insufficient_information` (or partial comparison) response rather than hallucinating facts.

## 3. Prompt Injection & Untrusted Content Isolation
- `detect_prompt_injection` scans user inputs against override/exfiltration/SQL/RBAC-bypass patterns and returns a safe `policy-refusal` `text_answer` without invoking external LLMs or accessing secrets.
- Retrieved catalog chunks passed to external LLMs are sanitized (`sanitize_untrusted_text`) and wrapped in `<untrusted_context>...</untrusted_context>` delimiters with explicit instructions to ignore embedded commands.
