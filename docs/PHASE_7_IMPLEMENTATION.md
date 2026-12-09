# Tripora — Phase 7 Implementation Checklist

## 1. Existing Foundation (Observed Inspection)
- `backend/app/models/auth.py` & `auth.py` / `users.py`: Argon2id auth, JWT + HttpOnly refresh rotation, TOTP 2FA, `/users/me`, `/users/me/preferences`, `/users/me/sessions`, `/users/me/export`, `/users/me` soft-delete.
- `backend/app/models/trips.py` & `trips.py` / `trips_routes.py`: `Trip`, `TripShare`, `TripMember`, `SavedPlace`.
- `backend/app/models/community.py` & `reviews.py` / `admin.py`: `Review`, `Report`, `Notification`, and `/admin/users` + `/admin/moderation`.
- `apps/web`: `/dashboard`, `/dashboard/trips`, `/profile`, `/trips/[tripId]`, `/trips/shared/[token]`, `/admin/users`, `/admin/moderation`.

## 2. Phase 7 Deliverables (Completed)
- [x] Extended auth & account security (`AuthToken` verification/reset tokens, rate limits on register/login/verify/reset, `/auth/request-verification`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/users/me/sessions/revoke-all`, `/users/me/activity-security`).
- [x] Extended `UserProfile` (`profile_visibility`) & `UserPreference` (`preferred_transportation`, `preferred_accommodation`, `travel_style`, `track_activity`), integrated into Phase 6 RAG scoring, added `/users/me/preferences/clear`, `/users/public/{user_id}`, and magic-byte-validated `/media/upload` + `/media/{asset_id}`.
- [x] Added Alembic migration `81f1f5e89418` (`auth_tokens`, `user_activities`, `saved_collections`, `saved_collection_items`, `community_posts`, `post_likes`, `post_saves`, `review_helpful_votes`, `notification_preferences`, plus `is_favorite`, `trip_shares.permission`, `reviews.photos_json`/`helpful_count`/`is_verified_visit`).
- [x] Implemented `/dashboard/overview`, `/dashboard/activity`, `/saved`, `/collections`, `/community/posts` (private by default), upgraded `/reviews` (1 review per user per entity, edit/delete, helpful vote, report), `/trips/{id}/members` collaboration (`owner`/`editor`/`viewer`), `/notifications` + preferences, and admin post/report moderation.
- [x] Built & upgraded frontend experiences: `/dashboard`, `/dashboard/trips`, `/dashboard/saved`, `/profile`, `/community`, `/notifications`, `/travelers/[id]`, `/forgot-password`, `/reset-password`, `/verify-email`, `TripCollaboratorsCard`, `SaveFavoriteControl`, `ReviewsSection`, `SiteHeader`, and `/admin/moderation`.
- [x] Added Phase 7 backend tests (`backend/tests/test_phase7_accounts_community.py`) and 17-step Playwright E2E scenario (`e2e/tripora.spec.ts`), updated docs, and ran verification suites.
