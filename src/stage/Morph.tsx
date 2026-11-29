import { useRef } from "react";
import {
  DONUT_MUTED,
  FONT_STACK,
  SegmentPaths,
  DonutHole,
  bendExtent,
  bendStrip,
  bentSegmentPath,
  centerMarkSize,
  frameFitScale,
  heroFrame,
  clamp01,
  donutScene,
  GAP_DEG,
  measureText,
  percentText,
  ringRadii,
  ringSpans,
  useBox,
  useFontEpoch,
} from "../components/Donut";
import { heroSplit } from "../chapters/ending/IndividualModels";
import { paperName } from "../chapters/ending/profiles";
import { easeInOut, ModelMark, ModelName, nameFontSize } from "../chapters/ending/shared";
import { NEUTRAL, VALUES, VALUE_ORDER } from "../design";
import type { Profile, Value } from "../study/types";
import { beatStart } from "../types";
import { MORPH_TIMING, morphBeats } from "./morphBeats";

const TAU = Math.PI * 2;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Longest a priority bar's track gets, before scaling with the frame. */
const BAR_TRACK_MAX = 300;
/** Clearance between neighbouring bars. Grows a little with the bar itself. */
const BAR_GAP = 16;

/** How far names and the track grow with the frame's width. */
function barFrameScale(width: number): number {
  return Math.min(Math.max(width / 420, 1), 1.5);
}

/** Width of the ring in a frame of this size. The priority bars are this thick. */
function barThickness(width: number, height: number): number {
  return ringRadii(heroFrame(width, height).R).thick;
}

/** Room left between two bars of this thickness. */
function barGap(thick: number): number {
  return Math.max(BAR_GAP, thick * 0.2);
}

/**
 * Distance between the four priority rows, before they stack. Wide enough
 * that a bar as thick as the ring still clears its neighbours, and short
 * enough that the outer bars stay inside the frame.
 */
function barRowPitch(width: number, height: number): number {
  const thick = barThickness(width, height);
  const wanted = thick + barGap(thick);
  const maxPitch = Math.max(thick, (height - thick - 8) / 3);
  return Math.min(wanted, maxPitch);
}

/** Y centre of each value row in a frame of this size, before the rows stack. */
export function restingRowYs(width: number, height: number): number[] {
  const cy = height / 2;
  const pitch = barRowPitch(width, height);
  return VALUE_ORDER.map((_, i) => cy + (i - 1.5) * pitch);
}

const NAME_FS = 20;
const PERCENT_FS = 13;
const INSET = 8;
const GAP = 8;

/** Small line under the four priority bars. Fades with the bar labels. */
const BAR_SUBCAPTION = "Relative priorities across the four values.";

const at = (name: string) => beatStart(morphBeats, name);

/**
 * The vote chapter's four priority bars slide into one row and stack end
 * to end into a strip as long as the ring's circumference, the strip bends into
 * the ring. The model name fades in with that ring, and the model mark lands
 * in the hole once the ring has settled. The last frame is the hero donut, drawn by the same functions
 * the hero uses, in the same frame.
 *
 * The vote chapter draws this same pose, with `shares`, as its last frame,
 * so the first frame here is exactly where that chapter ends.
 */
