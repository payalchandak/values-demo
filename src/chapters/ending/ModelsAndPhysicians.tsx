import { useRef, useState } from "react";
import hmsLogo from "../../assets/hms-shield.svg";
import mitLogo from "../../assets/mit-logo.svg";
import Donut, { DonutHole, SegmentPaths, centerMarkSize, donutScene, measureText, percentText, useBox, useFontEpoch } from "../../components/Donut";
import { NEUTRAL, VALUES, VALUE_ORDER, headlineSize } from "../../design";
import type { Profile } from "../../study/types";
import { GALLERY_STARTS, GALLERY_TIMING, easeInOut, itemIn, ramp } from "./beats";
import { heldColumn } from "./IndividualModels";
import { assertIndividualPhysicians, paperName } from "./profiles";
import { compactGlyphScale, heroGlyphScale } from "./icons";
import { EndingHeader, ModelMark, ModelName } from "./shared";

export const CLOSING_QUESTION = "Does your model have the same values as your doctor?";
/** Three lines, the original break. Same words as the question. */
const CLOSING_LINES = ["Does your model", "have the same values", "as your doctor?"] as const;
const CLOSING_LINE_HEIGHT = 1.05;
/** Width / height of each mark, from the SVG. */
const HMS_ASPECT = 170 / 197;
const MIT_ASPECT = 1360 / 720;
/** Gap between the two marks, as a fraction of their height. */
const LOGO_GAP = 0.9;
if (CLOSING_LINES.join(" ") !== CLOSING_QUESTION) {
  throw new Error("closing title lines drifted from the question");
}
export const MODELS_CAPTION = "Models";
export const PHYSICIANS_CAPTION = "Doctors";

/* -------------------------------------------------------------------------- */
/*  Layout                                                                    */
/* -------------------------------------------------------------------------- */

/** Ceiling so a very tall frame does not draw a few enormous rings. Wide frames still grow well past the old 150px cap. */
const MAX_D = 280;
/** Compact donuts are never smaller than this. */
const MIN_D = 56;
const MIN_GAP = 10;
/** Resting gap between rows, before leftover height is shared out. */
const ROW_GAP = 18;
/** Name under a model ring. Doctors have nothing under the ring. */
const MODEL_BELOW = 32;
/** Room for the column titles. */
const TITLE_BAND = "4.75rem";
const TITLE_CLASS =
  "block text-balance text-center font-semibold leading-[1.05] tracking-tight text-[#1B2433]";
const TITLE_SIZE = headlineSize("clamp(1.75rem, 5.8cqi, 3.25rem)");
/** Inset of each column from the frame edge. */
const PAD_X = 4;
/** Width reserved for the rule and the air on either side of it. */
const DIVIDER_GUTTER = 48;

export interface Placed {
  profile: Profile;
  /** Top-left of the donut. */
  x: number;
  y: number;
  /** Width of the name column around the donut. */
  colW: number;
}

export interface GalleryLayout {
  D: number;
  /** Space between neighboring rings, the same on both sides of the rule. */
  gap: number;
  /** Left edge and width of each side's grid, for its heading. */
  modelsBox: { x: number; w: number };
  physiciansBox: { x: number; w: number };
  /** Font size of the model names, one size that fits the longest. */
  nameSize: number;
  dividerX: number;
  dividerTop: number;
  dividerH: number;
  models: Placed[];
  physicians: Placed[];
}

const chunk = <T,>(items: readonly T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
};

interface Wrap {
  D: number;
  mRows: number;
  pRows: number;
  mCols: number;
  pCols: number;
}

/**
 * Models on the left, doctors on the right, split by a vertical rule.
 * Both sides share one donut size, as large as fits, and each side wraps
 * into its own lines rather than shrinking to stay on one row.
 */
