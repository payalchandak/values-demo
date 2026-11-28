import { useRef, useState } from "react";
import Donut, { DOMINANT_BAND, DominantValue, DonutHole, SegmentPaths, centerMarkSize, dominantValue, donutScene, measureText, percentText, useBox, useFontEpoch } from "../../components/Donut";
import ProviderIcon from "../../components/ProviderIcon";
import { NEUTRAL, VALUES, VALUE_ORDER } from "../../design";
import type { Profile } from "../../study/types";
import { GALLERY_STARTS, GALLERY_TIMING, easeInOut, itemIn, ramp } from "./beats";
import { HERO_CHROME } from "./IndividualModels";
import { modelLogo } from "./icons";
import { assertIndividualPhysicians } from "./profiles";
import { EndingHeader, ModelMark, ModelName } from "./shared";

export const CLOSING_QUESTION = "When one model gives advice at scale, whose priorities does it repeat?";
export const MODELS_CAPTION = "Models";
export const PHYSICIANS_CAPTION = "Doctors";

/**
 * TODO: the final paper URL must be supplied by the author. This is the
 * project repository for now; do not replace it with a guessed URL.
 */
export const PAPER_URL = "https://github.com/payalchandak/value-prism";

/* -------------------------------------------------------------------------- */
/*  Layout                                                                    */
/* -------------------------------------------------------------------------- */

const MAX_D = 150;
/** Compact donuts are never smaller than this. */
const MIN_D = 56;
/** Layouts whose donuts reach this size are preferred over tighter ones. */
const READABLE_D = 84;
const MIN_GAP = 8;
const MAX_GAP = 28;
const SECTION_H = 16;
const CAP_FS = 11;
const CAP_LH = 13;
const ICON = 20;
const GAP_LABEL = 16;
const ROW_GAP = 14;
/** Inset of each column from the frame edge. */
const PAD_X = 4;
/** Width reserved for the rule and the air on either side of it. */
const DIVIDER_GUTTER = 48;

const modelBelow = (capLines: number) => 6 + ICON + 4 + capLines * CAP_LH;
const physicianBelow = (capLines: number) => 4 + capLines * CAP_LH;

export interface Placed {
  profile: Profile;
  /** Top-left of the donut. */
  x: number;
  y: number;
  /** Width of the caption column around the donut. */
  colW: number;
  caption: string;
}

export interface ColumnLabel {
  x: number;
  y: number;
  width: number;
}

export interface GalleryLayout {
  D: number;
  dividerX: number;
  dividerTop: number;
  dividerH: number;
  modelsLabel: ColumnLabel;
  physiciansLabel: ColumnLabel;
  models: Placed[];
  physicians: Placed[];
}