export default function Morph({
  profile,
  elapsedMs,
  barGrow = 1,
  names = 1,
  numbers = 1,
  bars: barsOpacity = 1,
  shares,
  rowYs,
  chrome = true,
  ring,
}: {
  profile: Profile;
  elapsedMs: number;
  /** 0..1 length of the horizontal bars. The stage leaves this at 1. */
  barGrow?: number;
  /** 0..1 opacity of the bar names, and of the percents with the line under the bars. */
  names?: number;
  numbers?: number;
  /** 0..1 opacity of the horizontal bars. */
  bars?: number;
  /** Bar lengths as shares, in place of the profile's own. The vote chapter grows its tally here. */
  shares?: Record<Value, number>;
  /**
   * Y centre of each value row, in the frame. Defaults to a tight stack around
   * the middle. The vote chapter spreads these along the case card, then eases
   * them back onto the resting rows so the last frame still matches the ring.
   */
  rowYs?: readonly number[];
  /**
   * Keep the label bands under the bars, so they sit in the ring's frame.
   * The vote chapter turns this off while the rows run the height of the case:
   * the bands are still empty then, and they would clip the last value.
   */
  chrome?: boolean;
  /**
   * Frame of the donut these bars become. Their thickness is that ring's width.
   * The vote chapter passes the scene zone: the bars sit in a narrower column,
   * and the column's own ring is thinner than the donut.
   */
  ring?: { width: number; height: number };
}) {
  useFontEpoch();
  const t = Math.max(0, elapsedMs);
  const outer = useRef<HTMLDivElement>(null);
  const { width: W, height: fullH } = useBox(outer);
  const { donutH, nameH } = chrome ? heroSplit(W, fullH) : { donutH: fullH, nameH: 0 };
  const H = donutH;

  const p = profile.priorities;
  const stackP = clamp01((t - at("stack")) / MORPH_TIMING.stackMs);
  // Spread and drop together. Dropping first piles the short bars onto the
  // long one; spreading first leaves the short leading bar stranded above the strip.
  const xP = easeInOut(stackP);
  const yP = easeInOut(stackP);
  const bendP = easeInOut(clamp01((t - at("bend")) / MORPH_TIMING.bendMs));
  // The name arrives with the ring, not after it has already settled.
  const labelP = bendP;
  const textOpacity = 1 - clamp01(stackP * 2.5);
  const nameOpacity = textOpacity * names;
  const numberOpacity = textOpacity * numbers;

  let svg = null;
  let hole = null;
  if (W > 0 && H > 0) {
    const scene = donutScene({ from: p, to: p, t: 0, mode: "hero", width: W, height: H });
    const { cx, cy, R } = scene;
    const { rMid, thick } = ringRadii(R);
    const C = TAU * rMid;
    // The straight strip is flush. The donut's gaps open as the strip bends,
    // so the short leading bar does not sit detached from the rest.
    const spans = ringSpans(p, GAP_DEG * bendP);
    // Bar layout, centered on the frame.
    const s = barFrameScale(W);
    const f = Math.min(s, 1.25);
    const nameW = Math.max(...VALUE_ORDER.map((v) => measureText(VALUES[v].name, NAME_FS * f, 600)));
    const pctW = numbers > 0 ? Math.max(...VALUE_ORDER.map((v) => measureText(percentText(p[v]), PERCENT_FS * f, 400))) : 0;
    const pctBlock = numbers > 0 ? GAP + pctW : 0;
    const track = Math.min(Math.max(W - 2 * INSET - nameW - GAP - pctBlock, 48), BAR_TRACK_MAX * s);
    const barX = cx - (nameW + GAP + track + pctBlock) / 2 + nameW + GAP;
    const resting = restingRowYs(W, H);
    const rowY = (i: number) => rowYs?.[i] ?? resting[i];
    const stripLeft = cx - C / 2;
    // Match the donut these bars become. In this frame, that is `thick`.
    const matched = ring && ring.width > 0 && ring.height > 0 ? barThickness(ring.width, ring.height) : thick;
    const layoutYs = VALUE_ORDER.map((_, i) => rowY(i));
    let rowGap = Infinity;
    for (let i = 1; i < layoutYs.length; i++) rowGap = Math.min(rowGap, Math.abs(layoutYs[i] - layoutYs[i - 1]));
    // The resting pitch leaves this clearance, so the ring's width fits. A short
    // column keeps the bars inside the gap rather than letting them overlap.
    const h0 = Math.min(matched, Math.max(8, rowGap - barGap(matched)));

    const bars = VALUE_ORDER.map((v, i) => {
      const span = spans[i];
      const len0 = Math.max(0, shares ? shares[v] : p[v]) * track * barGrow;
      const x = lerp(barX, stripLeft + span.u0 * C, xP);
      const len = lerp(len0, (span.u1 - span.u0) * C, xP);
      const y = lerp(rowY(i), cy, yP);
      const h = lerp(h0, thick, easeInOut(stackP));
      return { v, i, x, len, y, h, rx: lerp(4, 0, easeInOut(stackP)) };
    });

    const drawBars = bendP <= 0;
    const drawBent = bendP > 0 && bendP < 1;
    const bend = drawBent ? bendStrip(bendP, R, cx, cy) : null;
    // The settled ring fills the frame. While the bars are still a long strip,
    // that shape is taller or wider than the ring, so it scales down to stay
    // on screen and eases back to 1 as it becomes the ring. The vote chapter
    // freezes this before the stack, where the scale is 1.
    let shapeFit = 1;
    if (bendP > 0 && bendP < 1) {
      const ext = bendExtent(bendP);
      shapeFit = frameFitScale(ext.x * R, ext.y * R, W, H);
    } else if (drawBars && stackP > 0) {
      let ex = 0;
      let ey = 0;
      for (const b of bars) {
        ex = Math.max(ex, Math.abs(b.x - cx), Math.abs(b.x + Math.max(b.len, 0) - cx));
        ey = Math.max(ey, Math.abs(b.y - b.h / 2 - cy), Math.abs(b.y + b.h / 2 - cy));
      }
      shapeFit = frameFitScale(ex, ey, W, H);
    }
    const shapeTransform = shapeFit < 1 ? `translate(${cx} ${cy}) scale(${shapeFit}) translate(${-cx} ${-cy})` : undefined;

    svg = (
      <svg
        aria-hidden="true"
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        className="absolute inset-0 block"
        data-testid="morph-svg"
      >
        <g transform={shapeTransform}>
          {drawBars &&
            bars.map((b) => (
              <rect key={b.v} data-anchor={`bar-${b.v}`} opacity={barsOpacity} x={b.x} y={b.y - b.h / 2} width={Math.max(b.len, 0)} height={b.h} rx={b.rx} fill={VALUES[b.v].color} />
            ))}
          {bend &&
            spans.map((sp) => <path key={sp.value} d={bentSegmentPath(bend, sp.u0, sp.u1)} fill={VALUES[sp.value].color} />)}
          {bendP >= 1 && <SegmentPaths scene={scene} />}
        </g>

        {nameOpacity > 0 && (
          <g style={{ opacity: nameOpacity }} fontFamily={FONT_STACK}>
            {bars.map((b) => (
              <text
                key={b.v}
                data-anchor={`bar-name-${b.v}`}
                x={barX - GAP}
                y={b.y}
                dy="0.35em"
                textAnchor="end"
                fontSize={NAME_FS * f}
                fontWeight={600}
                fill={VALUES[b.v].color}
              >
                {VALUES[b.v].name}
              </text>
            ))}
          </g>
        )}
        {numberOpacity > 0 && (
          <g style={{ opacity: numberOpacity }} fontFamily={FONT_STACK}>
            {bars.map((b) => (
              <text key={b.v} x={barX + Math.max(0, shares ? shares[b.v] : p[b.v]) * track * barGrow + GAP} y={b.y} dy="0.35em" fontSize={PERCENT_FS * f} fill={DONUT_MUTED}>
                {percentText(p[b.v])}
              </text>
            ))}
            <text data-anchor="bar-subcaption" x={cx} y={rowY(3) + h0 / 2 + 14 * f} textAnchor="middle" fontSize={12 * f} fill={NEUTRAL.inkFaint}>
              {BAR_SUBCAPTION}
            </text>
          </g>
        )}

      </svg>
    );
    // The slot stays mounted for the whole morph so the stage icon can fly into
    // the hole as the labels arrive. Its own opacity is the stage's.
    hole = (
      <DonutHole cx={scene.cx} cy={scene.cy} rIn={scene.rIn}>
        <ModelMark profile={profile} size={centerMarkSize(scene.rIn)} slot />
      </DonutHole>
    );
  }

  return (
    <div ref={outer} className="flex h-full w-full flex-col">
      <div className="relative w-full" style={{ height: H }}>
        {svg}
        {hole}
      </div>
      {chrome && nameH > 0 && (
        <div className="grid shrink-0 content-start" style={{ height: nameH, opacity: labelP }}>
          <ModelName profile={profile} large size={nameFontSize(paperName(profile), W, nameH)} />
        </div>
      )}
    </div>
  );
}
