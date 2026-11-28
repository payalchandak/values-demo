import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { NEUTRAL, VALUE_ORDER } from "../../design";
import { beatStart } from "../../types";
import OpeningScene, {
  ChoiceLabels,
  SettledChoice,
  type LabelRowCue,
} from "../opening/OpeningScene";
import { GptDotRow } from "../opening/DecisionBoard";
import { CaseHeaderLine } from "../opening/TuckedCase";
import { openingCase } from "../opening/openingCase";
import { openingRows } from "../opening/openingRows";
import { dotRowVars } from "../opening/rowMetrics";
import { FIRST_DOT_CHOICE, at } from "../opening/timeline";
import { addedCases, GPT_TRIALS, type DilemmaCard } from "./data";
import {
  ACT_LEAD_MS,
  ACT_MS,
  BOX_MS,
  CASE_STARTS,
  casesBeats,
  DOT_IN_MS,
  DOT_STAGGER_MS,
  FAST_IN_MS,
  FLY_MS,
  IN_MS,
  SHRINK_MS,
  isFast,
  valueVoteAt,
  VOTE_FLY_MS,
  voteAt,
  WIN_LEAD_MS,
  WIN_MS,
} from "./beats";
import type { Value } from "../../study/types";
import { easeInOut } from "../ending/shared";
import { votingValues, winnerSide, winnerTag } from "./votes";

/** The opening's width cap, and the card's width once it has narrowed, in em. */
const OPEN_EM = 46;
export const CARD_EM = 34;
/** Padding the white card opens around its content, in em. */
export const PAD_EM = 0.9;
/** Space around the card on the stage, in px. */
const SIDE = 12;

/** Shell width at ease `boxP` (0 = the opening column, 1 = the narrowed card). */
export function pileWidthPx(hostW: number, font: number, boxP: number): number {
  const em = OPEN_EM + (CARD_EM - OPEN_EM) * boxP;
  return Math.min(Math.max(0, hostW - SIDE * 2 * boxP), em * font);
}
/** Card width, in em of type, that two columns of labels need. Narrower stages shrink the type. */
const FIT_EM = 32;
/** Gap between the stacked parts, as in the opening. */
const STACK_GAP = "0.9em";
/** Each card under the top one shows a thin edge this tall, like paper in a stack. */
const EDGE_EM = 0.2;
/** And is this much narrower, so its corners tuck in. */
const EDGE_SHRINK = 0.005;
/** Edges past this depth sit together at the bottom of the pile. */
const MAX_EDGES = 10;
/** A new card slides up from this far below. */
const RISE_EM = 1;
/** Dots wait for the card to be mostly in. */
const DOT_DELAY_MS = 250;
const CARD_SHADOW =
  "0 1px 2px rgba(16,24,40,0.04), 0 10px 28px -14px rgba(16,24,40,0.12)";

const HELD_T = at("model", "end") - 1;

const gpt = openingRows.models[0];
if (gpt.trials !== GPT_TRIALS)
  throw new Error("cases: the opening GPT row is not 10 queries");

const openingCard: DilemmaCard = {
  id: openingCase.caseId,
  header: openingRows.caseHeader,
  choices: [openingCase.choices[0], openingCase.choices[1]],
  tags: openingCase.tags,
  gptChoice1: gpt.choice1,
};

