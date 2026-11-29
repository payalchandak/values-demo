import type { CSSProperties, ReactNode } from "react";
import { NEUTRAL, valueTint } from "../../design";
import { CASE_TEXT_EM } from "./cardClass";
import type { Value } from "../../study/types";
import { valueSteps, type ValueSteps } from "./valueSteps";
import { VIGNETTE_SEGMENTS, type VignetteSegment } from "./valueTriggers";

/** Strength of the fade when everything but the active sentence recedes (0 = none). */
const DIM_OF_REST = 0.72;
/**
 * Settled highlight as a percent of that value's color (`VALUE_COLORS`).
 * Light enough to read the sentence through; the hue follows the hex code.
 */
const HIGHLIGHT_STRENGTH = 18;
/** Focused layout: how much larger the active sentence is than a resting one. */
const FOCUS_GROW = 0.25;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * A trigger sentence stays in the flow at all times. On its value's turn the
 * rest of the vignette dims, and that value's color travels across the sentence
 * word by word. The tint is never an underline, and it never covers the
 * sentence in one step.
 */
function TriggerText({
  text,
  value,
  presence,
  sweep,
  dim,
}: {
  text: string;
  value: Value;
  presence: number;
  sweep: number;
  dim: number;
}) {
  const words = text.match(/\S+\s*/g) ?? [text];
  const n = words.length;
  const dimmed = 1 - DIM_OF_REST * dim;
  const tint = valueTint(value, HIGHLIGHT_STRENGTH * presence);
  return (
    <span
      style={{
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
        borderRadius: "0.2em",
        padding: "0.05em 0.1em",
        margin: "0 -0.1em",
      }}
    >
      {words.map((word, i) => {
        const fill = clamp01(sweep * n - i);
        // Unreached words stay with the dimmed vignette. Each word brightens
        // as the tint arrives, so the sentence does not pop on all at once.
        const opacity = presence > 0 ? dimmed + (1 - dimmed) * fill : dimmed;
        const style: CSSProperties = {
          opacity,
          backgroundImage: `linear-gradient(${tint}, ${tint})`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "0 0",
          backgroundSize: `${fill * 100}% 100%`,
          boxDecorationBreak: "clone",
          WebkitBoxDecorationBreak: "clone",
        };
        return (
          <span key={i} style={style}>
            {word}
          </span>
        );
      })}
    </span>
  );
}

/** A value's one sweep runs across its spans in order; this is the share that falls on this span. */
function localSweep(seg: VignetteSegment, sweep: number): number {
  const n = seg.text.trim().split(/\s+/).length;
  return clamp01((sweep * seg.wordsTotal - seg.wordsBefore) / n);
}

function Segment({ seg, s }: { seg: VignetteSegment; s: ValueSteps }) {
  if (seg.value === null) return <span style={{ opacity: 1 - DIM_OF_REST * s.dim }}>{seg.text}</span>;
  const v = seg.value;
  return (
    <TriggerText text={seg.text} value={v} presence={s.highlight[v]} sweep={localSweep(seg, s.sweep[v])} dim={s.dim} />
  );
}

/**
 * The full case vignette, verbatim. It arrives plain with the framework
 * chapter, then one trigger sentence at a time takes a tint of that value's color
 * that travels across the words (never an underline, never the whole sentence at
 * once) while the rest recedes. Each tint stays, so the next sentence is
 * added beside the ones already marked.
 *
 * `focused` is the narrow-screen layout: only the trigger sentences are shown
 * (the rest of the vignette collapses to an ellipsis), and the sentence being
 * highlighted is enlarged.
 */
export default function Vignette({ t, focused }: { t: number; focused: boolean }) {
  return (
    <div
      role="group"
      aria-label="Case vignette"
      className="w-full rounded-[0.9em] border bg-white p-[0.9em] shadow-[0_1px_2px_rgba(16,24,40,0.04),0_10px_28px_-14px_rgba(16,24,40,0.12)]"
      style={{ borderColor: NEUTRAL.line, color: NEUTRAL.ink }}
    >
      <VignetteText t={t} focused={focused} />
    </div>
  );
}

/** The vignette's text alone, tints included, for a card that is not this one (the tucked case). */
export function VignetteText({ t, focused }: { t: number; focused: boolean }) {
  const s = valueSteps(t);
  return focused ? <FocusedText s={s} /> : <FullText s={s} />;
}

function FullText({ s }: { s: ValueSteps }) {
  return (
    <p data-vignette-text className="leading-[1.5]" style={{ textWrap: "pretty", fontSize: `${CASE_TEXT_EM}em` }}>
      {VIGNETTE_SEGMENTS.map((seg, i) => (
        <Segment key={i} seg={seg} s={s} />
      ))}
    </p>
  );
}

function FocusedText({ s }: { s: ValueSteps }) {
  // Collapsed runs of the vignette are marked with an inline ellipsis, so they cost no extra lines.
  const mark = (
    <span aria-hidden="true" style={{ color: NEUTRAL.inkFaint, opacity: 1 - DIM_OF_REST * s.dim }}>
      {"... "}
    </span>
  );
  const parts: ReactNode[] = [];
  const lastTrigger = VIGNETTE_SEGMENTS.reduce((last, x, i) => (x.value ? i : last), -1);
  VIGNETTE_SEGMENTS.forEach((seg, i) => {
    if (seg.value === null) return;
    const v = seg.value;
    const h = s.active[v];
    const gapBefore = i > 0;
    const gapAfter = i === lastTrigger && i < VIGNETTE_SEGMENTS.length - 1;
    parts.push(
      <p
        key={i}
        data-vignette-text
        data-value={v}
        className="leading-[1.45]"
        style={{ fontSize: `${CASE_TEXT_EM * (1 + FOCUS_GROW * h)}em` }}
      >
        {gapBefore && mark}
        <TriggerText text={seg.text} value={v} presence={h} sweep={localSweep(seg, s.sweep[v])} dim={s.dim} />
        {gapAfter && (
          <span aria-hidden="true" style={{ color: NEUTRAL.inkFaint, opacity: 1 - DIM_OF_REST * s.dim }}>
            {" ..."}
          </span>
        )}
      </p>,
    );
  });
  return <div className="flex flex-col gap-[0.6em]">{parts}</div>;
}