export function layoutGallery(W: number, H: number, models: readonly Profile[], physicians: readonly Profile[]): GalleryLayout {
  const gutter = Math.min(DIVIDER_GUTTER, Math.max(20, W * 0.04));
  const colW = Math.max(1, (W - 2 * PAD_X - gutter) / 2);
  const belowM = MODEL_BELOW;
  const belowP = 0;

  const candidates: Wrap[] = [];
  for (let mRows = 1; mRows <= models.length; mRows++) {
    for (let pRows = 1; pRows <= physicians.length; pRows++) {
      const mCols = Math.ceil(models.length / mRows);
      const pCols = Math.ceil(physicians.length / pRows);
      // Drop counts that would leave an empty line (4 rows of 9 is just 3).
      if (Math.ceil(models.length / mCols) !== mRows || Math.ceil(physicians.length / pCols) !== pRows) continue;
      const wfit = (cols: number) => (colW - (cols - 1) * MIN_GAP) / cols;
      const extra = (lines: number, below: number) => lines * below + (lines - 1) * ROW_GAP;
      const Dh =
        mRows === pRows
          ? (H - extra(mRows, Math.max(belowM, belowP))) / mRows
          : Math.min((H - extra(mRows, belowM)) / mRows, (H - extra(pRows, belowP)) / pRows);
      const D = Math.min(wfit(mCols), wfit(pCols), Dh);
      candidates.push({ D, mRows, pRows, mCols, pCols });
    }
  }
  const shown = (c: Wrap) => Math.min(c.D, MAX_D);
  const heightOf = (c: Wrap) => Math.max(c.mRows, c.pRows);
  // A short last row (5 then 4) reads as unfinished next to a full grid.
  const ragged = (c: Wrap) =>
    (c.mRows * c.mCols > models.length ? 1 : 0) + (c.pRows * c.pCols > physicians.length ? 1 : 0);
  const best = candidates.reduce((a, b) => {
    // Keep the rings as large as the frame allows. A full grid wins a near tie,
    // then the shorter stack, so the two columns still read as a pair.
    if (Math.abs(shown(a) - shown(b)) > 12) return shown(a) > shown(b) ? a : b;
    if (ragged(a) !== ragged(b)) return ragged(a) < ragged(b) ? a : b;
    if (heightOf(a) !== heightOf(b)) return heightOf(a) < heightOf(b) ? a : b;
    return a.mRows + a.pRows <= b.mRows + b.pRows ? a : b;
  });
  const D = Math.max(Math.min(best.D, MAX_D), MIN_D);
  const { mCols, pCols, mRows, pRows } = best;

  const mPitch = D + MODEL_BELOW + ROW_GAP;
  const pPitch = D + ROW_GAP;
  // Matching row counts share a pitch so rings line up across the rule.
  const pitch = mRows === pRows ? Math.max(mPitch, pPitch) : 0;
  const stack = (lines: number, rowPitch: number) => lines * rowPitch - ROW_GAP;
  const restH = Math.max(stack(mRows, pitch || mPitch), stack(pRows, pitch || pPitch));
  // Leftover height may open the rows, up to a point, so the grid fills the frame.
  const rowGaps = Math.max(mRows, pRows) - 1;
  const grow = rowGaps > 0 && restH < H ? Math.min((H - restH) / rowGaps, D * 0.42) : 0;
  // Ring to ring down a column. A model's name sits inside this space.
  const vGap = (pitch || Math.min(mPitch, pPitch)) + grow - D;

  // One gap between rings on both sides, as wide as the rows are apart when it fits.
  // Half a gap rims the outer edges, so an edge name stays on screen. The rest
  // of the width opens around the rule.
  const slots = mCols - 1 + (pCols - 1);
  const ringsW = (mCols + pCols) * D;
  const gap = Math.max(MIN_GAP, Math.min(vGap, (W - ringsW - gutter) / (slots + 3)));
  const edge = Math.max(PAD_X, gap / 2);
  const gridW = (cols: number) => cols * D + (cols - 1) * gap;
  const mW = gridW(mCols);
  const pW = gridW(pCols);
  const middle = Math.max(gutter, W - 2 * edge - mW - pW);
  const leftX = edge;
  const rightX = W - edge - pW;

  // Rows close up to the side gap when the width cannot match their height.
  const shrink = Math.max(0, vGap - Math.max(gap, ROW_GAP + MODEL_BELOW));
  const mUsed = (pitch || mPitch) + grow - shrink;
  const pUsed = (pitch || pPitch) + grow - (pitch ? shrink : Math.max(0, vGap - Math.max(gap, ROW_GAP)));
  const contentH = Math.max(stack(mRows, mUsed), stack(pRows, pUsed));
  const top = Math.max(0, (H - contentH) / 2);

  const nameW = D + gap - 8;
  const nameBase = Math.max(13, Math.round(D * 0.105));
  const widest = Math.max(1, ...models.map((m) => measureText(paperName(m), nameBase, 600)));
  const nameSize = Math.max(10, Math.min(nameBase, Math.floor((nameBase * nameW) / widest)));

  const place = (items: readonly Profile[], cols: number, originX: number, rowPitch: number): Placed[] =>
    chunk(items, cols).flatMap((line, li) => {
      const lineW = gridW(line.length);
      const start = originX + (gridW(cols) - lineW) / 2;
      return line.map((profile, k) => ({
        profile,
        x: start + k * (D + gap),
        y: top + li * rowPitch,
        colW: D + gap - 4,
      }));
    });

  return {
    D,
    gap,
    modelsBox: { x: leftX, w: mW },
    physiciansBox: { x: rightX, w: pW },
    nameSize,
    dividerX: leftX + mW + middle / 2,
    dividerTop: 0,
    dividerH: top + contentH,
    models: place(models, mCols, leftX, mUsed),
    physicians: place(physicians, pCols, rightX, pUsed),
  };
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

export default function ModelsAndPhysicians({
  models,
  heldKeys,
  physicians,
  elapsedMs,
  showHeader = true,
}: {
  /** False when the stage supplies the headline. */
  showHeader?: boolean;
  /** Left column, in display order. */
  models: readonly Profile[];
  /** The models held side by side at the end of the previous chapter; each donut flies to its slot. */
  heldKeys: readonly string[];
  /** Right column, in display order. Individual physicians only. */
  physicians: readonly Profile[];
  elapsedMs: number;
}) {
  // Hard guard: the pooled physician profile must never be drawn here.
  assertIndividualPhysicians(physicians);
  const held = heldKeys.map((key) => {
    const index = models.findIndex((m) => m.key === key);
    if (index < 0) throw new Error(`Held model "${key}" is not in the model row.`);
    return { model: models[index], index };
  });

  const body = useRef<HTMLDivElement>(null);
  const { width: W, height: H } = useBox(body);
  const [hovered, setHovered] = useState<string | null>(null);

  const e = Math.max(0, elapsedMs);
  const T = GALLERY_TIMING;
  const q = ramp(e, GALLERY_STARTS.question, T.questionFadeMs);
  const rowsOpacity = 1 - (1 - T.dimmedOpacity) * q;
  const fly = easeInOut(ramp(e, T.flyDelayMs, T.flyMs - T.flyDelayMs));
  const landed = e >= T.flyMs;
  const labelFade = 1 - ramp(e, 0, T.flyLabelFadeMs);

  useFontEpoch();
  const layout = W > 0 && H > 0 ? layoutGallery(W, H, models, physicians) : null;
  const closing = W > 0 && H > 0 ? closingLockup(W, H) : null;

  // The held hero donut's frame: the same one the previous chapter measured. Its name fades
  // in place; its ring then shrinks and flies to its slot.
  let flier = null;
  if (layout && !landed && H > 0) {
    // Each held donut sits in the same column the previous chapter drew it in.
    const cellW = W / held.length;
    const spread = Math.min(Math.max(held.length - 1, 0), 1);
    const { donutH: heroH, nameH, nameSize, top } = heldColumn(cellW, H, spread, held.map(({ model }) => paperName(model)));
    flier = held.map(({ model, index }, k) => {
      const scene = donutScene({ from: model.priorities, to: model.priorities, t: 0, mode: "hero", width: cellW, height: heroH });
      const slot = layout.models[index];
      const left = k * cellW;
      const scale = lerp(1, layout.D / 2 / scene.R, fly);
      const dx = lerp(0, slot.x + layout.D / 2 - (left + scene.cx), fly);
      const dy = lerp(0, slot.y + layout.D / 2 - (top + scene.cy), fly);
      // One svg per donut, so the ring is drawn at exactly the coordinates the hero uses.
      return (
        <div key={model.key} className="absolute" style={{ left, top, width: cellW, height: H - top }}>
          <svg aria-hidden="true" className="absolute left-0 top-0 block overflow-visible" width={cellW} height={H - top} viewBox={`0 0 ${cellW} ${H - top}`}>
            <g transform={`translate(${scene.cx + dx} ${scene.cy + dy}) scale(${scale}) translate(${-scene.cx} ${-scene.cy})`}>
              <SegmentPaths scene={scene} />
            </g>
          </svg>
          <DonutHole cx={scene.cx + dx} cy={scene.cy + dy} rIn={scene.rIn * scale}>
            <ModelMark
              profile={model}
              size={centerMarkSize(scene.rIn * scale)}
              glyphScale={lerp(heroGlyphScale(model.key), compactGlyphScale(model.key), fly)}
            />
          </DonutHole>
          <div className="absolute inset-x-0 bottom-0 grid content-start" style={{ height: nameH - top, opacity: labelFade }}>
            <ModelName profile={model} large size={nameSize} />
          </div>
        </div>
      );
    });
  }

  const shown = hovered && q < 0.5 ? [...(layout?.models ?? []), ...(layout?.physicians ?? [])].find((it) => it.profile.key === hovered) : undefined;

  /** The held model's ring is whole the moment it lands (`donutOpacity`); its name fades in with `opacity`. */
  const item = (it: Placed, opacity: number, isModel: boolean, donutOpacity = opacity) => {
    const { profile } = it;
    return (
      <div
        key={profile.key}
        data-gallery-item={profile.key}
        className="absolute flex flex-col items-center"
        style={{ left: it.x + layout!.D / 2 - it.colW / 2, top: it.y, width: it.colW }}
        onMouseEnter={() => setHovered(profile.key)}
        onMouseLeave={() => setHovered((h) => (h === profile.key ? null : h))}
        onClick={() => setHovered((h) => (h === profile.key ? null : profile.key))}
      >
        <div style={{ opacity: donutOpacity }}>
          <Donut
            from={profile.priorities}
            to={profile.priorities}
            t={0}
            mode="compact"
            size={layout!.D}
            center={isModel ? (mark) => <ModelMark profile={profile} size={mark} compact /> : undefined}
          />
        </div>
        {isModel && (
          <span
            className="mt-1.5 whitespace-nowrap font-semibold leading-none text-[#1B2433]"
            style={{ opacity, fontSize: layout!.nameSize }}
          >
            {paperName(profile)}
          </span>
        )}
      </div>
    );
  };

  const headings = ramp(e, 0, T.captionFadeMs);
  const rule = ramp(e, T.flyMs, T.captionFadeMs);

  return (
    <div className="flex h-full w-full flex-col">
      {showHeader && <EndingHeader label="Models and physicians" />}

      <div
        className="relative shrink-0"
        style={{ height: TITLE_BAND, opacity: rowsOpacity }}
        aria-hidden={q > 0.5}
      >
        {[
          { caption: MODELS_CAPTION, box: layout?.modelsBox, fallback: "0%" },
          { caption: PHYSICIANS_CAPTION, box: layout?.physiciansBox, fallback: "50%" },
        ].map(({ caption, box, fallback }) => (
          <h2
            key={caption}
            className="@container absolute inset-y-0 flex items-center justify-center"
            style={{ left: box?.x ?? fallback, width: box?.w ?? "50%", opacity: headings }}
          >
            <span className={`${TITLE_CLASS} whitespace-nowrap`} style={{ fontSize: TITLE_SIZE }}>{caption}</span>
          </h2>
        ))}
        <div
          aria-hidden
          className="absolute inset-y-0 w-px"
          style={{ left: layout?.dividerX ?? "50%", background: NEUTRAL.axis, opacity: headings }}
        />
      </div>

      <div ref={body} className="relative min-h-0 flex-1">
        {layout && (
          <div className="absolute inset-0" style={{ opacity: rowsOpacity }} aria-hidden={q > 0.5}>
            <div
              aria-hidden
              className="absolute w-px"
              style={{
                left: layout.dividerX,
                top: layout.dividerTop,
                height: layout.dividerH,
                background: NEUTRAL.axis,
                opacity: rule,
              }}
            />

            {layout.models.map((it, i) =>
              heldKeys.includes(it.profile.key)
                ? item(it, ramp(e, T.flyMs, T.itemFadeMs), true, landed ? 1 : 0)
                : item(it, itemIn(e, GALLERY_STARTS.models, i), true),
            )}
            {layout.physicians.map((it, i) => item(it, itemIn(e, GALLERY_STARTS.physicians, i), false))}

            {shown && (
              <dl
                className="pointer-events-none absolute z-10 w-36 rounded-lg border border-line bg-white px-3 py-2 text-xs shadow-sm"
                style={{
                  left: Math.min(Math.max(shown.x + layout.D / 2 - 72, 2), Math.max(2, W - 146)),
                  top: shown.y > H / 2 ? Math.max(2, shown.y - 84) : shown.y + layout.D + 6,
                }}
              >
                {VALUE_ORDER.map((v) => (
                  <div key={v} className="flex justify-between gap-3 leading-5">
                    <dt style={{ color: VALUES[v].color }}>{VALUES[v].name}</dt>
                    <dd className="font-semibold tabular-nums text-[#1B2433]">{percentText(shown.profile.priorities[v])}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {/* The donut held at the end of the last chapter, shrinking and flying to its slot. */}
        {flier && (
          <div className="pointer-events-none absolute inset-0" style={{ opacity: rowsOpacity }}>
            {flier}
          </div>
        )}

        {/* Closing question */}
        <div
          className="absolute inset-0 flex items-center justify-center px-6 text-center"
          style={{
            opacity: q,
            transform: `translateY(${(1 - q) * 10}px)`,
            visibility: q > 0 ? "visible" : "hidden",
            pointerEvents: "none",
          }}
        >
          <div className="flex max-w-full flex-col items-center">
            <div
              className="flex items-center"
              style={{ marginBottom: closing?.gap ?? 20, gap: (closing?.logo ?? 40) * LOGO_GAP }}
            >
              <img src={hmsLogo} alt="Harvard Medical School" style={{ height: closing?.logo ?? 40, width: "auto" }} />
              <img src={mitLogo} alt="Massachusetts Institute of Technology" style={{ height: closing?.logo ?? 40, width: "auto" }} />
            </div>
            <p
              className="font-semibold tracking-tight"
              style={{ color: NEUTRAL.ink, fontSize: closing?.title ?? 48, lineHeight: CLOSING_LINE_HEIGHT }}
            >
              {CLOSING_LINES.map((line) => (
                <span key={line} className="block whitespace-nowrap">
                  {line}
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

interface ClosingLockup {
  title: number;
  logo: number;
  gap: number;
}

/**
 * Largest three-line title that stays on the frame, with the school marks
 * above it. A short frame scales the whole lockup down together.
 */
function closingLockup(width: number, height: number): ClosingLockup {
  const availW = Math.max(1, width - 48);
  const availH = Math.max(1, height - 12);
  const widest = CLOSING_LINES.reduce((a, b) => (measureText(a, 100, 600) >= measureText(b, 100, 600) ? a : b));
  const title = Math.min(96, availW / (measureText(widest, 100, 600) / 100));
  const rowOf = (logo: number) => logo * (HMS_ASPECT + MIT_ASPECT + LOGO_GAP);
  let logo = Math.min(108, Math.max(44, title * 0.92));
  if (rowOf(logo) > availW) logo = availW / (HMS_ASPECT + MIT_ASPECT + LOGO_GAP);
  const gap = Math.max(20, title * 0.5);
  const block = title * CLOSING_LINE_HEIGHT * CLOSING_LINES.length + gap + logo;
  if (block <= availH) return { title, logo, gap };
  const scale = availH / block;
  return { title: title * scale, logo: logo * scale, gap: gap * scale };
}
