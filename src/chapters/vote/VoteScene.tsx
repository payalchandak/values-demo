import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { clamp01 } from "../../components/Donut";
import { VALUE_ORDER } from "../../design";
import Morph, { restingRowYs } from "../../stage/Morph";
import { MORPH_HANDOFF_MS } from "../../stage/morphBeats";
import type { Profile, Tag, Value } from "../../study/types";
import { beatStart } from "../../types";
import { heroSplit } from "../ending/IndividualModels";
import { easeInOut } from "../ending/shared";
import CasesScene, { CARDS, PAD_EM, pileWidthPx } from "../cases/CasesScene";
import {
  LAND_MS,
  SETTLE_MS,
  SHRINK_MS,
  SKIP_START,
  VOTE_FLY_MS,
  casesBeats,
  isFast,
  landAt,
  valueLandAt,
  valueVoteAt,
} from "../cases/beats";
import { castsVote, SHOWN_BAR, votesOf } from "../cases/votes";
import { RelationPill } from "../opening/OpeningScene";

const SHRINK_AT = beatStart(casesBeats, "shrink");
const SETTLE_AT = beatStart(casesBeats, "settle");

/** Room left above the pile for its paper edges, and between the pile and the value names, in px. */
const TOP_GAP = 8;
const BOTTOM_GAP = 12;
const NAMES_GAP = 22;
/** Side by side: the bars keep this share of the width, within these limits. */
const BARS_SHARE = 0.36;
const BARS_MIN = 360;
const BARS_MAX = 640;
/** The card stays inside this much of the scene, so it does not tower over the title and the bars. */
const CARD_HEIGHT_SHARE = 0.78;
/** How far past the card a judgment travels before it bends toward its bar, in px. */
const EXIT_PX = 36;
const COLUMN_GAP = 24;
const EDGE = 16;
/** Below this card scale, side by side wastes the card: the pile goes above the bars instead. */
const MIN_SIDE_SCALE = 0.6;
/** Paper edges above the top card, in em. Ten edges, each a fifth of an em. */
const STACK_EM = 2;
/** The pile lifts this far as it leaves, in px. */
const LEAVE_PX = 24;

const ramp = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/**
 * One case's vote for each value. Summed over the cases it ranks the values
 * much as the regression does.
 */
const VOTES: Record<Value, number>[] = CARDS.map((card) => votesOf(card));
const TOTAL = Object.fromEntries(
  VALUE_ORDER.map((v) => [v, VOTES.reduce((sum, c) => sum + c[v], 0)]),
) as Record<Value, number>;
const TOP_TOTAL = Math.max(1e-6, ...VALUE_ORDER.map((v) => TOTAL[v]));
/** Where every bar rests before a vote moves it, as a share of the track. */
const BAR_REST = 0.25;
/** How far the signed tally of all fifty cases may pull a bar off that rest, as a share of the track. */
const REGRESSION_ROOM = 0.15;

interface Box {
  left: number;
  top: number;
  w: number;
  h: number;
}

