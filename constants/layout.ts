/** Figma reference frame (logical points, not physical pixels). */
export const DESIGN_WIDTH = 375;
export const DESIGN_HEIGHT = 812;

/** Welcome collage was drawn in a 360-wide Figma strip inside the 375 frame. */
export const WELCOME_DESIGN_WIDTH = 360;

/** Smallest supported logical width — stress-test target. */
export const MIN_SUPPORTED_WIDTH = 360;

/**
 * Standard horizontal inset for page content and cards.
 * Figma 375 frame → 335 content ⇒ 20pt each side.
 */
export const PAGE_HORIZONTAL_PADDING = 20;

/**
 * Soft max for phone content. Phones (360–430) use the full fluid width.
 * Only very wide surfaces (tablets) get a cap.
 */
export const PHONE_CONTENT_MAX_WIDTH = 430;

/** Named breakpoints for adaptive layout (width in logical points). */
export const LayoutBreakpoint = {
  compact: MIN_SUPPORTED_WIDTH,
  base: DESIGN_WIDTH,
  large: 390,
  xl: 430,
} as const;

/** Opaque buffer inside the header chrome below the title row. */
export const HEADER_SCROLL_GAP = 10;

/** Extra space between header chrome and the first content row. */
export const HEADER_CONTENT_GAP = 20;

/** Gap between title/back row and segmented tabs on list screens. */
export const LIST_HEADER_TABS_GAP = 16;

/** Gap between header chrome and scroll content (vaccines, legal docs). */
export const LIST_HEADER_CONTENT_GAP = 20;

/** Gap between segmented tabs and the scrollable list below. */
export const LIST_TABS_CONTENT_GAP = 16;

/** Gap from the tab pills to the first list row. Rows scroll out on this same line. */
export const LIST_TABS_LIST_GAP = 8;

/** Near You / place cards: Figma `0px 4px 20px 0px #2D2D2A14`. */
export const PLACE_CARD_SHADOW = {
  shadowColor: '#2D2D2A',
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0x14 / 255,
  shadowRadius: 20,
  boxShadow: '0px 4px 20px 0px #2D2D2A14',
  elevation: 4,
} as const;

/** Last list card: a lighter drop so the canvas under it does not read as another color. */
export const LIST_CARD_LAST_SHADOW = {
  shadowOpacity: 0.016,
  shadowRadius: 8,
  elevation: 1,
  boxShadow: '0px 2px 8px rgba(45, 45, 42, 0.016)',
} as const;

/** Rows scroll out of view this far below the tab pills, not flush against them. */
export const LIST_TABS_SCROLL_CLEARANCE = 12;

/** Extra offset so the first row sits just below the top fade, not under it. */
export const LIST_CONTENT_TOP_NUDGE = 16;

/** Documents start a little lower so the first line is clear of the top fade on mount. */
export const DOCUMENT_CONTENT_TOP_NUDGE = 16;

/** Solid cover over the home indicator / device buttons on legal screens. */
export const DOCUMENT_BOTTOM_SOLID = 22;

/** Visible bottom dissolve on legal screens. Last line sits above it. */
export const DOCUMENT_BOTTOM_FADE_GRADIENT = 80;

/**
 * Extra scroll after the last privacy/terms line so the final section can
 * park fully on-screen (home-indicator inset is added by the screen).
 */
export const DOCUMENT_SCROLL_END_CLEARANCE = 160;

/** Figma header band: row starts 56pt from screen top; row height 44pt. */
export const HEADER_LAYOUT = {
  topFromScreen: 56,
  height: 44,
  paddingHorizontal: 20,
  paddingVertical: 6,
  /** Gap between the 32px back/close chip and the title (fixed 16 cross-app). */
  iconTitleGap: 16,
  /** @deprecated Titles are left-aligned; kept for older call sites. */
  titleEdgeInset: 12,
} as const;

/** Home cover + bottom panel (375×812 reference). */
export const DESIGN_COVER_HEIGHT = 358;
export const DESIGN_PANEL_TOP = 328;
export const DESIGN_PANEL_HEIGHT = 484;
export const DESIGN_PANEL_RADIUS = 24;
export const DESIGN_HOME_HALF_CARD_HEIGHT = 194;
export const DESIGN_HOME_HEALTH_CARD_HEIGHT = 118;
/** Gap between the vaccine/reminder row and Topics. */
export const DESIGN_HOME_CARD_ROW_GAP = 6;
/** Gap between the Vaccines and Reminders cards. */
export const DESIGN_HOME_HALF_GAP = 7;
/** Figma: journal card bottom covers 25% of the 56px FAB (14px). */
export const DESIGN_FAB_JOURNAL_OVERLAP = 14;

/** Gap below safe-area inset when inset is taller than the Figma status band. */
export const HEADER_BELOW_SAFE_AREA = 12;

/** Scroll content stops this far above the physical bottom (home-indicator zone). */
export const SCROLL_END_ABOVE_HOME = 20;

/** Top fade gradient height — overlaps the bottom edge of the header chrome. */
export const SCROLL_TOP_FADE_GRADIENT = 44;

