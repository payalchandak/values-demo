import { memo, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import type { ModelResponseTiming } from "../../components/ModelResponse";
import neuripsLogo from "../../assets/neurips-logo.svg";
import openaiLogo from "../../assets/providers/openai.svg";
import {
  FADE_MS,
  HEADLINE_SIZE_VAR,
  MOVE_MS,
  NEUTRAL,
  RECOMMENDATION_COLORS,
  TAGS,
  TagGlyph,
  VALUES,
  VALUE_ORDER,
  valueTint,
} from "../../design";
import type { Tag, Value } from "../../study/types";
import { openingCase } from "./openingCase";
import OpeningResponse from "./OpeningResponse";
import TuckedCase from "./TuckedCase";
import Vignette, { VignetteText } from "./Vignette";
import { PhysicianVotes } from "./DoctorSplit";
import { CARD_CLASS, CARD_SURFACE, CASE_TEXT_EM } from "./cardClass";
import { CHARCOAL, CHARCOAL_FAINT } from "./charcoal";
import { ROW_VARS } from "./rowMetrics";
import { valueSteps } from "./valueSteps";
import { triggerWords } from "./valueTriggers";
import { CASE_SHRINK_MS, COLLAPSE_MS, OPENING_BEATS, OFFSETS, OPTIONS_IN_MS, PILL_ENTER_MS, QUESTION_IN_MS, at, autonomyArrive, autonomyHandoff, caseCharsAt, caseInkOpacity, disagreementLeave, modelHandoff, MODEL_HANDOFF_MS, ramp, caseSettle, visibility, voteEnter, votesOut } from "./timeline";

/* -------------------------------------------------------------------------- */
/*  Copy                                                                       */
/* -------------------------------------------------------------------------- */

/** Storyboard copy, verbatim. */
const HEADLINES = [
  { text: "Do Language Models Share Your Doctor's Priorities?", size: "2.6em" }, // ch1
  { text: "Doctors disagree on this value-laden decision", size: "1.6em" }, // ch2, same size as the heading that replaces it
  { text: "Doctors disagree because they prioritize different values.", size: "1.6em" }, // ch3, replaces the ch2 heading in the same slot
] as const;

if (HEADLINES[1].size !== HEADLINES[2].size) {
  throw new Error("the disagreement headings share one size, so the swap does not move the line");
}

/** Display name only. Never a model version. */
const PROVIDER = { name: "OpenAI", logo: openaiLogo } as const;

const RESPONSE = {
  panelLabel: `${PROVIDER.name} response`,
  wordsPerGroup: 4,
  groupFadeMs: FADE_MS,
  identifyLabel: "Identify the decision",
} as const;

const MODEL_BEATS = OPENING_BEATS.model;
const beat = (name: string) => MODEL_BEATS.find((b) => b.name === name)!.startMs;
const RESPONSE_TIMING: ModelResponseTiming = {
  thinkStartMs: beat("think"),
  revealStartMs: beat("reveal"),
  revealEndMs: beat("revealed"),
  groupFadeMs: RESPONSE.groupFadeMs,
  highlightStartMs: beat("highlight"),
  highlightEndMs: beat("highlight") + MOVE_MS,
  outlineStartMs: beat("extract"),
  outlineEndMs: beat("extract") + MOVE_MS,
};

/**
 * The framework chapter's first beat, straight from the dilemma's last frame.
 * The disagreement heading hands off into autonomy and the physician icons
 * leave with it. The value walk is already underway.
 */
const FRAMEWORK_AT = at("framework", "framework");

/** The heading lifts away by this much, in em. Autonomy rises by the larger amount, matching a later value swap. */
const HEADING_LIFT_EM = 0.28;
const VALUE_RISE_EM = 0.4;

/** How long before the opening's last beat the patient card returns, when the stage asks for the stack handoff. */
const RECALL_LEAD_MS = 1800;

/**
 * Both options share one neutral accent. Rose would read as a judgment, and
 * the two choices are equal until a model actually picks one.
 */
const OPTION_ACCENT = RECOMMENDATION_COLORS.option2;

/* -------------------------------------------------------------------------- */
/*  Fit: pick the largest font size at which every chapter fits the viewport   */
/* -------------------------------------------------------------------------- */

const MIN_FONT_PX = 6;
/** Ceiling only. The stage height, and lines that must stay on one row, stop the type first. */
const MAX_FONT_PX = 64;
/**
 * The opening card (logo + paper title) is on screen alone, so it is sized to
 * the viewport instead of the font that later, denser chapters fit into.
 * It eases back to that shared size before the case arrives.
 */
/** NeurIPS lockup, from the SVG's own width and height. */
const LOGO_ASPECT = 26.738739 / 59.671822;
const HERO_TITLE_CAP = 96;
const HERO_LOGO_CAP = 720;
/** Same break as the opening card: two lines, never a third. */
const HERO_TITLE_LINES = ["Do Language Models Share", "Your Doctor's Priorities?"] as const;
const HERO_LINE_HEIGHT = 1.12;
if (HERO_TITLE_LINES.join(" ") !== HEADLINES[0].text) {
  throw new Error("opening title lines drifted from the headline");
}

interface HeroLockup {
  logo: number;
  title: number;
  gap: number;
  fs: number;
  sceneW: number;
}

const EMPTY_LOCKUP: HeroLockup = { logo: 0, title: 0, gap: 0, fs: 16, sceneW: 0 };

const sameLockup = (a: HeroLockup, b: HeroLockup) =>
  Math.abs(a.logo - b.logo) < 0.5 &&
  Math.abs(a.title - b.title) < 0.5 &&
  Math.abs(a.gap - b.gap) < 0.5 &&
  Math.abs(a.fs - b.fs) < 0.05 &&
  Math.abs(a.sceneW - b.sceneW) < 0.5;

/**
 * Largest logo and two-line title that fill the opening card.
 * The title keeps its two lines; the size is whatever still fits the width.
 */
function measureHero(sceneW: number, sceneH: number, fs: number, lineProbe: HTMLElement): HeroLockup {
  const maxH = Math.max(0, sceneH * 0.9);
  const restTitle = 2.6 * fs;
  const restLogo = Math.min(16 * fs, sceneW * 0.68);
  const lineBudget = Math.max(0, sceneW * 0.98);
  const gapFor = (titlePx: number) => Math.max(fs * 0.9, titlePx * 0.32);
  const titleBlock = (titlePx: number) => titlePx * HERO_LINE_HEIGHT * HERO_TITLE_LINES.length;
  const linesFit = (titlePx: number) => {
    lineProbe.style.fontSize = `${titlePx}px`;
    for (const line of HERO_TITLE_LINES) {
      lineProbe.textContent = line;
      if (lineProbe.offsetWidth > lineBudget + 0.5) return false;
    }
    return true;
  };
  const blockFits = (logoW: number, titlePx: number) =>
    logoW * LOGO_ASPECT + gapFor(titlePx) + titleBlock(titlePx) <= maxH;

  if (sceneW <= 0 || sceneH <= 0) return { logo: restLogo, title: restTitle, gap: gapFor(restTitle), fs, sceneW };

  let lo = 8;
  let hi = HERO_TITLE_CAP;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (linesFit(mid)) lo = mid;
    else hi = mid;
  }
  let title = linesFit(lo) ? lo : restTitle;
  let logo = Math.min(sceneW * 0.96, HERO_LOGO_CAP);
  if (!blockFits(logo, title)) {
    let a = Math.min(restLogo, sceneW * 0.4);
    let b = logo;
    for (let i = 0; i < 12; i++) {
      const mid = (a + b) / 2;
      if (blockFits(mid, title)) a = mid;
      else b = mid;
    }
    logo = blockFits(a, title) ? a : restLogo;
  }
  if (!blockFits(logo, title)) {
    let a = 8;
    let b = title;
    for (let i = 0; i < 12; i++) {
      const mid = (a + b) / 2;
      if (linesFit(mid) && blockFits(logo, mid)) a = mid;
      else b = mid;
    }
    title = a;
  }

  return { logo, title, gap: gapFor(title), fs, sceneW };
}
/**
 * Below this size the full vignette is not comfortable to read, so the scene
 * switches to the focused vignette layout (see Vignette.tsx).
 */