interface Layout {
  /** This scene's own size: the scene zone, widened to the viewport. */
  root: { w: number; h: number };
  /** The scene zone the next chapter draws in, relative to this scene's box. */
  zone: Box;
  /** The stage, relative to this scene's box. The pile is drawn in it, as the cases chapter drew it. */
  stage: Box;
  /** The pile's card, in stage coordinates, before any transform. Height is the content, not the stretch. */
  card: Box;
  /** The pile's font size, in px. The paper stack above the card is sized from it. */
  font: number;
  /**
   * The opening column and the settled card, measured once per stage size.
   * The zoom lerps between these instead of chasing the card while it narrows.
   */
  intro: { startW: number; startH: number; endW: number; endH: number };
  /** Left end and vertical centre of each bar, relative to this scene's box. */
  bars: Record<Value, { x: number; cy: number }>;
  /** Top of the value names. */
  namesTop: number;
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
function sameLayout(a: Layout | null, b: Layout): boolean {
  if (!a) return false;
  const boxes = (x: Box, y: Box) => near(x.left, y.left) && near(x.top, y.top) && near(x.w, y.w) && near(x.h, y.h);
  return (
    near(a.root.w, b.root.w) &&
    near(a.root.h, b.root.h) &&
    boxes(a.zone, b.zone) &&
    boxes(a.stage, b.stage) &&
    boxes(a.card, b.card) &&
    near(a.font, b.font) &&
    near(a.intro.startW, b.intro.startW) &&
    near(a.intro.startH, b.intro.startH) &&
    near(a.intro.endW, b.intro.endW) &&
    near(a.intro.endH, b.intro.endH) &&
    near(a.namesTop, b.namesTop) &&
    VALUE_ORDER.every((v) => near(a.bars[v].x, b.bars[v].x) && near(a.bars[v].cy, b.bars[v].cy))
  );
}

/** Layout offset of `el` inside `ancestor`, ignoring transforms. */
function offsetWithin(el: HTMLElement, ancestor: HTMLElement): { left: number; top: number } {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return { left, top };
}

interface Intro {
  startW: number;
  startH: number;
  endW: number;
  endH: number;
}

/** Content height of the opening column and of the narrowed card. Cached per stage size: measuring reshapes the live card. */
function introOf(
  shell: HTMLElement,
  columnEl: HTMLElement | null,
  stageW: number,
  font: number,
  cache: { current: { key: string; intro: Intro } | null },
): Intro | null {
  if (stageW < 2 || font < 2) return cache.current?.intro ?? null;
  const key = `${Math.round(stageW)}:${Math.round(font * 10)}`;
  if (cache.current?.key === key) return cache.current.intro;
  if (!columnEl) return null;
  const prevW = shell.style.width;
  const prevPad = columnEl.style.padding;
  const startW = pileWidthPx(stageW, font, 0);
  const endW = pileWidthPx(stageW, font, 1);
  columnEl.style.padding = "0px";
  shell.style.width = `${startW}px`;
  const startH = shell.offsetHeight;
  columnEl.style.padding = `${PAD_EM * font}px`;
  shell.style.width = `${endW}px`;
  const endH = shell.offsetHeight;
  shell.style.width = prevW;
  columnEl.style.padding = prevPad;
  if (startH < 2 || endH < 2) return null;
  const intro = { startW, startH, endW, endH };
  cache.current = { key, intro };
  return intro;
}

function measure(
  root: HTMLElement,
  pileHost: HTMLElement | null,
  probe: HTMLElement | null,
  introCache: { current: { key: string; intro: Intro } | null },
): Layout | null {
  const stageEl = root.closest<HTMLElement>("[data-stage]");
  const zoneEl = root.parentElement;
  const shell = pileHost?.querySelector<HTMLElement>("[data-pile]");
  if (!stageEl || !zoneEl || !shell || !pileHost || !probe) return null;
  const box = root.getBoundingClientRect();
  const s = stageEl.getBoundingClientRect();
  const z = zoneEl.getBoundingClientRect();
  // The fill height is what makes the options tall. Measure the content without it,
  // or the next scale would chase the stretch.
  const columnEl = shell.querySelector<HTMLElement>("[data-case-column]");
  const filled = shell.style.height;
  const filledColumn = columnEl?.style.height ?? "";
  shell.style.height = "auto";
  if (columnEl) columnEl.style.height = "auto";
  const at = offsetWithin(shell, pileHost);
  const cardW = shell.offsetWidth;
  const cardH = shell.offsetHeight;
  const font = parseFloat(getComputedStyle(shell).fontSize) || 16;
  const intro = introOf(shell, columnEl, s.width, font, introCache);
  shell.style.height = filled;
  if (columnEl) columnEl.style.height = filledColumn;
  if (!intro) return null;
  const bars = {} as Layout["bars"];
  let namesTop = Infinity;
  for (const v of VALUE_ORDER) {
    const bar = probe.querySelector(`[data-anchor="bar-${v}"]`);
    const name = probe.querySelector(`[data-anchor="bar-name-${v}"]`);
    if (!bar || !name) return null;
    const r = bar.getBoundingClientRect();
    bars[v] = { x: r.left - box.left, cy: r.top + r.height / 2 - box.top };
    namesTop = Math.min(namesTop, name.getBoundingClientRect().top - box.top);
  }
  return {
    root: { w: root.clientWidth, h: root.clientHeight },
    zone: { left: z.left - box.left, top: z.top - box.top, w: z.width, h: z.height },
    stage: { left: s.left - box.left, top: s.top - box.top, w: s.width, h: s.height },
    card: { left: at.left, top: at.top, w: cardW, h: cardH },
    font,
    intro,
    bars,
    namesTop,
  };
}

interface Placement {
  /** Where the bars are drawn while the cases vote, relative to this scene's box. */
  column: Box;
  /** The pile's scale and centre once it has moved. */
  scale: number;
  centre: { x: number; y: number };
  /** Card beside the bars (wide stages), or above them. */
  side: boolean;
  /** Pile height, in layout px, so the scaled card fills its slot. The options grow into anything past the content. */
  layoutH: number;
  /** Card height on screen once it has moved. */
  visualH: number;
}

/** Scale `s` fills `slotH` after the paper edges, then leftover height is given to the pile so the options grow. */
function fillSlot(card: Box, edge: number, scale: number, slotTop: number, slotH: number): { layoutH: number; visualH: number; top: number } {
  const top = slotTop + edge * scale;
  const used = (edge + card.h) * scale;
  const leftover = Math.max(0, slotH - used);
  const layoutH = card.h + leftover / scale;
  return { layoutH, visualH: layoutH * scale, top };
}

/**
 * The minimized case and the two options sit beside the bars on a wide viewport.
 * The bars keep a real share of the width, and the card scales only enough to
 * fit that row. It does not grow to fill the scene: that made the case dwarf
 * the title and the bars. On a narrow viewport the card takes the width and
 * the bars keep a short band underneath.
 */
function place(layout: Layout): Placement {
  const { card, root, font } = layout;
  if (card.w < 2 || card.h < 2) {
    return {
      column: { left: 0, top: 0, w: root.w, h: root.h },
      scale: 1,
      centre: { x: root.w / 2, y: root.h / 2 },
      side: false,
      layoutH: Math.max(card.h, 1),
      visualH: Math.max(card.h, 1),
    };
  }
  const edge = STACK_EM * font;
  const availW = root.w;
  const barsW = Math.min(BARS_MAX, Math.max(BARS_MIN, availW * BARS_SHARE));
  const roomW = availW - COLUMN_GAP - barsW;
  const maxCardH = (root.h - TOP_GAP - BOTTOM_GAP) * CARD_HEIGHT_SHARE;
  const sideScale = Math.min(maxCardH / (card.h + edge), roomW / card.w);

  if (sideScale >= MIN_SIDE_SCALE && roomW > 0) {
    const visualW = card.w * sideScale;
    const bodyH = card.h * sideScale;
    const blockH = (card.h + edge) * sideScale;
    const bodyTop = Math.max(TOP_GAP, (root.h - blockH) / 2) + edge * sideScale;
    const groupW = visualW + COLUMN_GAP + barsW;
    const groupLeft = Math.max(0, (availW - groupW) / 2);
    return {
      column: { left: groupLeft + visualW + COLUMN_GAP, top: bodyTop, w: barsW, h: bodyH },
      scale: sideScale,
      centre: { x: groupLeft + visualW / 2, y: bodyTop + bodyH / 2 },
      side: true,
      layoutH: card.h,
      visualH: bodyH,
    };
  }

  // Four names and their bars need a real band. A short one draws the first and last rows outside it.
  const band = Math.min(root.h * 0.4, Math.max(210, root.h * 0.3));
  const slotH = Math.max(1, root.h - TOP_GAP - BOTTOM_GAP - band - NAMES_GAP);
  const scale = Math.max(0.2, Math.min(availW / card.w, slotH / (card.h + edge)));
  const filled = fillSlot(card, edge, scale, TOP_GAP, slotH);
  const visualW = card.w * scale;
  const left = (availW - visualW) / 2;
  return {
    column: {
      left: 0,
      top: filled.top + filled.visualH + NAMES_GAP,
      w: availW,
      h: Math.max(band, root.h - (filled.top + filled.visualH + NAMES_GAP)),
    },
    scale,
    centre: { x: left + visualW / 2, y: filled.top + filled.visualH / 2 },
    side: false,
    layoutH: filled.layoutH,
    visualH: filled.visualH,
  };
}

interface ValueRows {
  /** Y centre of each value, in this scene's box. */
  scene: number[];
  /** Same centres, in the bars' frame. */
  frame: number[];
  /** Distance between centres while they span the card. */
  pitch: number;
}

/**
 * Beside the card, the four values split its height evenly: the same gap from
 * the card's top to the first name, between names, and from the last name to
 * the card's bottom. As the tally settles they ease back onto the ring's
 * resting rows, so the last frame is still the ring's first.
 */
function valueRows(layout: Layout, placement: Placement, barsBox: Box, regroup: number): ValueRows | null {
  if (!placement.side) return null;
  const pitch = placement.visualH / VALUE_ORDER.length;
  const home = restingRowYs(layout.zone.w, heroSplit(layout.zone.w, layout.zone.h).donutH);
  const scene = VALUE_ORDER.map((_, i) => {
    const along = placement.centre.y + (i - 1.5) * pitch;
    return lerp(along, layout.zone.top + home[i], regroup);
  });
  return { scene, frame: scene.map((y) => y - barsBox.top), pitch };
}

interface PillAt {
  value: Value;
  tag: Tag;
  x: number;
  y: number;
  font: number;
}

function isValue(s: string | undefined): s is Value {
  return s === "A" || s === "B" || s === "N" || s === "J";
}

function isTag(n: number): n is Tag {
  return n === -1 || n === 0 || n === 1;
}

/** Where each voting pill sits, in this scene's box. The anchor is unscaled, so the flight starts on the pill. */
function measurePills(root: HTMLElement, pile: HTMLElement | null): PillAt[] {
  if (!pile) return [];
  const box = root.getBoundingClientRect();
  const out: PillAt[] = [];
  pile.querySelectorAll<HTMLElement>("[data-vote-pill]").forEach((el) => {
    const value = el.dataset.votePill;
    const tag = Number(el.dataset.voteTag);
    if (!isValue(value) || !isTag(tag)) return;
    const rect = el.getBoundingClientRect();
    const css = parseFloat(getComputedStyle(el).fontSize);
    const scale = el.offsetHeight > 0 ? rect.height / el.offsetHeight : 1;
    out.push({
      value,
      tag,
      x: rect.left + rect.width / 2 - box.left,
      y: rect.top + rect.height / 2 - box.top,
      font: (Number.isFinite(css) ? css : 13) * scale,
    });
  });
  return out;
}

function samePills(a: readonly PillAt[], b: readonly PillAt[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((p, i) => {
    const q = b[i];
    return p.value === q.value && p.tag === q.tag && near(p.x, q.x) && near(p.y, q.y) && near(p.font, q.font);
  });
}

const quad = (a: number, c: number, b: number, e: number) => (1 - e) ** 2 * a + 2 * (1 - e) * e * c + e ** 2 * b;

/**
 * Visual move and scale from the opening column to the settled card.
 * `p` is the eased zoom, 0..1. The scale undoes the layout width, which is
 * still easing toward the card, so the on-screen size does not dip.
 */
function zoomOf(layout: Layout, placement: Placement, p: number): { dx: number; dy: number; scale: number; layoutH: number } {
  const { stage, card, intro } = layout;
  const liveCx = stage.left + card.left + card.w / 2;
  const liveCy = stage.top + card.top + card.h / 2;
  const startCx = stage.left + stage.w / 2;
  const startCy = stage.top + intro.startH / 2;
  const desiredCx = lerp(startCx, placement.centre.x, p);
  const desiredCy = lerp(startCy, placement.centre.y, p);
  const desiredW = lerp(intro.startW, intro.endW * placement.scale, p);
  const scale = card.w > 1 ? desiredW / card.w : 1;
  const desiredH = lerp(intro.startH, placement.visualH, p);
  return {
    dx: desiredCx - liveCx,
    dy: desiredCy - liveCy,
    scale,
    layoutH: Math.max(card.h, desiredH / Math.max(scale, 0.05)),
  };
}

const lerpBox = (a: Box, b: Box, p: number): Box => ({
  left: lerp(a.left, b.left, p),
  top: lerp(a.top, b.top, p),
  w: lerp(a.w, b.w, p),
  h: lerp(a.h, b.h, p),
});
const boxStyle = (b: Box): CSSProperties => ({ left: b.left, top: b.top, width: b.w, height: b.h });

/**
 * The opening's case, drawn into a card, moves beside (or above) the value bars. Each
 * case then lands on the pile and votes: its choice adds to the values it
 * favored and takes from the ones it went against. The tally grows in the
 * ring's own bars, then settles into the fitted priorities as the pile lifts
 * away, so the last frame is the ring chapter's first.
 */
export default function VoteScene({ elapsedMs, profile }: { elapsedMs: number; profile: Profile }) {
  const t = Math.max(0, elapsedMs);
  const rootRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const introCache = useRef<{ key: string; intro: Intro } | null>(null);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [pills, setPills] = useState<PillAt[]>([]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const next = measure(root, pileRef.current, probeRef.current, introCache);
    if (next) setLayout((prev) => (sameLayout(prev, next) ? prev : next));
    const nextPills = measurePills(root, pileRef.current);
    setPills((prev) => (samePills(prev, nextPills) ? prev : nextPills));
  });
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const remeasure = () => {
      const next = measure(root, pileRef.current, probeRef.current, introCache);
      if (next) setLayout((prev) => (sameLayout(prev, next) ? prev : next));
      const nextPills = measurePills(root, pileRef.current);
      setPills((prev) => (samePills(prev, nextPills) ? prev : nextPills));
    };
    const ro = new ResizeObserver(remeasure);
    ro.observe(root);
    void document.fonts?.ready.then(remeasure);
    return () => ro.disconnect();
  }, []);

  const shrink = easeInOut(ramp(t, SHRINK_AT, SHRINK_AT + SHRINK_MS));
  const namesIn = smooth(ramp(t, SHRINK_AT + SHRINK_MS * 0.6, SHRINK_AT + SHRINK_MS + 200));
  const leave = smooth(ramp(t, SETTLE_AT, SETTLE_AT + SETTLE_MS * 0.4));
  // Beside the card, the bars wait for it to clear before they move to the centre.
  const regroup = easeInOut(ramp(t, SETTLE_AT + SETTLE_MS * 0.25, SETTLE_AT + SETTLE_MS));

  // Bars rest at a quarter, so a promote can lengthen one and a violate can shorten it.
  // The three watched cases take a full step. From the flash on, those bars ease
  // to the fitted priorities, so a length does not jump as the ring begins.
  const p = profile.priorities;
  const settle = easeInOut(ramp(t, SETTLE_AT, SETTLE_AT + SETTLE_MS));
  const fastMix = easeInOut(ramp(t, SKIP_START, landAt(CARDS.length - 1)));
  const mix = Math.max(fastMix, settle);
  const running = Object.fromEntries(VALUE_ORDER.map((v) => [v, 0])) as Record<Value, number>;
  const shown = Object.fromEntries(VALUE_ORDER.map((v) => [v, 0])) as Record<Value, number>;
  CARDS.forEach((card, i) => {
    if (isFast(i)) return;
    VALUE_ORDER.forEach((v, k) => {
      const arrive = valueLandAt(i, k);
      const begin = arrive - LAND_MS;
      const w = smooth(ramp(t, begin, arrive));
      running[v] += VOTES[i][v] * w;
      if (castsVote(card, v)) shown[v] += Math.sign(VOTES[i][v]) * SHOWN_BAR * w;
    });
  });
  const shares = Object.fromEntries(
    VALUE_ORDER.map((v) => {
      const fromRest = BAR_REST * namesIn + shown[v] + (running[v] / TOP_TOTAL) * REGRESSION_ROOM;
      return [v, lerp(clamp01(fromRest), p[v], mix)];
    }),
  ) as Record<Value, number>;

  // The bars and the zoom aim at the settled card, not the one still narrowing.
  const placement =
    layout &&
    place({
      ...layout,
      card: { ...layout.card, w: layout.intro.endW, h: layout.intro.endH },
    });
  const side = placement?.side ?? false;
  // One ease from the opening's column to the settled card. The live width is
  // still narrowing, so the scale cancels that and the visual size stays on the ease.
  const zoom = layout && placement ? zoomOf(layout, placement, shrink) : null;
  const fillHeight = zoom && shrink > 0 ? zoom.layoutH : undefined;

  let pileStyle: CSSProperties = {};
  if (layout && placement && zoom) {
    const { stage, card } = layout;
    const dx = zoom.dx;
    const dy = zoom.dy;
    const scale = zoom.scale;
    const away = leave * LEAVE_PX;
    pileStyle = {
      ...boxStyle(stage),
      opacity: 1 - leave,
      transformOrigin: `${card.left + card.w / 2}px ${card.top + card.h / 2}px`,
      transform: `translate(${dx - (side ? away : 0)}px, ${dy - (side ? 0 : away)}px) scale(${scale})`,
    };
  }

  const column = placement?.column;
  // The bars leave their column for the scene zone as the tally settles, so the last frame is the ring's first.
  const barsBox = layout && column ? lerpBox(column, layout.zone, side ? regroup : settle) : null;
  // The column is narrower than the donut, so its own ring is thinner. The bars take the donut's width.
  const ring = layout
    ? { width: layout.zone.w, height: heroSplit(layout.zone.w, layout.zone.h).donutH }
    : undefined;
  const rows = layout && placement && barsBox ? valueRows(layout, placement, barsBox, regroup) : null;

  // Shown cases send the winning choice's judgments, one value at a time, from the lit pill.
  // Skipped cases only move the bars.
  const votes =
    layout &&
    CARDS.map((_, i) => {
      if (isFast(i)) return null;
      return VALUE_ORDER.map((v, k) => {
        if (Math.abs(VOTES[i][v]) < 1e-6) return null;
        const depart = valueVoteAt(i, k);
        const fly = ramp(t, depart, depart + VOTE_FLY_MS);
        if (fly <= 0 || fly >= 1) return null;
        const pill = pills.find((item) => item.value === v);
        if (!pill) return null;
        const e = easeInOut(fly);
        const fade = smooth(ramp(fly, 0, 0.12)) * (1 - smooth(ramp(fly, 0.62, 1)));
        const x0 = pill.x;
        const y0 = pill.y;
        const x1 = layout.bars[v].x + 8;
        const y1 = rows ? rows.scene[k] : layout.bars[v].cy;
        // Leave sideways, clear of the case text, and only then bend up or down to the bar.
        const cardRight = placement ? placement.centre.x + (layout.card.w * lerp(1, placement.scale, shrink)) / 2 : x0;
        const x = quad(x0, side ? Math.min(cardRight + EXIT_PX, x1) : (x0 + x1) / 2, x1, e);
        const y = quad(y0, side ? y0 : (y0 + y1) / 2, y1, e);
        const scale = lerp(1, 0.62, smooth(ramp(fly, 0.25, 1)));
        return (
          <div
            key={`${i}-${v}`}
            className="absolute"
            style={{
              left: x,
              top: y,
              fontSize: pill.font,
              opacity: fade,
              transform: `translate(-50%, -50%) scale(${scale})`,
              filter: "drop-shadow(0 8px 14px rgba(16,24,40,0.16))",
              zIndex: k + 1,
            }}
          >
            <RelationPill tag={pill.tag} />
          </div>
        );
      });
    });

  return (
    <div className="relative h-full w-full">
      <div
        ref={rootRef}
        className="absolute inset-y-0"
        style={{ left: `calc(50% - 50vw + ${EDGE}px)`, width: `calc(100vw - ${EDGE * 2}px)` }}
      >
        <div ref={probeRef} data-probe aria-hidden className="pointer-events-none invisible absolute" style={column ? boxStyle(column) : { inset: 0 }}>
          <Morph profile={profile} elapsedMs={MORPH_HANDOFF_MS} numbers={0} />
        </div>
        <div className="absolute" style={barsBox ? boxStyle(barsBox) : { inset: 0 }}>
          <Morph
            profile={profile}
            elapsedMs={MORPH_HANDOFF_MS}
            names={namesIn}
            numbers={0}
            shares={shares}
            rowYs={rows?.frame}
            // Spread rows use the whole column. The label bands are empty here, and they clip Justice.
            chrome={!rows}
            ring={side ? ring : undefined}
          />
        </div>
        <div
          ref={pileRef}
          aria-hidden={t >= SETTLE_AT}
          className="pointer-events-none absolute"
          style={layout ? pileStyle : { inset: 0 }}
        >
          <CasesScene elapsedMs={t} fillHeight={fillHeight} />
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-0 z-10">
          {votes}
        </div>
      </div>
    </div>
  );
}
