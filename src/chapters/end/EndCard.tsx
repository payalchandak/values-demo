import { NEUTRAL, headlineSize } from "../../design";
import type { Beat } from "../../types";
import { clamp01, easeInOut } from "../ending/shared";

export const PAPER = {
  title: "Do Language Models Share Your Doctor's Priorities?",
  subtitle: "Measuring Values from Clinical Decisions",
  authors: [
    "Payal Chandak",
    "Victoria Alkin",
    "David Wu",
    "Maya Dagan",
    "Taposh Dutta Roy",
    "Maria Clara Saad Menezes",
    "Ayush Noori",
    "Nirali Somia",
    "John S. Brownstein",
    "Ran Balicer",
    "Rebecca W. Brendel",
    "Noa Dagan",
    "Isaac S. Kohane",
    "Gabriel A. Brat",
  ],
  arxiv: "https://arxiv.org/abs/2605.18738",
} as const;

const AT = {
  title: 0,
  authors: 500,
  link: 1000,
  end: 6000,
} as const;
const IN_MS = 600;

export const endCardBeats = [
  { name: "title", startMs: AT.title },
  { name: "authors", startMs: AT.authors },
  { name: "link", startMs: AT.link },
  { name: "end", startMs: AT.end },
] as const satisfies readonly Beat[];

const enter = (e: number, from: number) => easeInOut(clamp01((e - from) / IN_MS));
const rise = (k: number) => ({ opacity: k, transform: `translateY(${(1 - k) * 10}px)` });

export default function EndCard({ elapsedMs }: { elapsedMs: number }) {
  const e = Math.max(0, elapsedMs);
  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-6 text-center">
      <h1
        className="max-w-6xl text-balance font-semibold leading-[1.1] tracking-tight"
        style={{ color: NEUTRAL.ink, fontSize: headlineSize("clamp(1.75rem, 3.2vw, 3.25rem)"), ...rise(enter(e, AT.title)) }}
      >
        {PAPER.title}
        <span className="mt-2 block font-medium" style={{ color: NEUTRAL.inkMuted, fontSize: "0.62em" }}>
          {PAPER.subtitle}
        </span>
      </h1>

      <p
        className="mt-8 max-w-5xl text-balance leading-relaxed"
        style={{ color: NEUTRAL.inkMuted, fontSize: "clamp(0.95rem, 1.35vw, 1.35rem)", ...rise(enter(e, AT.authors)) }}
      >
        {PAPER.authors.map((name, i) => (
          <span key={name}>
            <span className="whitespace-nowrap">
              {name}
              {i < PAPER.authors.length - 1 && ","}
            </span>{" "}
          </span>
        ))}
      </p>

      <a
        data-playback-ui
        href={PAPER.arxiv}
        target="_blank"
        rel="noreferrer"
        className="mt-8 font-semibold underline decoration-1 underline-offset-4"
        style={{ color: NEUTRAL.ink, fontSize: "clamp(1rem, 1.5vw, 1.5rem)", ...rise(enter(e, AT.link)) }}
      >
        {PAPER.arxiv.replace(/^https:\/\//, "")}
      </a>
    </div>
  );
}