/** The opening's own case first, then the four that flash in after it. */
export const CARDS: readonly DilemmaCard[] = [openingCard, ...addedCases];

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ramp = (t: number, a: number, b: number) =>
  b <= a ? (t >= b ? 1 : 0) : clamp01((t - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** When case `i` starts to flash in. Case 0 is already there. */
const startOf = (i: number) => (i === 0 ? -Infinity : CASE_STARTS[i - 1]);

/** 0 to 1 as case `i` lands on the pile. Case 0 is already there. */
function arrival(t: number, i: number): number {
  return i === 0
    ? 1
    : smooth(
        ramp(t, startOf(i), startOf(i) + (isFast(i) ? FAST_IN_MS : IN_MS)),
      );
}

/** How far up and back case `i` sits: each card that has landed on top of it adds a little. */
function sink(t: number, i: number): { up: number; shrink: number } {
  let depth = 0;
  for (let j = i + 1; j < CARDS.length; j++) {
    if (t < startOf(j)) break;
    depth += arrival(t, j);
  }
  const d = Math.min(depth, MAX_EDGES);
  return { up: d * EDGE_EM, shrink: d * EDGE_SHRINK };
}

interface VoteCue {
  /** 0..1 the winning choice is locked in. Fades back out after the last vote lands. */
  win: number;
  /** 0..1 per voting value, lit before its judgment leaves. */
  hot: Record<Value, number>;
  /** 0..1 per voting value, the pill has left and not yet returned. */
  spent: Record<Value, number>;
  /** Values whose pills are the origin of a vote still to be measured or in flight. */
  sources: ReadonlySet<Value>;
}

/**
 * The readable case's vote, as weights on the clock. The choice GPT landed on
 * locks in, then each value it judged lights and leaves in turn. Skipped cases
 * and ties cast nothing you can watch.
 */
function voteCue(t: number, index: number, card: DilemmaCard): VoteCue | null {
  if (isFast(index) || winnerSide(card) === null) return null;
  const cast = voteAt(index);
  const begin = cast - WIN_LEAD_MS;
  const end = cast + FLY_MS + 300;
  if (t <= begin || t >= end) return null;
  const rest = 1 - smooth(ramp(t, cast + FLY_MS, end));
  const win = smooth(ramp(t, begin, begin + WIN_MS)) * rest;
  const voting = new Set(votingValues(card));
  const hot = { A: 0, B: 0, N: 0, J: 0 };
  const spent = { A: 0, B: 0, N: 0, J: 0 };
  const sources = new Set<Value>();
  VALUE_ORDER.forEach((v, k) => {
    if (!voting.has(v)) return;
    const depart = valueVoteAt(index, k);
    const light = depart - ACT_LEAD_MS;
    const lit = smooth(ramp(t, light, light + ACT_MS));
    const leave = smooth(ramp(t, depart, depart + 140));
    hot[v] = lit * (1 - leave) * rest;
    const back = smooth(ramp(t, cast + FLY_MS, end));
    spent[v] = leave * (1 - back);
    if (t >= light && t < depart + VOTE_FLY_MS) sources.add(v);
  });
  return { win, hot, spent, sources };
}

function rowCues(card: DilemmaCard, cue: VoteCue, side: 0 | 1): Record<Value, LabelRowCue> | undefined {
  const won = winnerSide(card);
  if (won === null) return undefined;
  const voting = new Set(votingValues(card));
  const cueFor = (v: Value): LabelRowCue => {
    const on = side === won;
    const casts = on && voting.has(v);
    return {
      hot: casts ? cue.hot[v] : 0,
      dim: casts ? 0 : cue.win,
      spent: casts ? cue.spent[v] : 0,
      source: casts && cue.sources.has(v) && winnerTag(card, v) !== null,
    };
  };
  return { A: cueFor("A"), B: cueFor("B"), N: cueFor("N"), J: cueFor("J") };
}

function dotOpacity(
  t: number,
  i: number,
  k: number,
  side: 0 | 1,
  index: number,
): number {
  if (isFast(i)) return 1;
  const order = side === 0 ? index : k + index;
  // The opening already produced the first dot. The other nine come out in
  // order, starting with the card and the zoom rather than after them.
  if (i === 0) {
    const firstOrder = FIRST_DOT_CHOICE === 0 ? 0 : k;
    if (order === firstOrder) return 1;
    const step = order > firstOrder ? order - 1 : order;
    const start = step * DOT_STAGGER_MS;
    return smooth(ramp(t, start, start + DOT_IN_MS));
  }
  const start = startOf(i) + DOT_DELAY_MS + order * DOT_STAGGER_MS;
  return smooth(ramp(t, start, start + DOT_IN_MS));
}

function CaseContent({
  card,
  index,
  t,
  sharedIcon,
  top,
  boxP,
  fill,
}: {
  card: DilemmaCard;
  index: number;
  t: number;
  sharedIcon: boolean;
  /** The newest card on the pile holds the shared icon's anchor. */
  top: boolean;
  boxP: number;
  /** The card is stretched to the scene, so the two options take the leftover height. */
  fill: boolean;
}) {
  const fast = isFast(index);
  // A skipped card lands at once, showing its own case and its own two options.
  // Several cases blended into one button was not readable, and on a phone it was not readable at all.
  const arrive = fast ? (t >= startOf(index) ? 1 : 0) : arrival(t, index);
  const { up, shrink } = sink(t, index);
  // Skipped cards keep their content while on top, then go blank once buried, which is never seen.
  const blank = isFast(index) && up >= EDGE_EM * 2;
  const rise = (1 - arrive) * (fast ? 0 : RISE_EM);
  const buried = up > 0.001;
  const cue = top && !blank ? voteCue(t, index, card) : null;
  const won = cue ? winnerSide(card) : null;
  // The opening card's buttons ease taller with the zoom. A class switch pops.
  const zoom = index === 0 ? easeInOut(ramp(t, 0, SHRINK_MS)) : 1;
  return (
    <div
      data-case-column
      className="relative isolate col-start-1 row-start-1 flex min-h-0 min-w-0 flex-col"
      style={{
        gap: STACK_GAP,
        height: fill ? "100%" : undefined,
        padding: `${PAD_EM * boxP}em`,
        opacity: arrive,
        visibility: arrive <= 0 ? "hidden" : undefined,
        transform: `translateY(${rise - up}em) scale(${1 - shrink})`,
        transformOrigin: "50% 0%",
        zIndex: index,
        ...dotRowVars(`calc(100cqw - ${PAD_EM * 2 * boxP}em)`),
      }}
      aria-hidden={arrive <= 0 || buried}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 border bg-white"
        style={{
          borderColor: NEUTRAL.line,
          borderRadius: 18,
          // Only the top card casts the soft shadow; under it, a stack of shadows turns into a grey smear.
          boxShadow: up < EDGE_EM / 2 ? CARD_SHADOW : "none",
          // The surface is in place while the group is still settling, so the
          // card is what shrinks instead of arriving after the content has.
          opacity: index === 0 ? boxP : 1,
        }}
      />
      {blank ? (
        <div aria-hidden className="invisible">
          <CaseHeaderLine text="." />
        </div>
      ) : (
        <>
          <CaseHeaderLine text={card.header} />
          <ul
            className={
              fill
                ? "grid min-h-0 w-full flex-1 grid-cols-1 grid-rows-2 gap-y-[0.55em] @md:grid-cols-2 @md:grid-rows-[1fr_auto] @md:gap-x-[0.6em] [&_li>div>p]:truncate"
                : "grid w-full min-w-0 grid-cols-1 gap-y-[0.55em] @md:grid-cols-2 @md:grid-rows-[auto_auto] @md:gap-x-[0.6em] @md:gap-y-[0.45em] [&_li>div>p]:truncate"
            }
          >
            {([0, 1] as const).map((side) => (
              <li
                key={side}
                className="flex min-h-0 min-w-0 flex-col gap-y-[0.45em] @md:col-span-1 @md:row-span-2 @md:grid @md:grid-rows-subgrid"
              >
                <SettledChoice
                  label={card.choices[side]}
                  grow={fill ? zoom : 0}
                  selected={cue && won === side ? cue.win : 0}
                  dim={cue && won !== null && won !== side ? cue.win : 0}
                />
                <ChoiceLabels tags={card.tags[side]} rows={cue ? rowCues(card, cue, side) : undefined} />
              </li>
            ))}
          </ul>
          <div className="mt-auto" data-dot-row>
            <GptDotRow
              left={card.gptChoice1}
              right={GPT_TRIALS - card.gptChoice1}
              opacityAt={(dotSide, n) => {
                const base = dotOpacity(t, index, card.gptChoice1, dotSide, n);
                if (!cue || won === null || dotSide === won) return base;
                return base * (1 - cue.win * 0.7);
              }}
              sharedIcon={sharedIcon}
              anchorName={top ? "icon-response" : ""}
              label={`${gpt.name} chose Choice 1 in ${card.gptChoice1} of ${GPT_TRIALS} queries`}
              iconSrc={gpt.logo.src}
              iconAlt={gpt.logo.alt}
            />
          </div>
        </>
      )}
    </div>
  );
}

interface Metrics {
  openingPx: number;
  stageW: number;
}

/**
 * A hidden copy of the opening's last frame, fitted to the stage. The scene
 * mounts only once that box is known, so its font is never the shorter scene
 * zone's. `onPx` reports the size the card has to start from.
 */
function StageFontProbe({
  hostRef,
  onPx,
}: {
  hostRef: { current: HTMLDivElement | null };
  onPx: (px: number) => void;
}) {
  const onPxRef = useRef(onPx);
  onPxRef.current = onPx;
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const host = hostRef.current;
    const stage = host?.closest<HTMLElement>("[data-stage]");
    if (!host || !stage) return;
    const apply = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      setBox((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [hostRef]);
  useLayoutEffect(() => {
    if (!box) return;
    const root = hostRef.current?.querySelector<HTMLElement>("[data-opening-root]");
    if (!root) return;
    const read = () => {
      const px = parseFloat(getComputedStyle(root).fontSize);
      if (px > 1) onPxRef.current(px);
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(root, { attributes: true, attributeFilter: ["style"] });
    void document.fonts?.ready.then(read);
    return () => mo.disconnect();
  }, [box, hostRef]);
  return (
    <div
      ref={hostRef}
      aria-hidden
      className="pointer-events-none invisible absolute left-0 top-0 overflow-hidden"
      style={box ? { width: box.w, height: box.h } : undefined}
    >
      {box ? <OpeningScene t={HELD_T} sharedIcon={false} /> : null}
    </div>
  );
}

/** Scale from a CSS transform matrix, or 1 when the element is unscaled. */
function cssScale(el: HTMLElement | null): number {
  if (!el) return 1;
  const tr = getComputedStyle(el).transform;
  if (!tr || tr === "none") return 1;
  const n = parseFloat(tr.slice(tr.indexOf("(") + 1));
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/**
 * The opening's last frame condensed into one card, then five cases flashing
 * through it. Every weight is the chapter clock plus the measured stage size.
 */
export default function CasesScene({
  elapsedMs,
  fillHeight,
}: {
  elapsedMs: number;
  /** Layout height, in px, once the card has moved. The minimized case stays put and the two options fill the rest. */
  fillHeight?: number;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const pileRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<Metrics>({ openingPx: 0, stageW: 0 });

  // The opening fitted its type to the whole stage. This probe has to be that
  // same box before it measures, or the first paint uses the shorter scene
  // zone and the case snaps smaller just as the card starts to draw.
  const onOpeningPx = (px: number) => {
    setMetrics((prev) => (Math.abs(prev.openingPx - px) < 0.2 ? prev : { ...prev, openingPx: px }));
  };
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const measure = () => {
      setMetrics((prev) =>
        Math.abs(prev.stageW - root.clientWidth) < 0.5 ? prev : { ...prev, stageW: root.clientWidth },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    return () => ro.disconnect();
  }, []);

  const boxAt = beatStart(casesBeats, "box");
  // Gentler than the cubic: the middle of that curve was steep enough to read as a snap.
  const boxP = smooth(ramp(elapsedMs, boxAt, boxAt + BOX_MS));

  // If the opening's last frame is still scaled up to the stage, take that fill
  // off while the column width eases to the card. The scale must not shrink a
  // second time on top of the width, or the group snaps small and the card
  // chases it. Once the ease is done, no transform is left to measure.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const pile = pileRef.current;
    const probe = probeRef.current;
    const card = pile?.querySelector<HTMLElement>("[data-case-column]");
    const dotRow = card?.querySelector<HTMLElement>("[data-dot-row]");
    if (!root || !pile || !card) return;
    pile.style.transform = "";
    card.style.justifyContent = "";
    if (dotRow) dotRow.style.marginTop = "";
    // Once the card has narrowed, its height belongs to the vote chapter's fill.
    if (boxP >= 0.999) return;
    // The opening's last frame is not scaled up. Leave the height the vote
    // scene is easing, or clearing it makes the card pop taller mid-zoom.
    const fill = cssScale(probe?.querySelector<HTMLElement>("[data-scale-box]") ?? null);
    if (fill <= 1.001) return;
    pile.style.height = "";
    card.style.height = "";
    const packed = card.offsetHeight;
    const layoutW = pile.offsetWidth;
    const font = parseFloat(getComputedStyle(pile).fontSize) || 16;
    const openW = Math.min(root.clientWidth, OPEN_EM * font);
    const cardW = Math.min(Math.max(0, root.clientWidth - SIDE * 2), CARD_EM * font);
    const visualW = lerp(openW * fill, cardW, boxP);
    const scale = layoutW > 1 ? visualW / layoutW : 1;
    const visualH = lerp(root.clientHeight, packed, boxP);
    const layoutH = scale > 0.05 ? visualH / scale : packed;
    if (scale > 1.001) {
      pile.style.transform = `scale(${scale})`;
      pile.style.transformOrigin = "center";
    }
    if (layoutH > packed + 1) {
      pile.style.height = `${layoutH}px`;
      card.style.height = "100%";
      card.style.justifyContent = "space-between";
      if (dotRow) dotRow.style.marginTop = "0";
    }
  });

  // Type stays at the opening's size. A narrow stage stacks the options, so the
  // type only has to fit one column and can stay large enough to read.
  const narrow = metrics.stageW > 0 && metrics.stageW < 480;
  const fitPx = Math.max(8, (metrics.stageW - SIDE * 2) / (narrow ? 18 : FIT_EM));
  const fontPx = metrics.openingPx > 0 ? Math.min(metrics.openingPx, fitPx) : 0;

  let topIndex = 0;
  CARDS.forEach((_, i) => {
    if (arrival(elapsedMs, i) >= 0.5) topIndex = i;
  });

  // No side inset on the first frame: the opening's last frame fills the stage.
  // The inset eases in with the card, so a narrow stage still keeps a margin once the card has narrowed.
  const shell: CSSProperties = {
    width: `min(calc(100% - ${SIDE * 2 * boxP}px), ${lerp(OPEN_EM, CARD_EM, boxP)}em)`,
    fontSize: fontPx,
    ["--z" as string]: String(fontPx / 16),
  };

  return (
    <div ref={rootRef} className="relative h-full w-full">
      <StageFontProbe hostRef={probeRef} onPx={onOpeningPx} />

      <div className="absolute inset-0 flex items-start justify-center">
        <div
          ref={pileRef}
          data-pile
          className="@container relative box-border grid origin-center"
          style={{
            ...shell,
            height: fillHeight && fillHeight > 0 ? fillHeight : undefined,
            gridTemplateRows: fillHeight && fillHeight > 0 ? "minmax(0, 1fr)" : undefined,
            visibility: fontPx > 0 ? undefined : "hidden",
          }}
        >
          {CARDS.map((card, i) => {
            if (i > 0 && elapsedMs < startOf(i)) return null;
            return (
              <CaseContent
                key={card.id}
                card={card}
                index={i}
                t={elapsedMs}
                sharedIcon={false}
                top={i === topIndex}
                boxP={boxP}
                fill={!!fillHeight && fillHeight > 0}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