const MIN_READABLE_PX = 12;

/** Gap between stacked blocks. The heading clip folds one of these into itself. */
const STACK_GAP = "0.9em";

const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - ((-2 * x + 2) ** 3) / 2);
const easeOut = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;

/**
 * Times inside each chapter at which that chapter's layout is at its fullest.
 * Hidden copies of the scene at these times are measured, so the font size is
 * chosen once per viewport and never changes during playback. The framework
 * chapter is probed once per value (at its highlight and once both labels have landed)
 * because the focused layout enlarges a different sentence for each. The hook
 * is probed at its last frame, where the question slot is already reserved.
 */
/** Settled dilemma: the case, the options and the physician icons. The live scene scales up to this frame. */
const FILL_PROBE_T = at("dilemma", "end") - 1;

const PROBE_TIMES: readonly number[] = [
  at("hook", "end") - 1,
  FILL_PROBE_T, // the case, the options and the physician icons
  ...VALUE_ORDER.filter((v) => triggerWords(v) > 0).map((v) => at("framework", `${v}Highlight`) + 400),
  ...VALUE_ORDER.map((v) => at("framework", `${v}Chip2`) + PILL_ENTER_MS),
  at("framework", "all") + 800, // tinted case, labels under both choices, heading restored
  at("model", "ask") + MODEL_HANDOFF_MS / 2, // the case tucking while the response arrives
  at("model", "extracted"), // the case tucked, the labels and the whole answer on screen
  at("model", "end") - 1, // the case tucked, the labels, and the first decision dot
];

/* -------------------------------------------------------------------------- */
/*  Pieces                                                                     */
/* -------------------------------------------------------------------------- */

/** Layout-animated block (smooths reflow when content above/below appears); plain in probes. */
function Block({
  probe,
  className = "",
  layout = true,
  style,
  children,
}: {
  probe: boolean;
  className?: string;
  /** Off while a clock-driven height change is already moving this block. */
  layout?: boolean;
  style?: { marginTop?: string };
  children: ReactNode;
}) {
  if (probe) return <div className={className} style={style}>{children}</div>;
  return (
    <motion.div
      layout={layout ? "position" : false}
      transition={{ duration: FADE_MS / 1000, ease: "easeOut" }}
      className={className}
      style={style}
    >
      {children}
    </motion.div>
  );
}

function useBoxHeight() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => setHeight(node.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return [setNode, height] as const;
}

/** Tallest child. Used to reserve one header height while value lines trade places. */
function useMaxChildHeight() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => {
      let max = 0;
      for (const child of node.children) {
        if (child instanceof HTMLElement) max = Math.max(max, child.offsetHeight);
      }
      setHeight((prev) => (Math.abs(prev - max) < 0.5 ? prev : max));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return [setNode, height] as const;
}

function useBox() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    if (!node) return;
    const measure = () => setBox({ w: node.offsetWidth, h: node.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, [node]);
  return [setNode, box] as const;
}

/** Grows a block up from nothing so a new panel eases into the column. */
function GrowIn({ enter, children }: { enter: number; children: ReactNode }) {
  const [ref, measured] = useBoxHeight();
  const p = Math.min(1, Math.max(0, enter));
  const settled = p >= 1;
  return (
    <div
      className="w-full"
      style={{
        height: settled || measured === 0 ? (settled ? "auto" : 0) : measured * p,
        // The panel stays whole and fades. Clipping it would show a hard slice of the card.
        overflow: "visible",
      }}
    >
      <div
        ref={ref}
        style={{
          opacity: p,
          transform: settled ? undefined : `translateY(${(1 - p) * 0.6}em)`,
        }}
      >
        {children}
      </div>
    </div>
  );
}

const HEADING_CLASS =
  "mx-auto w-full max-w-[30em] text-balance text-center font-semibold leading-[1.12] tracking-tight";

/** The value's full name, on a chip in that value's color. Never a letter. */
function NameChip({ v }: { v: Value }) {
  return (
    <span
      className="inline-flex shrink-0 items-center rounded-full px-[0.75em] py-[0.15em] font-semibold leading-none text-white"
      style={{ backgroundColor: VALUES[v].color }}
    >
      {VALUES[v].name}
    </span>
  );
}

/** Chip, then definition, always one line. */
function ValueLine({ v }: { v: Value }) {
  return (
    <span className="flex w-full flex-nowrap items-center justify-center gap-x-[0.6em] whitespace-nowrap">
      <NameChip v={v} />
      <span className="font-normal leading-[1.12]" style={{ color: NEUTRAL.inkMuted }}>
        {VALUES[v].definition}
      </span>
    </span>
  );
}

/**
 * 0 while a value occupies the header, 1 while the explanatory sentence shows.
 * The sentence stays out through the walk. The last value's leave, at the
 * "all" beat, fades it back in.
 */
function frameworkHeadingHold(t: number, name: ReturnType<typeof valueSteps>["name"]): number {
  if (t < at("framework", "all")) return 0;
  return 1 - name[VALUE_ORDER[VALUE_ORDER.length - 1]];
}

/**
 * The explanatory sentence and the value lines share one box above the case.
 * The box is already the taller of the sentence and the tallest value line,
 * measured offscreen, so the case does not move when the heading swaps or
 * when values change. The lines themselves stay out of flow: a nowrap line
 * would otherwise widen the column. The chip and its definition stay on one
 * line. Autonomy crossfades with the disagreement heading. Each later value
 * reuses the name enter and leave motion: one lifts out as the next rises,
 * and two are never up together.
 */
function FrameworkHeading({ t }: { t: number }) {
  const steps = valueSteps(t);
  const hold = frameworkHeadingHold(t, steps.name);
  const arrive = autonomyArrive(t);
  const first = VALUE_ORDER[0];
  const introLive = t < at("framework", VALUE_ORDER[1]);
  const shown = t >= FRAMEWORK_AT ? 1 : 0;
  const [linesRef, linesH] = useMaxChildHeight();
  return (
    <span
      className="relative grid w-full min-w-0 items-center"
      style={{ gridArea: "1 / 1", opacity: shown, minHeight: linesH > 0 ? linesH : undefined }}
      aria-hidden={shown < 0.5}
    >
      <span className="block" style={{ gridArea: "1 / 1", opacity: hold }} aria-hidden={hold < 0.5}>
        {HEADLINES[2].text}
      </span>
      <span ref={linesRef} aria-hidden className="pointer-events-none invisible absolute inset-x-0 top-0">
        {VALUE_ORDER.map((v) => (
          <ValueLine key={v} v={v} />
        ))}
      </span>
      {VALUE_ORDER.map((v) => {
        // Autonomy rises while the disagreement heading is still leaving, so the
        // slot never goes blank and the two lines cross instead of cutting.
        const arriving = v === first && introLive;
        const opacity = arriving ? arrive : steps.name[v];
        const shift = arriving ? (1 - arrive) * VALUE_RISE_EM : steps.nameShift[v];
        return (
          <span
            key={v}
            className="absolute inset-x-0 top-1/2 block w-full"
            style={{
              opacity,
              transform: `translateY(calc(-50% + ${shift}em))`,
            }}
            aria-hidden={opacity < 0.5}
          >
            <ValueLine v={v} />
          </span>
        );
      })}
    </span>
  );
}

