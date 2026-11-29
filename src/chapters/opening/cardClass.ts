/**
 * The shortened vignette, set larger so the case card stays about as tall as
 * the longer wording did. At a fixed column width, height tracks characters
 * times the square of the type size; this is sqrt(old length / new length).
 */
export const CASE_TEXT_EM = 1.13;

/** The case card's surface, without padding. */
export const CARD_SURFACE =
  "w-full rounded-[0.9em] border bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_10px_28px_-14px_rgba(16,24,40,0.12)]";

/** The case card: its surface and the full text's padding. Shared by the full card and its tucked header. */
export const CARD_CLASS = `${CARD_SURFACE} p-[0.9em]`;
