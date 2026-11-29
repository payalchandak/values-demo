import { useLayoutEffect, useState, type RefObject } from "react";
import { motion } from "framer-motion";
import { openingFrame } from "../../data/demoData";
import ProviderIcon from "../../components/ProviderIcon";
import { measureText } from "../../components/Donut";
import type { Profile } from "../../study/types";
import { compactGlyphScale, heroGlyphScale, modelLogo } from "./icons";
import { paperName } from "./profiles";

/** Line height of a hero name, matching `nameFontSize`. */
export const NAME_LEADING = 1.08;
const NAME_WEIGHT = 600;
const NAME_PAD = 16;
/**
 * A caption under the ring. The band under a narrow ring is tall, and the
 * type must not grow to fill it.
 */
const NAME_MAX = 32;

/** Largest font whose wrapped lines fit the box under the ring, capped at a caption. */
export function nameFontSize(text: string, width: number, height: number): number {
  const maxWidth = width - NAME_PAD;
  if (!(maxWidth >= 8) || !(height >= 8)) return 0;
  const fits = (fontSize: number) => {
    const words = text.split(" ");
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && measureText(next, fontSize, NAME_WEIGHT) > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    const widest = Math.max(0, ...lines.map((l) => measureText(l, fontSize, NAME_WEIGHT)));
    return widest <= maxWidth && lines.length * fontSize * NAME_LEADING <= height;
  };
  let lo = 0;
  let hi = Math.min(height / NAME_LEADING, NAME_MAX);
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

export const SPRING = { type: "spring", stiffness: 780, damping: 46, mass: 0.55 } as const;

export { clamp01, easeInOut } from "./beats";

/** Live content-box size of an element. */
export function useElementSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ width: el.clientWidth, height: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return size;
}

/** Docked project title (same `layoutId` as the rest of the demo, so it carries over) + chapter label. */
export function EndingHeader({ label }: { label: string }) {
  return (
    <header className="flex items-center justify-between">
      <motion.h1
        layoutId="project-title"
        transition={SPRING}
        className="text-xl font-semibold tracking-tight text-gray-900"
      >
        {openingFrame.projectName}
      </motion.h1>
      <span className="font-mono text-xs uppercase tracking-widest text-gray-400">{label}</span>
    </header>
  );
}


/** The provider mark, or an invisible slot the stage's persistent icon lands on. */
export function ModelMark({
  profile,
  size,
  slot = false,
  compact = false,
  glyphScale,
}: {
  profile: Profile;
  size: number;
  /** The stage draws this icon itself; leave an invisible slot for it to land on. */
  slot?: boolean;
  /** Gallery ring: the mark sits back from the hole so the arcs stay the subject. */
  compact?: boolean;
  /** Overrides `compact`. The flight lerps from the hero fit to the gallery fit. */
  glyphScale?: number;
}) {
  if (slot) {
    return (
      <span
        data-anchor="icon-label"
        className="block shrink-0"
        style={{ width: size, height: size, visibility: "hidden" }}
      />
    );
  }
  const logo = modelLogo(profile);
  const scale = glyphScale ?? (compact ? compactGlyphScale(profile.key) : heroGlyphScale(profile.key));
  return <ProviderIcon src={logo.src} alt={logo.alt} size={size} glyphScale={scale} />;
}

/** Table 8 name under a hero donut. `size` is the caption that fits the column. */
export function ModelName({ profile, large = false, size = 0 }: { profile: Profile; large?: boolean; size?: number }) {
  if (!large) {
    return <span className="text-sm font-semibold text-[#1B2433]">{paperName(profile)}</span>;
  }
  if (size < 1) return null;
  return (
    <span
      className="block w-full px-2 text-center font-semibold tracking-tight text-[#1B2433]"
      style={{ fontSize: size, lineHeight: NAME_LEADING }}
    >
      {paperName(profile)}
    </span>
  );
}