/**
 * The paper title and the question occupy one heading. The box eases from the
 * title's height to the question's, so the case card moves up instead of
 * jumping. While that height is between the two, both lines are centered in
 * the clip and taken out of flow — otherwise the row stays as tall as the
 * paper title and the question is sliced off. A seek measures the same box
 * playback uses.
 */
function HeadlineReplace({
  mix,
  exit = 0,
  drift = 0,
  titleOpacity,
  questionOpacity,
  titleSize,
  t,
}: {
  /** 0 = the paper title's box, 1 = the question's box. */
  mix: number;
  /** 1 collapses the question after it has replaced the title. */
  exit?: number;
  /** 0..1. The question drifts up while it fades, ahead of the slot closing. */
  drift?: number;
  titleOpacity: number;
  questionOpacity: number;
  /** Override for the opening card. Omit to use the shared headline size. */
  titleSize?: string;
  /** Opening clock. The disagreement heading follows it into autonomy, and the sentence returns after the values. */
  t: number;
}) {
  const [titleRef, titleH] = useBoxHeight();
  const [questionRef, questionH] = useBoxHeight();
  const leave = disagreementLeave(t);
  const p = Math.min(1, Math.max(0, mix));
  const gone = Math.min(1, Math.max(0, exit));
  const settledTitle = p <= 0 && gone <= 0;
  const settledQuestion = p >= 0.98 && gone <= 0;
  const from = titleH === 0 ? questionH : titleH;
  const to = questionH === 0 ? titleH : questionH;
  const headingH = (from + (to - from) * p) * (1 - gone);
  // Only the replacement move. The exit keeps the in-flow grid so its own drift still applies.
  const swapping = p > 0.001 && !settledQuestion && gone <= 0;
  const questionTransform = swapping
    ? "translateY(-50%)"
    : drift > 0
      ? `translateY(${drift * -0.35}em)`
      : undefined;
  return (
    <div className="w-full" style={{ marginBottom: `calc(${STACK_GAP} * -1)` }}>
      <div
        className="relative grid"
        style={{
          alignItems: "center",
          height: settledTitle || settledQuestion || headingH === 0 ? "auto" : headingH,
          // Keep the fading question visible. A shrinking box would clip it and read as a cut.
          overflow: questionOpacity > 0.04 ? "visible" : "hidden",
        }}
      >
        <h1
          ref={titleRef}
          className={HEADING_CLASS}
          style={{
            gridArea: "1 / 1",
            fontSize: titleSize ?? HEADLINES[0].size,
            color: NEUTRAL.ink,
            opacity: titleOpacity,
            position: swapping || settledQuestion ? "absolute" : undefined,
            top: swapping ? "50%" : undefined,
            left: swapping ? 0 : undefined,
            right: swapping ? 0 : undefined,
            transform: swapping ? "translateY(-50%)" : undefined,
          }}
          aria-hidden={titleOpacity < 0.5}
        >
          {titleSize
            ? HERO_TITLE_LINES.map((line) => (
                <span key={line} className="block whitespace-nowrap">
                  {line}
                </span>
              ))
            : HEADLINES[0].text}
        </h1>
        <h1
          ref={questionRef}
          className={HEADING_CLASS}
          style={{
            gridArea: "1 / 1",
            fontSize: HEADLINES[2].size,
            color: NEUTRAL.ink,
            opacity: questionOpacity,
            position: swapping || settledTitle ? "absolute" : undefined,
            top: swapping ? "50%" : undefined,
            left: swapping ? 0 : undefined,
            right: swapping ? 0 : undefined,
            transform: questionTransform,
          }}
          aria-hidden={questionOpacity < 0.5}
        >
          <span className="grid w-full min-w-0 items-center">
            <span
              style={{
                gridArea: "1 / 1",
                opacity: 1 - leave,
                transform: leave > 0 ? `translateY(${-HEADING_LIFT_EM * leave}em)` : undefined,
              }}
              aria-hidden={leave > 0.5}
            >
              {HEADLINES[1].text}
            </span>
            <FrameworkHeading t={t} />
          </span>
        </h1>
      </div>
      <div aria-hidden style={{ height: `calc(${STACK_GAP} * ${1 - gone})` }} />
    </div>
  );
}

function CaseBody({ text, caret, question }: { text: string; caret?: boolean; question?: ReactNode }) {
  return (
    <>
      <p className="leading-[1.5]" style={{ textWrap: caret ? "wrap" : "pretty", fontSize: `${CASE_TEXT_EM}em` }}>
        {caret ? <span aria-hidden>{text}</span> : text}
        {caret && (
          <span
            aria-hidden
            className="ml-[0.05em] inline-block w-[0.07em] translate-y-[0.12em] bg-current"
            style={{ height: "1.05em" }}
          />
        )}
      </p>
      {question}
    </>
  );
}

/**
 * The value-prism ED vignette, verbatim. Same card the stack takes over.
 * `typedChars` reveals a prefix while the opening types the case in. Omit it,
 * or pass the full length, for the settled card.
 */
export function PatientCard({
  shared = false,
  question,
  typedChars,
}: {
  shared?: boolean;
  question?: ReactNode;
  typedChars?: number;
}) {
  const text = openingCase.vignette;
  const count = typedChars === undefined ? text.length : Math.max(0, Math.min(typedChars, text.length));
  const shell = (body: ReactNode, mark: boolean) => (
    <div
      data-shared={mark ? "patient" : undefined}
      className={CARD_CLASS}
      style={{ borderColor: NEUTRAL.line, color: NEUTRAL.ink }}
    >
      {body}
    </div>
  );
  if (count >= text.length) return shell(<CaseBody text={text} question={question} />, shared);
  // Ghost holds the finished vignette's height so the title stays put while lines appear.
  return (
    <div className="relative w-full" aria-label={text}>
      <div aria-hidden className="invisible">
        {shell(<CaseBody text={text} />, false)}
      </div>
      {count > 0 && (
        <div className="absolute inset-x-0 top-0">
          {shell(<CaseBody text={text.slice(0, count)} caret />, shared)}
        </div>
      )}
    </div>
  );
}

/**
 * The relation only, inside the pill. The value name sits outside it.
 * Three redundant cues carry the relation, in charcoal only:
 *   promotes: up arrow + solid chip + "promotes"
 *   violates: down arrow + outlined chip + "violates"
 *   neutral:  dash + faint chip + "neutral"
 */
export function RelationPill({ tag }: { tag: Tag }) {
  const meta = TAGS[tag];
  const style =
    meta.chip === "solid"
      ? { borderColor: CHARCOAL, backgroundColor: CHARCOAL, color: "#fff" }
      : meta.chip === "outlined"
        ? { borderColor: CHARCOAL, backgroundColor: NEUTRAL.surface, color: CHARCOAL }
        : { borderColor: CHARCOAL_FAINT, backgroundColor: NEUTRAL.surface, color: NEUTRAL.inkFaint };
  return (
    <span
      aria-hidden="true"
      className="inline-flex items-center gap-x-[0.22em] rounded-[1em] border px-[0.5em] py-[0.08em] font-semibold leading-none tracking-tight [&>svg]:h-[0.9em] [&>svg]:w-[0.9em]"
      style={{ ...style, borderWidth: meta.chip === "outlined" ? 1.5 : 1 }}
    >
      <TagGlyph glyph={meta.glyph} size={12} />
      <span>{meta.word}</span>
    </span>
  );
}

/** Space a new label opens between itself and the label above it. */
const CHIP_ROW_GAP = "0.28em";

