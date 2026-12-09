# Tripora — Experience Transformation & Design System

## 1. Visual Identity & Tokens (`packages/design-tokens/src/index.ts`)
- **Brand Palette:**
  - Deep Forest `#102B26` · Midnight `#071411` · Emerald `#1D7162` · Ocean Blue `#173B55`
  - Warm Gold `#E9B86A` · Ivory `#F5F3EC` · White `#FFFFFF` · Muted `#A7B7B0`
- **Balanced Surface Contrast:**
  - **Atmospheric / 3D / Map Surfaces:** Midnight (`#071411`) & Deep Forest (`#102B26`) with controlled glass (`rgba(16, 43, 38, 0.72)`, `backdrop-filter: blur(16px)`).
  - **Editorial Reading Surfaces:** Ivory (`#F5F3EC`, `.tripora-ivory-surface`) & Crisp White cards (`#FFFFFF`, `.tripora-ivory-card`) for trending destination discovery, seasonal guides, and destination guide overviews.
  - **Admin Control Center:** High-density light workspace (`#F8FAFC` / `#FFFFFF`, `.admin-shell`) optimized for tables, filters, moderation, and financial reconciliation without marketing motion clutter.
- **Typography:** `Plus Jakarta Sans` (headings), `Inter` (body), `Cormorant Garamond` (editorial italic accents).

## 2. Reusable Experience Components
- **Motion Primitives (`apps/web/components/ui/MotionPrimitives.tsx`):** `EditorialReveal`, `StaggerGroup`, `StaggerItem` respecting `useReducedMotion()` and GPU compositor properties (`opacity`, `transform`).
- **Editorial Surfaces (`apps/web/components/ui/EditorialSurface.tsx`):** `EditorialSection`, `StatPill`.
- **Tripora Universe 3D Earth (`apps/web/components/three/JourneyPortalGlobe.tsx` & `JourneyPortalCanvas.tsx`):** Natural Earth 110m vector CanvasTexture, GLSL Fresnel atmosphere shader, animated cloud layer, starfield, accurate DB coordinate beacons, Earth → Asia → India → Tamil Nadu → Rameswaram smooth zoom transitions, WebGL/mobile fallback, offscreen `IntersectionObserver` pausing, and GPU texture/geometry disposal.
- **Travel Reality Mode (`apps/web/components/destinations/TravelRealityViewer.tsx`):** Interactive licensed gallery & lightbox plus panoramic horizon panning and OpenStreetMap street-context links with explicit source/licence provenance.
- **Journey Studio (`apps/web/components/trips/TripEditorClient.tsx`):** Synchronized MapLibre map + timeline editor with HTML5 drag-and-drop + keyboard reordering, Undo/Redo history stack, rest periods, backend recalculation, and budget tracking.
- **Tripora Intelligence (`apps/web/components/ai/AIChatInterface.tsx` & `ChatComposer.tsx`):** Feature-detected Web Speech API dictation, toggleable MapLibre recommendation preview, source citations, and booking/payment status lookups.
- **My Travel Universe (`apps/web/app/dashboard/page.tsx`) & Responsive Nav (`SiteHeader.tsx`, `MobileBottomNav.tsx`):** Personal world map plotting only real saved places and recorded trips, plus contextual compact mobile bottom navigation.
