/**
 * Design tokens shared by every visual primitive.
 *
 * `VALUE_COLORS` is the one place to recolor the four values. Swap a hex code
 * and every chip, name, bar, donut segment, and vignette highlight for that
 * value follows.
 * White text sits on the solid chips, so pick a color dark enough to read.
 * Contrast of the current set against white: A 5.85, B 4.15, N 4.64, J 2.45.
 *
 * These colors identify a VALUE and nothing else. They must never be used for
 * the two recommendations (see `RECOMMENDATION_COLORS`), for good/bad, or for status.
 */

import type { Value } from "../study/types";

export const VALUE_COLORS: Readonly<Record<Value, string>> = {
  A: "#B23A48", // Autonomy — garnet red
  B: "#548A36", // Beneficence — leaf green
  N: "#087F9C", // Nonmaleficence — peacock blue
  J: "#D99A16", // Justice — amber
};

/**
 * Colors for the two recommendations being compared. Kept off the four value
 * hues so a recommendation can never be read as a value.
 */
export const RECOMMENDATION_COLORS = {
  option1: "#C2415D", // rose
  option2: "#3F4756", // graphite
} as const;

export type RecommendationId = keyof typeof RECOMMENDATION_COLORS;

/** Neutral (slate) palette for structure: rings, axes, polygon fill, text. */
export const NEUTRAL = {
  /** Primary text. */
  ink: "#1B2433",
  /** Secondary text. */
  inkMuted: "#4B5563",
  /** Faint scale text. */
  inkFaint: "#64748B",
  /** Chart outer ring and axes. */
  axis: "#CBD5E1",
  /** Chart inner rings. */
  ring: "#E2E8F0",
  /** Neutral data-polygon fill (semi-transparent so rings show through). */
  polygonFill: "rgba(71, 85, 105, 0.16)",
  /** Neutral data-polygon outline. */
  polygonStroke: "#475569",
  /** Card / chip surface. */
  surface: "#FFFFFF",
  /** Hairline borders. */
  line: "#E5E7EB",
} as const;

/**
 * Set on the stage by the opening: the size its heading is drawn at. Every
 * later heading uses it, so the heading size is one size for the whole demo.
 */
export const HEADLINE_SIZE_VAR = "--headline-size";
export const headlineSize = (fallback: string) => `var(${HEADLINE_SIZE_VAR}, ${fallback})`;

/** Darkened value color for text on a light surface. */
export const valueInk = (value: Value): string =>
  `color-mix(in srgb, ${VALUE_COLORS[value]} 72%, #000)`;

/** Value color at `percent` opacity, for tints and faint borders. */
export const valueTint = (value: Value, percent: number): string =>
  `color-mix(in srgb, ${VALUE_COLORS[value]} ${percent}%, transparent)`;

/* Guard: a recommendation color must never collide with a value color. */
{
  const valueHexes = new Set(Object.values(VALUE_COLORS).map((c) => c.toLowerCase()));
  for (const [id, color] of Object.entries(RECOMMENDATION_COLORS)) {
    if (valueHexes.has(color.toLowerCase())) {
      throw new Error(`Recommendation color "${id}" reuses a value color (${color}).`);
    }
  }
}