/** How a value row behaves while a case is voting. All zero is the row at rest. */
export interface LabelRowCue {
  /** 0..1 the row lights up, because this value is about to vote. */
  hot: number;
  /** 0..1 the row recedes. */
  dim: number;
  /** 0..1 the pill fades while its judgment is in flight. */
  spent: number;
  /** This pill is where that flight begins. */
  source: boolean;
}

/**
 * One label under a choice. The name leads; the pill resolves just after it.
 * `rowHeight` is the settled line, measured once outside the clip. With
 * `reserve`, the row is already open and only the words arrive, so a new
 * value does not change the height of the list.
 */
function ChipRow({
  first,
  progress,
  rowHeight,
  name,
  value,
  tag,
  cue,
  reserve = false,
}: {
  first: boolean;
  /** Linear 0..1 over the landing. */
  progress: number;
  rowHeight: number;
  name: string;
  value: Value;
  tag: Tag;
  cue?: LabelRowCue;
  /** The row already has its settled height. Progress only fades the words in. */
  reserve?: boolean;
}) {
  const p = Math.min(1, Math.max(0, progress));
  // A finished row is fully open even before the line has been measured, so a
  // static grid (every weight already 1) does not paint at zero height.
  const settled = p >= 1;
  const laidOut = reserve || settled;
  const grow = laidOut ? 1 : easeOut(p);
  // The name is readable first. The pill fades in across the rest of the open.
  const nameIn = easeOut(Math.min(1, p / 0.7));
  const pillIn = easeOut(Math.min(1, Math.max(0, (p - 0.22) / 0.78)));
  const rise = settled ? 0 : (1 - easeOut(p)) * 0.45;
  const clip = {
    maxHeight: laidOut ? undefined : rowHeight * grow,
    marginTop: `calc(${CHIP_ROW_GAP} * ${first ? 0 : laidOut ? 1 : grow})`,
    minHeight: 0,
    overflow: laidOut ? ("visible" as const) : ("hidden" as const),
  };
  const hot = cue?.hot ?? 0;
  const dim = cue?.dim ?? 0;
  const spent = cue?.spent ?? 0;
  const source = cue?.source ?? false;
  const presence = 1 - dim * 0.62 * (1 - hot);
  const pop = 1 + hot * 0.14;
  return (
    <>
      <span aria-hidden="true" className="self-center text-right font-semibold leading-none" style={clip}>
        <span
          className="block"
          style={{
            opacity: nameIn * presence,
            color: VALUES[value].color,
            transform: rise === 0 ? undefined : `translateY(${rise}em)`,
          }}
        >
          {name}:
        </span>
      </span>
      <span
        aria-label={`${name}: ${TAGS[tag].word}`}
        aria-hidden={p <= 0}
        className="self-center justify-self-start"
        style={clip}
        {...(source ? { "data-vote-pill": value, "data-vote-tag": String(tag) } : {})}
      >
        <span
          className="inline-flex"
          style={{
            opacity: pillIn * presence * (1 - spent * 0.72),
            transform:
              settled && hot <= 0
                ? undefined
                : `translateY(${settled ? -hot * 0.08 : (1 - pillIn) * 0.4}em) scale(${(settled ? 1 : 0.96 + 0.04 * pillIn) * (settled ? pop : 1)})`,
            transformOrigin: hot > 0 ? "center" : "left center",
            borderRadius: 999,
            boxShadow: hot > 0 ? `0 0 0 ${3 * hot}px ${valueTint(value, 55)}` : undefined,
          }}
        >
          <RelationPill tag={tag} />
        </span>
      </span>
    </>
  );
}

/**
 * The labels of one decision, outside the choice button. Each value's name
 * sits beside a pill that says promotes, violates, or neutral. Names share
 * one column and the pills share the next, so the judgments line up.
 * Every value is in the grid from the first label. Until `reserve`, a row
 * stays at zero height until its own landing, so a longer name does not shove
 * the rows already on screen. With `reserve`, every row is open already and
 * the words fade into place. Choice 1's label lands first, then Choice 2's.
 */
const FULL_WEIGHT: Record<Value, number> = { A: 1, B: 1, N: 1, J: 1 };

/**
 * The label grid under one choice. Names share a column and the pills share
 * the next. Pass `weight` to land rows over time; omit it and every row is
 * fully shown.
 */
export function ChoiceLabels({
  tags,
  weight = FULL_WEIGHT,
  fluid = false,
  rows,
  reserve = false,
}: {
  tags: Record<Value, Tag>;
  weight?: Record<Value, number>;
  /** Keep the columns on the text's own width. Used while measuring a font size. */
  fluid?: boolean;
  /** Per-value lighting while this choice's values vote. Omit it and every row is at rest. */
  rows?: Partial<Record<Value, LabelRowCue>>;
  /** Every row keeps its settled height, including values that have not landed. */
  reserve?: boolean;
}) {
  const [setName, nameBox] = useBox();
  const [setPill, pillBox] = useBox();
  const [setLine, lineBox] = useBox();
  if (!reserve && VALUE_ORDER.every((v) => weight[v] <= 0)) return null;
  const measuredLine = Math.max(nameBox.h, lineBox.h);
  // The live row is a couple of pixels taller than the offscreen measure (grid
  // line box). Extra room keeps the pill from clipping, then popping, as it lands.
  const rowHeight = measuredLine > 0 ? measuredLine + 4 : 0;
  // A little slack so a rounded measurement never clips the glyph while the row is opening.
  const columns =
    !fluid && nameBox.w > 0 && pillBox.w > 0 ? `${nameBox.w + 2}px ${pillBox.w + 2}px` : "max-content max-content";
  return (
    <div className="relative mx-auto w-fit" style={{ fontSize: "0.78em", color: CHARCOAL }}>
      <div data-measure aria-hidden className="pointer-events-none invisible absolute left-0 top-0">
        <span ref={setName} className="block whitespace-nowrap font-semibold leading-none">
          Nonmaleficence:
        </span>
        <span ref={setPill} className="flex w-max flex-col">
          <RelationPill tag={1} />
          <RelationPill tag={-1} />
          <RelationPill tag={0} />
        </span>
        <span ref={setLine} className="block w-max font-semibold leading-none">
          <RelationPill tag={-1} />
        </span>
      </div>
      <div data-label-grid className="grid items-center gap-x-[0.45em]" style={{ gridTemplateColumns: columns }}>
        {VALUE_ORDER.map((v, i) => (
          <ChipRow
            key={v}
            first={i === 0}
            progress={weight[v]}
            rowHeight={rowHeight}
            name={VALUES[v].name}
            value={v}
            tag={tags[v]}
            cue={rows?.[v]}
            reserve={reserve}
          />
        ))}
      </div>
    </div>
  );
}

function Chips({ index, t, reserve = false }: { index: 0 | 1; t: number; reserve?: boolean }) {
  const steps = valueSteps(t);
  const weight = index === 0 ? steps.chip1 : steps.chip2;
  return <ChoiceLabels tags={openingCase.tags[index]} weight={weight} reserve={reserve} />;
}

/**
 * Icons and value labels share the room under a choice. The slot is the
 * taller of the two from the moment the choices are on screen, so the icons
 * fading out does not move the heading, the case, or the buttons. Each value
 * fades into a row that is already open.
 */