const dominantCaption = (p: Profile) => {
  const v = dominantValue(p.priorities);
  return `${VALUES[v].name} ${percentText(p.priorities[v])}`;
};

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
  const leftX = PAD_X;
  const rightX = PAD_X + colW + gutter;
  const belowM = modelBelow(2);
  const belowP = physicianBelow(2);

  const candidates: Wrap[] = [];
  for (const mRows of [1, 2, 3]) {
    for (const pRows of [1, 2, 3, 4]) {
      if (models.length === 0 || physicians.length === 0) continue;
      const mCols = Math.ceil(models.length / mRows);
      const pCols = Math.ceil(physicians.length / pRows);
      if (Math.ceil(models.length / mCols) !== mRows || Math.ceil(physicians.length / pCols) !== pRows) continue;
      const wfit = (cols: number) => (colW - (cols - 1) * MIN_GAP) / cols;
      const extra = (lines: number, below: number) => lines * below + (lines - 1) * ROW_GAP;
      const chrome = SECTION_H + GAP_LABEL;
      const room = H - chrome;
      const Dh =
        mRows === pRows
          ? (room - extra(mRows, Math.max(belowM, belowP))) / mRows
          : Math.min((room - extra(mRows, belowM)) / mRows, (room - extra(pRows, belowP)) / pRows);
      const D = Math.min(MAX_D, wfit(mCols), wfit(pCols), Dh);
      candidates.push({ D, mRows, pRows, mCols, pCols });
    }
  }
  const readable = candidates.filter((c) => c.D >= READABLE_D);
  const pool = readable.length > 0 ? readable : candidates;
  const heightOf = (c: Wrap) => Math.max(c.mRows, c.pRows);
  const best = pool.reduce((a, b) => {
    // Once the rings are large enough, keep both columns short so they read as a pair.
    if (readable.length > 0 && heightOf(a) !== heightOf(b)) return heightOf(a) < heightOf(b) ? a : b;
    if (a.D !== b.D) return a.D > b.D ? a : b;
    if (heightOf(a) !== heightOf(b)) return heightOf(a) < heightOf(b) ? a : b;
    return a.mRows + a.pRows <= b.mRows + b.pRows ? a : b;
  });
  const D = Math.max(Math.min(best.D, MAX_D), MIN_D);

  const gapFor = (cols: number) => (cols > 1 ? Math.min(Math.max((colW - cols * D) / (cols - 1), MIN_GAP), MAX_GAP) : 0);
  const capLinesFor = (items: readonly Profile[], cols: number) => {
    const itemW = Math.max(1, D + gapFor(cols) - 4);
    return Math.min(2, Math.max(1, ...items.map((p) => Math.ceil(measureText(dominantCaption(p), CAP_FS, 400) / itemW))));
  };
  const mPitch = D + modelBelow(capLinesFor(models, best.mCols)) + ROW_GAP;
  const pPitch = D + physicianBelow(capLinesFor(physicians, best.pCols)) + ROW_GAP;
  // Matching row counts share a pitch so rings line up across the rule.
  const pitch = best.mRows === best.pRows ? Math.max(mPitch, pPitch) : 0;
  const mUsed = pitch || mPitch;
  const pUsed = pitch || pPitch;
  const stack = (lines: number, rowPitch: number) => lines * rowPitch - ROW_GAP;
  const contentH = SECTION_H + GAP_LABEL + Math.max(stack(best.mRows, mUsed), stack(best.pRows, pUsed));
  const top = Math.max(0, (H - contentH) / 2);
  const rowY = top + SECTION_H + GAP_LABEL;

  const place = (items: readonly Profile[], cols: number, originX: number, rowPitch: number): Placed[] => {
    const gap = gapFor(cols);
    return chunk(items, cols).flatMap((line, li) => {
      const lineW = line.length * D + (line.length - 1) * gap;
      const start = originX + (colW - lineW) / 2;
      return line.map((profile, k) => ({
        profile,
        x: start + k * (D + gap),
        y: rowY + li * rowPitch,
        colW: D + gap - 4,
        caption: dominantCaption(profile),
      }));
    });
  };

  return {
    D,
    dividerX: leftX + colW + gutter / 2,
    dividerTop: top,
    dividerH: contentH,
    modelsLabel: { x: leftX, y: top, width: colW },
    physiciansLabel: { x: rightX, y: top, width: colW },
    models: place(models, best.mCols, leftX, mUsed),
    physicians: place(physicians, best.pCols, rightX, pUsed),
  };
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                 */
/* -------------------------------------------------------------------------- */

const buttonBase =
  "inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold transition active:scale-[0.98]";

