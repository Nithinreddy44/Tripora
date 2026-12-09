export const colors = {
  forest: "#102B26",
  midnight: "#071411",
  emerald: "#1D7162",
  ocean: "#173B55",
  sand: "#E9B86A",
  ivory: "#F5F3EC",
  white: "#FFFFFF",
  muted: "#A7B7B0",
  borderSubtle: "rgba(245, 243, 236, 0.12)",
  borderStrong: "rgba(233, 184, 106, 0.35)",
  glassSurface: "rgba(16, 43, 38, 0.72)",
  ivorySurface: "#F5F3EC",
  ivoryCard: "#FFFFFF",
  ivoryInk: "#071411",
  ivoryMuted: "#475569",
  ivoryBorder: "rgba(16, 43, 38, 0.12)",
  adminBg: "#F8FAFC",
  adminSurface: "#FFFFFF",
  adminBorder: "#E2E8F0",
  adminText: "#0F172A",
  adminMuted: "#475569",
  status: {
    success: "#22C55E",
    warning: "#F59E0B",
    danger: "#EF4444",
    info: "#38BDF8",
  },
} as const;

export const typography = {
  fontHeading: "var(--font-plus-jakarta), 'Plus Jakarta Sans', system-ui, sans-serif",
  fontBody: "var(--font-inter), 'Inter', system-ui, sans-serif",
  fontEditorial: "var(--font-cormorant), Georgia, serif",
} as const;

export const radii = {
  sm: "0.5rem",
  md: "0.875rem",
  lg: "1.25rem",
  xl: "1.75rem",
  pill: "9999px",
} as const;

export const spacing = {
  sectionY: "clamp(4rem, 8vw, 7.5rem)",
  containerMax: "1360px",
} as const;

export const layout = {
  maxWidth: "1360px",
  readingWidth: "72ch",
  headerHeight: "4.25rem",
} as const;

export const shadows = {
  editorial: "0 24px 60px -24px rgba(7, 20, 17, 0.45)",
  ivoryCard: "0 12px 32px -16px rgba(16, 43, 38, 0.14)",
  goldGlow: "0 0 36px -8px rgba(233, 184, 106, 0.32)",
} as const;

export const borders = {
  dark: "1px solid rgba(245, 243, 236, 0.12)",
  gold: "1px solid rgba(233, 184, 106, 0.38)",
  ivory: "1px solid rgba(16, 43, 38, 0.12)",
} as const;

export const breakpoints = {
  xs: "320px",
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
} as const;

export const motion = {
  easeEditorial: [0.22, 1, 0.36, 1] as const,
  durationFast: 0.2,
  durationBase: 0.45,
  durationSlow: 0.85,
} as const;