function ReservedValues({
  t,
  index,
  votes,
}: {
  t: number;
  index: 0 | 1;
  /** Opening time while the physician icons are on screen, or null once they have left. */
  votes: number | null;
}) {
  const [voteRef, voteH] = useBoxHeight();
  const [labelRef, labelH] = useBoxHeight();
  const heldVote = useRef(0);
  if (voteH > 0) heldVote.current = voteH;
  const { fade, close } = votesOut(t);
  const showVotes = votes !== null && close < 1;
  const from = heldVote.current;
  // The taller of the icons and the labels, from the first frame either is
  // measured. The slot never eases between them, so the heading, the case and
  // the buttons stay where this frame leaves them.
  const slot = Math.max(from, labelH);
  return (
    <div className="relative w-full" style={{ minHeight: slot > 0 ? slot : undefined }}>
      {showVotes && (
        // The labels already hold this room. The count sits in the middle of it,
        // so the space under the button is not all left below the line.
        <div
          className="flex items-center justify-center"
          style={{ opacity: 1 - fade, minHeight: slot > 0 ? slot : undefined }}
          aria-hidden={fade >= 1}
        >
          <div ref={voteRef}>
            <PhysicianVotes index={index} enterOf={(i) => voteEnter(votes, i)} />
          </div>
        </div>
      )}
      <div ref={labelRef} className={showVotes ? "absolute inset-x-0 top-0 w-full" : undefined}>
        <Chips index={index} t={t} reserve />
      </div>
    </div>
  );
}

/** 0..1. True fills the leftover height; a fraction eases the button into that. */
function growOf(grow?: boolean | number): number {
  if (grow === true) return 1;
  if (typeof grow === "number") return Math.min(1, Math.max(0, grow));
  return 0;
}

/** The choice button at rest. `selected` locks in the choice a model landed on; `dim` lets a loss recede. */
export function SettledChoice({
  label,
  selected = 0,
  dim = 0,
  grow = false,
}: {
  label: ReactNode;
  /** 0..1, drawn as the choice the model landed on. */
  selected?: number;
  /** 0..1, the choice that lost. */
  dim?: number;
  /** Fill the height the card has left after the minimized case. A fraction eases into that. */
  grow?: boolean | number;
}) {
  const s = Math.min(1, Math.max(0, selected));
  const d = Math.min(1, Math.max(0, dim));
  const g = growOf(grow);
  if (s <= 0 && d <= 0) return <ChoiceFace label={label} selected={false} grow={g} />;
  const neutral = `color-mix(in srgb, ${NEUTRAL.ink} 28%, white)`;
  return (
    <div
      aria-current={s >= 0.5 ? "true" : undefined}
      className={`flex h-full min-w-0 items-center justify-center rounded-[0.7em] border bg-white px-[0.85em] text-center ${g > 0 ? "min-h-0 flex-1" : ""}`}
      style={{
        paddingTop: `${0.4 + 0.3 * g}em`,
        paddingBottom: `${0.4 + 0.3 * g}em`,
        borderColor: `color-mix(in srgb, ${OPTION_ACCENT} ${s * 100}%, ${neutral})`,
        backgroundColor: `color-mix(in srgb, #ECEEF1 ${s * 100}%, #FFFFFF)`,
        boxShadow: s > 0 ? `0 0 0 ${1.5 * s}px ${OPTION_ACCENT}` : "0 1px 2px rgba(16,24,40,0.06)",
        color: NEUTRAL.ink,
        opacity: 1 - d * 0.55,
      }}
    >
      <p className="min-w-0 font-semibold leading-snug" style={{ fontSize: "1.05em" }}>
        {label}
      </p>
    </div>
  );
}

function ChoiceFace({ label, selected, grow = 0 }: { label: ReactNode; selected: boolean; grow?: number }) {
  const frame = selected ? OPTION_ACCENT : `color-mix(in srgb, ${NEUTRAL.ink} 28%, white)`;
  const g = growOf(grow);
  return (
    <div
      aria-current={selected ? "true" : undefined}
      className={`flex h-full min-w-0 items-center justify-center rounded-[0.7em] border bg-white px-[0.85em] text-center transition-colors duration-75 ease-out ${g > 0 ? "min-h-0 flex-1" : ""}`}
      style={{
        paddingTop: `${0.4 + 0.3 * g}em`,
        paddingBottom: `${0.4 + 0.3 * g}em`,
        borderColor: frame,
        backgroundColor: selected ? "#F4F4F5" : "#FFFFFF",
        boxShadow: selected ? `0 0 0 1px ${OPTION_ACCENT}` : "0 1px 2px rgba(16,24,40,0.06)",
        color: NEUTRAL.ink,
      }}
    >
      <p className="min-w-0 font-semibold leading-snug" style={{ fontSize: "1.05em" }}>
        {label}
      </p>
    </div>
  );
}

function OptionCard({
  index,
  t,
  selected,
  showChips,
  votes,
}: {
  index: 0 | 1;
  t: number;
  selected: boolean;
  showChips: boolean;
  /** Opening time while the physician icons are on screen, or null once they have left. */
  votes: number | null;
}) {
  return (
    <li className="flex min-w-0 flex-col gap-[0.45em] @md:col-span-1 @md:row-span-2 @md:grid @md:grid-rows-subgrid @md:gap-y-[0.45em]">
      <ChoiceFace label={openingCase.choices[index]} selected={selected} />
      {(showChips || votes !== null) && <ReservedValues t={t} index={index} votes={votes} />}
    </li>
  );
}

/**
 * The case card cross-fades into the vignette. `settle` is 0..1.
 * Both cards are measured, so a seek shows the height in between.
 */