export default function ModelsAndPhysicians({
  models,
  heldKeys,
  physicians,
  elapsedMs,
  onReplay,
  showHeader = true,
}: {
  /** Restart the whole demo (the player's `ctx.restart`). */
  onReplay: () => void;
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

  useFontEpoch();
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

  const layout = W > 0 && H > 0 ? layoutGallery(W, H, models, physicians) : null;

  // The held hero donut's frame: the same one the previous chapter measured. Its leading value fades
  // in place; its ring then shrinks and flies to its slot.
  let flier = null;
  if (layout && !landed && H > 0) {
    // Each held donut sits in the same column the previous chapter drew it in.
    const cellW = W / held.length;
    const heroH = Math.max(H - HERO_CHROME - DOMINANT_BAND, 0);
    flier = held.map(({ model, index }, k) => {
      const scene = donutScene({ from: model.priorities, to: model.priorities, t: 0, mode: "hero", width: cellW, height: heroH });
      const slot = layout.models[index];
      const left = k * cellW;
      const scale = lerp(1, layout.D / 2 / scene.R, fly);
      const dx = lerp(0, slot.x + layout.D / 2 - (left + scene.cx), fly);
      const dy = lerp(0, slot.y + layout.D / 2 - scene.cy, fly);
      // One svg per donut, so the ring is drawn at exactly the coordinates the hero uses.
      return (
        <div key={model.key} className="absolute top-0" style={{ left, width: cellW, height: H }}>
          <svg aria-hidden="true" className="absolute left-0 top-0 block overflow-visible" width={cellW} height={H} viewBox={`0 0 ${cellW} ${H}`}>
            <g transform={`translate(${scene.cx + dx} ${scene.cy + dy}) scale(${scale}) translate(${-scene.cx} ${-scene.cy})`}>
              <SegmentPaths scene={scene} />
            </g>
          </svg>
          <DonutHole cx={scene.cx} cy={scene.cy} rIn={scene.rIn} opacity={labelFade}>
            <ModelMark profile={model} size={centerMarkSize(scene.rIn)} />
          </DonutHole>
          <div className="absolute inset-x-0" style={{ top: heroH, height: DOMINANT_BAND, opacity: labelFade }}>
            <DominantValue priorities={model.priorities} />
          </div>
          <div className="absolute inset-x-0 bottom-0 grid place-items-center" style={{ height: HERO_CHROME, opacity: labelFade }}>
            <ModelName profile={model} large />
          </div>
        </div>
      );
    });
  }

  const shown = hovered && q < 0.5 ? [...(layout?.models ?? []), ...(layout?.physicians ?? [])].find((it) => it.profile.key === hovered) : undefined;

  /** The held model's donut is whole the moment it lands (`donutOpacity`); its icon, name and caption fade in with `opacity`. */
  const item = (it: Placed, opacity: number, isModel: boolean, donutOpacity = opacity) => {
    const { profile } = it;
    const logo = isModel ? modelLogo(profile) : null;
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
          <Donut from={profile.priorities} to={profile.priorities} t={0} mode="compact" size={layout!.D} />
        </div>
        {logo && (
          <div className="mt-1.5 flex items-center gap-1.5" style={{ opacity }}>
            <ProviderIcon src={logo.src} alt={logo.alt} size={ICON} />
            <span className="whitespace-nowrap text-xs font-semibold text-[#1B2433]">{profile.displayName}</span>
          </div>
        )}
        <span className="mt-1 text-balance text-center text-[11px] leading-[13px] text-gray-500" style={{ opacity }}>
          {it.caption}
        </span>
      </div>
    );
  };

  return (
    <div className="flex h-full w-full flex-col">
      {showHeader && <EndingHeader label="Models and physicians" />}

      <div ref={body} className="relative min-h-0 flex-1">
        {layout && (
          <div className="absolute inset-0" style={{ opacity: rowsOpacity }} aria-hidden={q > 0.5}>
            <h2
              className="absolute text-center font-mono text-[11px] uppercase leading-4 tracking-widest text-gray-400"
              style={{
                left: layout.modelsLabel.x,
                top: layout.modelsLabel.y,
                width: layout.modelsLabel.width,
                opacity: ramp(e, T.flyMs, T.captionFadeMs),
              }}
            >
              {MODELS_CAPTION}
            </h2>
            <div
              aria-hidden
              className="absolute w-px"
              style={{
                left: layout.dividerX,
                top: layout.dividerTop,
                height: layout.dividerH,
                background: NEUTRAL.axis,
                opacity: ramp(e, GALLERY_STARTS.physicians, T.captionFadeMs),
              }}
            />
            <h2
              className="absolute text-center font-mono text-[11px] uppercase leading-4 tracking-widest text-gray-400"
              style={{
                left: layout.physiciansLabel.x,
                top: layout.physiciansLabel.y,
                width: layout.physiciansLabel.width,
                opacity: ramp(e, GALLERY_STARTS.physicians, T.captionFadeMs),
              }}
            >
              {PHYSICIANS_CAPTION}
            </h2>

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
          className="absolute inset-0 flex flex-col items-center justify-center gap-9 px-4 text-center"
          style={{
            opacity: q,
            transform: `translateY(${(1 - q) * 10}px)`,
            visibility: q > 0 ? "visible" : "hidden",
            pointerEvents: q > 0.9 ? "auto" : "none",
          }}
        >
          <p className="max-w-3xl text-balance text-3xl font-semibold leading-tight tracking-tight text-[#1B2433] sm:text-4xl md:text-5xl">
            {CLOSING_QUESTION}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              data-playback-ui
              href={PAPER_URL}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={q > 0.9 ? 0 : -1}
              className={`${buttonBase} bg-[#1B2433] text-white hover:bg-[#2b374d]`}
            >
              Read the paper
              <span aria-hidden="true">↗</span>
            </a>
            <button
              data-playback-ui
              type="button"
              tabIndex={q > 0.9 ? 0 : -1}
              onMouseDown={(ev) => ev.preventDefault()} // keep focus off the button so Space stays global
              onClick={onReplay}
              className={`${buttonBase} border border-line bg-white text-[#1B2433] hover:bg-gray-50`}
            >
              <span aria-hidden="true">↺</span>
              Replay
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