/** Bottom fade gradient height — starts this far above the screen bottom. */
export const SCROLL_BOTTOM_FADE_GRADIENT = 50;

/**
 * List top fade — same idea as the bottom band: a long dissolve from the tabs
 * down over the list. The 16pt gap is the solid seam; the rest is the fade.
 */
export const LIST_TOP_FADE_SOLID_STRIP = LIST_TABS_CONTENT_GAP;
export const SCROLL_LIST_TOP_FADE_GRADIENT = 80;

/**
 * Where a top gradient starts, measured from the band's transparent (lower) edge:
 * everything above it is solid, so the band seams into the chrome.
 */
export function topFadeSolidAt(bandHeight: number, solidStrip: number): number {
  if (bandHeight <= solidStrip) return 0;
  return 1 - solidStrip / bandHeight;
}
/** Long band so rows dissolve over ~2 rows instead of snapping out at the edge. */
export const SCROLL_LIST_BOTTOM_FADE_GRADIENT = 122;

/**
 * A list runs to the bottom of the screen: only this last strip is solid
 * background, so the scroll can end just above the device buttons.
 */
export const LIST_BOTTOM_FADE_SOLID_TAIL = 8;

/** Extra scroll so the last row can rest above the bottom fade. */
export const LIST_SCROLL_END_CLEARANCE = 108;

/** Fraction of a list band where the gradient finishes, leaving the solid tail. */
export function listBottomFadeSolidAt(bandHeight: number): number {
  if (bandHeight <= LIST_BOTTOM_FADE_SOLID_TAIL) return 0;
  return (bandHeight - LIST_BOTTOM_FADE_SOLID_TAIL) / bandHeight;
}

/**
 * Figma fade band (375×812 → 122pt):
 * `linear-gradient(180deg, rgba(255,255,255,0) 0%, #FFFFFF 35.57%)`.
 */
export const FOOTER_FADE_BAND = 122;
export const FOOTER_FADE_SOLID_AT = 0.3557;

/** Legal / document fades — same 122pt Figma band at both edges. */
export const SCROLL_DOCUMENT_TOP_FADE_GRADIENT = FOOTER_FADE_BAND;
export const SCROLL_DOCUMENT_BOTTOM_FADE_GRADIENT = FOOTER_FADE_BAND;

/** Scroll room so the last row comes to rest clearly above the fade band. */
export const FOOTER_FADE_CONTENT_INSET = FOOTER_FADE_BAND + 16;

/**
 * Every scroll fade shares the Figma ramp, so the opaque tail of a band is
 * always `1 - FOOTER_FADE_SOLID_AT` of its height, whatever the band height is.
 */
/** Top gradient stays opaque through this fraction (seamless under header). */
export const SCROLL_TOP_FADE_SOLID_AT = 1 - FOOTER_FADE_SOLID_AT;

/** Bottom gradient is fully opaque through this fraction, measured upward. */
export const SCROLL_BOTTOM_FADE_SOLID_AT = 1 - FOOTER_FADE_SOLID_AT;

/**
 * Full-bleed legal header (auth Terms / Privacy): status cover, then the back
 * chip, then the tab row sitting directly on the page. `radius` follows the
 * device's top screen corners.
 */
export const LEGAL_TAB_BAR = {
  statusCover: 20,
  /** Between the back chip and the tab row. */
  backRowGap: 8,
  rowHeight: 40,
  radius: 24,
} as const;

/**
 * Legal tabs fade: opaque for this many points below the bar, then dissolves.
 * Content starts at the band's end, so nothing is dimmed on mount.
 */
export const LEGAL_TABS_FADE_SOLID_STRIP = 12;
export const LEGAL_TABS_TOP_FADE_GRADIENT = Math.round(
  LEGAL_TABS_FADE_SOLID_STRIP / SCROLL_TOP_FADE_SOLID_AT,
);

/** @deprecated Use SCROLL_BOTTOM_FADE_GRADIENT */
export const SCROLL_FADE_BAND = SCROLL_BOTTOM_FADE_GRADIENT;

/** @deprecated No longer added to scroll padding */
export const SCROLL_FADE_BELOW_TITLE = 0;

/** @deprecated */
export const SCROLL_FADE_LINE_OFFSET = 0;

/** @deprecated */
export const SCROLL_FADE_SOLID_AT = 0.8913;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Bounded scale for structural chrome (cover, card heights, FAB).
 * Never apply this to typography, icon glyphs, or control text.
 * At 375×812 → 1. On ~430×932 → ~1.15 (matches pre-migration cover/FAB).
 */
export function structuralScale(width: number, height: number): number {
  return clamp(Math.min(width / DESIGN_WIDTH, height / DESIGN_HEIGHT), 1, 1.15);
}

/** Cover-fit scale so a design-sized layer fills the viewport (object-fit: cover). */
export function coverScale(
  width: number,
  height: number,
  designWidth = DESIGN_WIDTH,
  designHeight = DESIGN_HEIGHT,
): number {
  return Math.max(width / designWidth, height / designHeight);
}