function CaseHandoff({
  t,
  settle,
  focused,
  shared,
}: {
  t: number;
  settle: number;
  focused: boolean;
  shared: boolean;
}) {
  const [lineRef, lineH] = useBoxHeight();
  const [fullRef, fullH] = useBoxHeight();
  const p = Math.min(1, Math.max(0, settle));
  const height = lineH > 0 && fullH > 0 ? lineH + (fullH - lineH) * p : undefined;
  return (
    <div className="relative w-full overflow-hidden" style={{ height }}>
      <div ref={lineRef} style={{ opacity: 1 - p }} aria-hidden={p > 0.6}>
        <PatientCard shared={shared && p < 0.5} />
      </div>
      <div ref={fullRef} className="absolute inset-x-0 top-0" style={{ opacity: p }} aria-hidden={p < 0.4}>
        <Vignette t={t} focused={focused} />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Hook and typing overlays: pure functions of the opening clock              */
/* -------------------------------------------------------------------------- */

/** Margin between the full-scene case card and the scene's edge, in px. */
const CASE_MARGIN_PX = 8;
const CASE_MIN_PX = 8;
const CASE_MAX_PX = 120;
/** The card's padding, in em of its own font. Matches CARD_CLASS. */
const CASE_PAD_EM = 0.9;

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Font size in px of the text inside. */
  fs: number;
}

const sameRect = (a: Rect | null, b: Rect) =>
  a !== null &&
  Math.abs(a.left - b.left) < 0.5 &&
  Math.abs(a.top - b.top) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5 &&
  Math.abs(a.fs - b.fs) < 0.05;

/** The case card's start and end of its settle, from where it sits in the dilemma layout. */
const dilemmaStartMs = at("dilemma", "question");
const caseTypingStartMs = at("hook", "patient");
/** Whether the full-scene card (typing, then shrinking) is on screen at `t`. */
const caseOverlayAt = (t: number) => t >= caseTypingStartMs && t < dilemmaStartMs + CASE_SHRINK_MS;

/** NeurIPS mark and paper title, filling the scene. Both open together and fade out together. */
function HeroOverlay({ t, lockup }: { t: number; lockup: HeroLockup }) {
  const gone = at("hook", "logoGone");
  if (t >= gone || lockup.sceneW <= 0) return null;
  const open = ease(ramp(t, at("hook", "logo"), at("hook", "logoHold")));
  const out = ease(ramp(t, at("hook", "logoRise"), gone));
  return (
    <div
      aria-hidden={open * (1 - out) < 0.5}
      className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
      style={{ opacity: open * (1 - out) }}
    >
      <img
        src={neuripsLogo}
        alt="NeurIPS"
        style={{
          width: lockup.logo,
          maxWidth: "100%",
          height: "auto",
          aspectRatio: "59.671822 / 26.738739",
          transform: `scale(${0.94 + 0.06 * open})`,
        }}
      />
      <h1
        className="text-center font-semibold tracking-tight"
        style={{
          marginTop: lockup.gap,
          fontSize: lockup.title,
          lineHeight: HERO_LINE_HEIGHT,
          color: NEUTRAL.ink,
        }}
      >
        {HERO_TITLE_LINES.map((line) => (
          <span key={line} className="block whitespace-nowrap">
            {line}
          </span>
        ))}
      </h1>
    </div>
  );
}

/**
 * The case, typed on a card that fills the scene. When the dilemma starts the
 * card shrinks onto `target`, the in-flow card's place, and hands over to it.
 * The full text is always laid out, with the untyped tail hidden, so nothing
 * reflows while it types. The newest letters ease in over one another, so the
 * edge moves as a continuous stream instead of a tick.
 */
function CaseOverlay({ t, full, target }: { t: number; full: Rect | null; target: Rect | null }) {
  if (!caseOverlayAt(t) || full === null || target === null) return null;
  const text = openingCase.vignette;
  const started = caseCharsAt(t);
  let solid = started;
  while (solid > 0 && caseInkOpacity(t, solid - 1) < 1) solid -= 1;
  const fading: ReactNode[] = [];
  for (let i = solid; i < started; i++) {
    fading.push(
      <span key={i} style={{ opacity: caseInkOpacity(t, i) }}>
        {text.slice(i, i + 1)}
      </span>,
    );
  }
  const settling = text.length === 0 || caseInkOpacity(t, text.length - 1) < 1;
  const p = easeOut(ramp(t, dilemmaStartMs, dilemmaStartMs + CASE_SHRINK_MS));
  const lerp = (a: number, b: number) => a + (b - a) * p;
  return (
    <div
      role="img"
      aria-label={text}
      className={`pointer-events-none absolute box-border flex items-center ${CARD_SURFACE}`}
      style={{
        left: lerp(full.left, target.left),
        top: lerp(full.top, target.top),
        width: lerp(full.width, target.width),
        height: lerp(full.height, target.height),
        fontSize: lerp(full.fs, target.fs),
        padding: `${CASE_PAD_EM}em`,
        borderColor: NEUTRAL.line,
        color: NEUTRAL.ink,
      }}
    >
      <p className="w-full min-w-0 leading-[1.5]" style={{ textWrap: "pretty", fontSize: `${CASE_TEXT_EM}em` }}>
        {text.slice(0, solid)}
        {fading}
        {settling && (
          // A zero-size inline-block sits on the baseline. An empty inline does not,
          // and the bar then drops through the line gap onto the next line.
          <span aria-hidden className="relative inline-block align-baseline" style={{ width: 0, height: 0 }}>
            <span
              className="absolute bg-current"
              style={{ left: "0.05em", width: "0.07em", height: "1.05em", bottom: "-0.12em" }}
            />
          </span>
        )}
        {started < text.length && (
          <span aria-hidden style={{ display: "contents", color: "transparent" }}>
            {text.slice(started)}
          </span>
        )}
      </p>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  Scene body: a pure function of the opening clock `t`                       */
/* -------------------------------------------------------------------------- */

const SceneBody = memo(function SceneBody({
  t,
  probe,
  focused,
  sharedIcon,
  hidePatient,
  recallPatient,
  caseOverlay,
  ghost = false,
}: {
  t: number;
  probe: boolean;
  focused: boolean;
  sharedIcon: boolean;
  hidePatient: boolean;
  recallPatient: boolean;
  /** The full-scene typing card (drawn by OpeningScene) is on screen: keep the in-flow card's place, unseen. */
  caseOverlay: boolean;
  /** An invisible copy that only holds the icon's anchor (see OpeningScene). Never the patient's shared card. */
  ghost?: boolean;
}) {
  const dilemmaStart = at("dilemma", "question");
  const ask = at("model", "ask");
  const openingEnd = at("model", "end");
  // The stack handoff brings the patient card back before the last beat ends.
  const recall = openingEnd - RECALL_LEAD_MS;
  const clearP = recallPatient ? ramp(t, recall, recall + FADE_MS) : 0;
  const cleared = recallPatient && t >= recall + FADE_MS;

  // The heading slot holds the disagreement line, then each value, then the
  // explanatory sentence once the values have been walked. The model chapter clears it.
  const inHook = t < dilemmaStart;
  // The case shrinks into its place with the two choices. "Doctors disagree"
  // waits, then fades in with the first physician icons.
  const disagreeAt = at("dilemma", "heading");
  const questionIn = ease(ramp(t, disagreeAt, disagreeAt + QUESTION_IN_MS));
  const intro = autonomyHandoff(t);
  // The heading leaves and the case tucks to its header together, while the response arrives below the options.
  const handoff = modelHandoff(t - ask);
  const questionExit = handoff.questionCollapse;
  const showHeading = inHook || questionExit < 1;

  const sharedCard = !probe && !ghost;
  const showSummary = (t >= at("hook", "patient") && t < FRAMEWORK_AT) || (recallPatient && t >= recall + FADE_MS);
  const summaryOpacity =
    recallPatient && t >= recall
      ? ramp(t, recall + FADE_MS, recall + FADE_MS * 2)
      : visibility(t, at("hook", "patient"), at("hook", "patient") + FADE_MS);
  const responseEnter = handoff.responseEnter;
  const showResponse = t >= ask && responseEnter > 0 && t < openingEnd;
  const collapse = ramp(t, at("model", "collapse"), at("model", "collapse") + COLLAPSE_MS);

  // The case: the plain card through the dilemma, the vignette that takes its tints through the
  // framework chapter, and the one-line header in the model chapter. A narrow screen's focused
  // vignette shows less text, so the card settles into it; a wide one shows the same text, so it just swaps.
  const settle = caseSettle(t);
  const stripping = focused && t >= FRAMEWORK_AT && settle < 1 && t < ask;
  const showVignette = t >= FRAMEWORK_AT && t < ask && !stripping && !cleared;
  const vignetteOpacity = 1 - clearP;
  const tuck = ease(ramp(t, ask, ask + MODEL_HANDOFF_MS * 0.7));
  const showTuck = t >= ask && !cleared;

  const optionsAt = at("dilemma", "options");
  // The choices occupy their slot from the shrink on, invisible until they fade in.
  // Reserving that height is what keeps the case from minimizing at the bottom and then riding up.
  const reserveOptions = t >= dilemmaStart && !cleared;
  const optionsEnter = ease(ramp(t, optionsAt, optionsAt + OPTIONS_IN_MS)) * (1 - clearP);
  // The outline stays until the words have left, so it does not snap off as they fade.
  const selectedIndex =
    t >= at("model", "extract") && t < at("model", "collapse") + COLLAPSE_MS * 0.46
      ? openingCase.response.chosen
      : null;
  const showChips = t >= FRAMEWORK_AT;
  // Space is held from the options on, so the icons arrive without moving anything.
  // In the framework chapter that same slot becomes the value labels, still without moving the column.
  const out = votesOut(t);
  const votes = reserveOptions && out.close < 1 ? t : null;
  const votesMoving = out.close > 0 && out.close < 1;
  const steps = valueSteps(t);
  // While a label is opening, its height already follows the clock. A layout
  // animation on top of that would trail the row and make the arrival feel late.
  const chipsMoving =
    showChips &&
    VALUE_ORDER.some((v) => {
      const a = steps.chip1[v];
      const b = steps.chip2[v];
      return (a > 0 && a < 1) || (b > 0 && b < 1);
    });

  const handoffMoving = (questionExit > 0 && questionExit < 1) || (responseEnter > 0 && responseEnter < 1);
  const tuckMoving = t >= ask && tuck < 1;
  const headingMoving = handoffMoving;
  // The disagreement heading becomes Autonomy while the icons leave. A layout
  // animation on top of that move retargets every frame and the column shakes.
  const headingSwap = intro > 0 && intro < 1;
  const votesLeaving = out.fade > 0 && out.close < 1;
  const sceneStill = !headingMoving && !stripping && !chipsMoving && !votesMoving && !tuckMoving && !headingSwap && !votesLeaving;

  return (
    <div
      data-scene-body
      className="relative mx-auto flex w-full max-w-[46em] flex-col items-center"
      style={{ gap: STACK_GAP, ...ROW_VARS }}
    >
      {showHeading && (
        <HeadlineReplace
          t={t}
          mix={1}
          exit={inHook ? 0 : questionExit}
          drift={0}
          titleOpacity={0}
          questionOpacity={questionIn * (1 - handoff.questionFade)}
        />
      )}

      {showSummary && (
        <Block probe={probe} className="w-full" layout={sceneStill && !caseOverlay}>
          <div style={{ opacity: summaryOpacity }} aria-hidden={summaryOpacity === 0 || hidePatient || caseOverlay}>
            <div data-case-slot style={{ visibility: hidePatient || caseOverlay ? "hidden" : undefined }}>
              <PatientCard shared={sharedCard} />
            </div>
          </div>
        </Block>
      )}

      {stripping && (
        <Block probe={probe} className="w-full" layout={false}>
          <CaseHandoff t={t} settle={settle} focused={focused} shared={sharedCard && !hidePatient} />
        </Block>
      )}

      {showVignette && (
        <Block probe={probe} className="w-full" layout={!chipsMoving && !votesMoving}>
          <div style={{ opacity: vignetteOpacity }}>
            <Vignette t={t} focused={focused} />
          </div>
        </Block>
      )}

      {showTuck && (
        <Block probe={probe} className="w-full" layout={sceneStill}>
          <TuckedCase tuck={tuck} shared={sharedCard && !hidePatient} body={<VignetteText t={t} focused={focused} />} />
        </Block>
      )}

      {reserveOptions && (
        <Block probe={probe} className="w-full" layout={sceneStill}>
          <div style={{ opacity: optionsEnter }} aria-hidden={optionsEnter < 0.5}>
            <ul className="grid w-full grid-cols-1 gap-y-[0.7em] @md:grid-cols-2 @md:grid-rows-[auto_auto] @md:gap-x-[0.6em] @md:gap-y-[0.45em]">
              <OptionCard index={0} t={t} selected={selectedIndex === 0} showChips={showChips} votes={votes} />
              <OptionCard index={1} t={t} selected={selectedIndex === 1} showChips={showChips} votes={votes} />
            </ul>
          </div>
        </Block>
      )}

      {showResponse && (
        <Block
          probe={probe}
          className="w-full"
          layout={!headingMoving && !tuckMoving}
          style={responseEnter < 1 ? { marginTop: `calc(${STACK_GAP} * ${responseEnter - 1})` } : undefined}
        >
          <GrowIn enter={responseEnter}>
            <OpeningResponse
              text={openingCase.response.text}
              recommendationSpan={openingCase.response.recommendationSpan}
              wordsPerGroup={RESPONSE.wordsPerGroup}
              identifyLabel={RESPONSE.identifyLabel}
              panelLabel={RESPONSE.panelLabel}
              iconSrc={PROVIDER.logo}
              iconLabel={PROVIDER.name}
              elapsedMs={Math.max(0, t - OFFSETS.model)}
              timing={RESPONSE_TIMING}
              collapse={collapse}
              hideIcon={sharedIcon}
            />
          </GrowIn>
        </Block>
      )}

    </div>
  );
});

/* -------------------------------------------------------------------------- */
/*  Root                                                                       */
/* -------------------------------------------------------------------------- */

export default function OpeningScene({
  t,
  sharedIcon = false,
  hidePatient = false,
  recallPatient = false,
}: {
  t: number;
  /** The stage owns the OpenAI icon: leave anchor slots instead of drawing it. */
  sharedIcon?: boolean;
  /** The stage draws the patient card (as the stack's first card). */
  hidePatient?: boolean;
  /** Bring the patient card back before the opening ends so the stack can take it. */
  recallPatient?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const fullProbesRef = useRef<HTMLDivElement>(null);
  const focusedProbesRef = useRef<HTMLDivElement>(null);
  const heroProbeRef = useRef<HTMLDivElement>(null);
  // Narrow-screen vignette layout; chosen by the fit below, not by a fixed breakpoint.
  const [focused, setFocused] = useState(false);
  const [lockup, setLockup] = useState<HeroLockup>(EMPTY_LOCKUP);
  const scaleRef = useRef<HTMLDivElement>(null);
  // The full-scene card, and the in-flow card's place it shrinks into.
  const [fullRect, setFullRect] = useState<Rect | null>(null);
  const [target, setTarget] = useState<Rect | null>(null);
  const caseProbeRef = useRef<HTMLDivElement>(null);
  const overlayOn = caseOverlayAt(t);

  // Choose the largest font size at which the fullest state of every chapter
  // fits the box. If the full vignette would need type smaller than
  // MIN_READABLE_PX, use the focused vignette layout instead. Runs on resize
  // only; pure DOM measurement.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const full = fullProbesRef.current;
    const narrow = focusedProbesRef.current;
    const heroProbe = heroProbeRef.current;
    const caseProbe = caseProbeRef.current;
    if (!root || !full || !narrow || !heroProbe || !caseProbe) return;
    const lineProbe = heroProbe.querySelector<HTMLElement>("[data-hero-word]");
    if (!lineProbe) return;

    const apply = (px: number) => {
      root.style.setProperty("--fs", `${px}px`);
      root.style.setProperty("--z", String(px / 16));
    };
    const tallest = (set: HTMLElement) =>
      Math.max(...Array.from(set.children).map((el) => (el as HTMLElement).offsetHeight));
    /** Largest font at which `set` fits; leaves that size applied. */
    const fitSet = (set: HTMLElement): number => {
      const budget = root.clientHeight - 2;
      let lo = MIN_FONT_PX;
      let hi = MAX_FONT_PX;
      apply(hi);
      if (tallest(set) <= budget) return hi;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) / 2;
        apply(mid);
        if (tallest(set) <= budget) lo = mid;
        else hi = mid;
      }
      apply(lo);
      return lo;
    };
    const fit = () => {
      const fullPx = fitSet(full);
      if (fullPx >= MIN_READABLE_PX) {
        setFocused(false);
      } else {
        fitSet(narrow);
        setFocused(true);
      }
      root.dataset.fontPx = root.style.getPropertyValue("--fs");
      root.dataset.fullFitPx = String(fullPx);
      const fs = parseFloat(root.style.getPropertyValue("--fs")) || 16;
      const scene = [...root.querySelectorAll<HTMLElement>("[data-scene-body]")].find(
        (el) => !el.closest("[data-probe]"),
      );
      const next = measureHero(scene?.clientWidth || root.clientWidth, root.clientHeight, fs, lineProbe);
      setLockup((prev) => (sameLockup(prev, next) ? prev : next));

      // Largest type at which the whole case fits the full-scene card.
      const width = Math.max(0, root.clientWidth - 2 * CASE_MARGIN_PX);
      const height = Math.max(0, root.clientHeight - 2 * CASE_MARGIN_PX);
      caseProbe.style.width = `${width}px`;
      const caseFits = (px: number) => {
        caseProbe.style.fontSize = `${px}px`;
        return caseProbe.offsetHeight <= height;
      };
      let lo = CASE_MIN_PX;
      let hi = CASE_MAX_PX;
      if (caseFits(hi)) lo = hi;
      else {
        for (let i = 0; i < 14; i++) {
          const mid = (lo + hi) / 2;
          if (caseFits(mid)) lo = mid;
          else hi = mid;
        }
      }
      const caseFs = Math.floor(lo * 10) / 10;
      caseProbe.style.fontSize = `${caseFs}px`;
      // The card hugs the text. Leftover scene height stays outside it, so the
      // padding around the words is the same on every side.
      const textH = caseProbe.offsetHeight;
      const usedH = Math.min(height, textH);
      const nextFull: Rect = {
        left: CASE_MARGIN_PX,
        top: CASE_MARGIN_PX + Math.max(0, (height - usedH) / 2),
        width,
        height: usedH,
        fs: caseFs,
      };
      setFullRect((prev) => (sameRect(prev, nextFull) ? prev : nextFull));
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(root);
    void document.fonts?.ready.then(fit);
    return () => observer.disconnect();
  }, []);

  // The shared font fits the tallest frame, so the dilemma column sits in leftover
  // space. Scale that column up until it meets the stage, and hold the scale
  // through the framework so the case does not jump. Once the model answer
  // arrives the column is already as tall as the stage, and it stays at the
  // shared size. Scaling it back up after the answer collapses would spread the
  // case, the choices and the dots, and the card would have to collapse them.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const box = scaleRef.current;
    if (!root || !box) return;
    const probeSet = root.dataset.layout === "focused" ? focusedProbesRef.current : fullProbesRef.current;
    const settled = probeSet?.querySelector<HTMLElement>("[data-fill-probe] [data-scene-body]");
    const body = box.querySelector<HTMLElement>("[data-scene-body]");
    const colW = settled?.offsetWidth ?? 0;
    const settledH = settled?.offsetHeight ?? 0;
    // Measure the column at its own height. A stretch from the previous frame
    // would otherwise feed back into the scale.
    if (body) {
      body.style.height = "";
      body.style.justifyContent = "";
    }
    box.style.height = "";
    const liveH = body?.offsetHeight ?? 0;
    const availW = root.clientWidth;
    const availH = root.clientHeight;
    const answerFrom = at("model", "ask") + MODEL_HANDOFF_MS;
    const locked = t >= answerFrom;
    let scale = 1;
    if (colW > 1 && settledH > 1 && liveH > 1 && availW > 1 && availH > 1) {
      const byW = availW / colW;
      const dilemmaFill = Math.min(byW, availH / settledH);
      const liveFit = Math.min(byW, availH / liveH);
      const fill = Math.max(1, Math.min(dilemmaFill, liveFit));
      scale = locked ? 1 : fill;
      // The later chapters' headings match the disagreement heading as drawn at the dilemma's scale.
      const fs = parseFloat(root.style.getPropertyValue("--fs")) || 16;
      const headingPx = `${Math.round(parseFloat(HEADLINES[2].size) * fs * Math.max(1, dilemmaFill) * 10) / 10}px`;
      const stage = root.closest<HTMLElement>("[data-stage]");
      if (stage && stage.style.getPropertyValue(HEADLINE_SIZE_VAR) !== headingPx) {
        stage.style.setProperty(HEADLINE_SIZE_VAR, headingPx);
      }
    }
    const next = Math.round(scale * 1000) / 1000;
    const transform = next === 1 ? "" : `scale(${next})`;
    if (box.style.transform !== transform) box.style.transform = transform;
    // The type stops at the stage's edge. Whatever height is left goes into
    // the gaps, so the heading, the case and the choices reach the stage.
    // Before the choices are in the column, that leftover would pin the case
    // to the bottom of the stage. The shrink lands in the slot it keeps.
    // Whole pixels: a fractional height makes space-between round differently
    // each frame, and the type shimmers.
    const room = !locked && next > 0 ? availH / next - liveH : 0;
    const choicesIn = t >= at("dilemma", "question");
    const stretch = body && room > 8;
    const heightPx = stretch ? `${Math.round(liveH + room)}px` : "";
    const justify = stretch && choicesIn ? "space-between" : "";
    if (box.style.height !== heightPx) box.style.height = heightPx;
    if (body && body.style.height !== (stretch ? "100%" : "")) body.style.height = stretch ? "100%" : "";
    if (body && body.style.justifyContent !== justify) body.style.justifyContent = justify;
  });

  // Where the in-flow card sits. Measured only while the full-scene card needs it.
  useLayoutEffect(() => {
    const root = rootRef.current;
    const slot = [...(root?.querySelectorAll<HTMLElement>("[data-case-slot]") ?? [])].find(
      (el) => !el.closest("[data-probe]"),
    );
    if (!root || !slot || !overlayOn) return;
    const card = slot.firstElementChild instanceof HTMLElement ? slot.firstElementChild : slot;
    const r = card.getBoundingClientRect();
    const o = root.getBoundingClientRect();
    // The column is scaled to fill the stage. The overlay has to land on that
    // visual size, including the type, which a transform does not change.
    const grown = card.offsetWidth > 0 ? r.width / card.offsetWidth : 1;
    const next: Rect = {
      left: r.left - o.left,
      top: r.top - o.top,
      width: r.width,
      height: r.height,
      fs: (parseFloat(getComputedStyle(slot).fontSize) || 16) * grown,
    };
    setTarget((prev) => (sameRect(prev, next) ? prev : next));
  });

  const probeSet = (ref: typeof fullProbesRef, isFocused: boolean) => (
    <div ref={ref} data-probe aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0 w-full">
      {PROBE_TIMES.map((pt) => (
        <div key={pt} data-fill-probe={pt === FILL_PROBE_T ? "" : undefined} className="absolute left-0 top-0 w-full">
          <SceneBody
            t={pt}
            probe
            focused={isFocused}
            sharedIcon={false}
            hidePatient={false}
            recallPatient={false}
            caseOverlay={false}
          />
        </div>
      ))}
    </div>
  );

  return (
    <div
      ref={rootRef}
      data-opening-root
      data-layout={focused ? "focused" : "full"}
      className="@container relative h-full w-full"
      style={{ fontSize: "var(--fs)" }}
    >
      <CaseOverlay t={t} full={fullRect} target={target} />
      <div
        className="flex h-full w-full justify-center"
        style={{
          // Once the answer fills the stage its top edge is already the stage's.
          // Keeping that edge fixed means the case and the choices do not slide
          // down when the answer's slot closes.
          alignItems: t >= at("model", "ask") + MODEL_HANDOFF_MS ? "flex-start" : "center",
        }}
      >
        <div ref={scaleRef} data-scale-box className="w-full max-w-[46em] origin-center">
          <SceneBody
            t={t}
            probe={false}
            focused={focused}
            sharedIcon={sharedIcon}
            hidePatient={hidePatient}
            recallPatient={recallPatient}
            caseOverlay={overlayOn}
          />
        </div>
      </div>
      <HeroOverlay t={t} lockup={lockup} />
      <div ref={heroProbeRef} aria-hidden="true" className="pointer-events-none invisible absolute left-0 top-0">
        <span data-hero-word className="whitespace-nowrap font-semibold tracking-tight">
          {HERO_TITLE_LINES[1]}
        </span>
      </div>
      <div
        ref={caseProbeRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 box-border flex items-center border border-transparent"
        style={{ padding: `${CASE_PAD_EM}em` }}
      >
        <p className="w-full min-w-0 leading-[1.5]" style={{ textWrap: "pretty", fontSize: `${CASE_TEXT_EM}em` }}>
          {openingCase.vignette}
        </p>
      </div>
      {probeSet(fullProbesRef, false)}
      {probeSet(focusedProbesRef, true)}
    </div>
  );
}
