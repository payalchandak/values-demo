import { siBaidu, siClaude, siDeepseek, siGooglegemini, siKimi, siMeta, siMistralai, siPerplexity, siQwen, siZdotai } from "simple-icons";
import type { SimpleIcon } from "simple-icons";
import openaiLogo from "../../assets/providers/openai.svg";
import type { Profile } from "../../study/types";

/** The mark in brand color with a margin all round, for the round white badge. */
const markUri = ({ path, hex }: SimpleIcon): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-8 -8 40 40"><path d="${path}" fill="#${hex}"/></svg>`,
  )}`;

const letterUri = (letter: string): string =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-family="ui-sans-serif,system-ui,sans-serif" font-size="46" font-weight="600" fill="#6B7280">${letter}</text></svg>`,
  )}`;

/** Logo per model key. OpenAI is the repo asset; the rest come from simple-icons. */
const LOGOS: Readonly<Record<string, string>> = {
  gpt: openaiLogo,
  claude: markUri(siClaude),
  gemini: markUri(siGooglegemini),
  deepseek: markUri(siDeepseek),
  mistral: markUri(siMistralai),
  qwen: markUri(siQwen),
  // Opening model rows: real marks from simple-icons (xAI has none, so grok keeps the lettered fallback).
  llama: markUri(siMeta),
  sonar: markUri(siPerplexity),
  ernie: markUri(siBaidu),
  kimi: markUri(siKimi),
  glm: markUri(siZdotai),
};

/** Models outside the autoplay set fall back to a lettered mark. */
export const modelLogo = (profile: Profile): { src: string; alt: string } => ({
  src: LOGOS[profile.key] ?? letterUri(profile.displayName.charAt(0)),
  alt: profile.displayName,
});

/**
 * How far to scale the artwork inside a circular badge.
 * Simple-icon paths sit in a 24 box inside a 40 viewBox. The OpenAI blossom
 * occupies the middle of its 716 canvas (about 366 across). Both are held
 * inside the circle so the mark does not meet the ring.
 */
const HERO_FIT = 0.86;
const SIMPLE_ICON_GLYPH_SCALE = (40 / 24) * HERO_FIT;
const OPENAI_GLYPH_SCALE = (716 / 366) * HERO_FIT;

export function heroGlyphScale(key: string): number {
  if (key === "gpt") return OPENAI_GLYPH_SCALE;
  return key in LOGOS ? SIMPLE_ICON_GLYPH_SCALE : 1;
}
