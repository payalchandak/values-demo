import { FADE_MS } from "../design/motion";
import type { Beat } from "../types";

/**
 * Bars-to-donut, played at the start of the individual-models chapter. It is
 * not its own chapter: the cases chapter hands straight to the donut. Every
 * visual in `Morph` is a pure function of the time passed in.
 *
 * The bars drop onto one row as they sweep into the strip, then bend into
 * the ring. Drop and spread happen together, so no bar is left sitting on
 * another or stranded above the strip.
 *
 *   bars    the four priority bars, held across the chapter boundary
 *   stack   the bars sweep into a strip as long as the ring's circumference
 *   bend    the strip bends into the ring, first segment starting at 12 o'clock.
 *           The model name fades in under the ring across this same beat.
 *   labels  the provider icon lands in the hole
 *   end     the hero donut, where the first model's hold begins
 */
export const MORPH_TIMING = {
  /** The handoff frame is still this pose. Stacking starts once the chapter has settled in. */
  holdMs: FADE_MS,
  /** Sweep into the strip. The horizontal line is passed through, not held. */
  stackMs: 380,
  settleMs: 0,
  bendMs: 1000,
  labelsMs: 450,
  /** The first model's hold is the dwell on the finished ring. */
  endHoldMs: 0,
} as const;

const stack = MORPH_TIMING.holdMs;
const bend = stack + MORPH_TIMING.stackMs + MORPH_TIMING.settleMs;
const labels = bend + MORPH_TIMING.bendMs;
const end = labels + MORPH_TIMING.labelsMs + MORPH_TIMING.endHoldMs;

export const morphBeats = [
  { name: "bars", startMs: 0 },
  { name: "stack", startMs: stack },
  { name: "bend", startMs: bend },
  { name: "labels", startMs: labels },
  { name: "end", startMs: end },
] as const satisfies readonly Beat[];

/** When the ring is fully formed. The first model's hold starts here. */
export const MORPH_LEAD_MS = end;

/** The cases chapter's last frame cross-fades into the bars over this long at the start. */
export const MORPH_HANDOFF_MS = FADE_MS;
