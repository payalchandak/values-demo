import { CHARCOAL } from "./charcoal";

/**
 * ILLUSTRATIVE ONLY. These counts are made up to show that physicians disagree.
 * They are not read from study data and must not be treated as results.
 */
export const ILLUSTRATIVE_PHYSICIAN_VOTES = { choice1: 12, choice2: 13 } as const;

export const PHYSICIAN_VOTE_COUNT = ILLUSTRATIVE_PHYSICIAN_VOTES.choice1 + ILLUSTRATIVE_PHYSICIAN_VOTES.choice2;

/**
 * Fixed vote order: the two sides alternate so both grow together, and the
 * side with the extra vote gets the last one. Entry i is the side of vote i.
 */
const VOTE_ORDER: readonly (0 | 1)[] = (() => {
  const left: number[] = [ILLUSTRATIVE_PHYSICIAN_VOTES.choice1, ILLUSTRATIVE_PHYSICIAN_VOTES.choice2];
  const out: (0 | 1)[] = [];
  let side: 0 | 1 = 0;
  while (left[0] + left[1] > 0) {
    if (left[side] === 0) side = side === 0 ? 1 : 0;
    left[side] -= 1;
    out.push(side);
    side = side === 0 ? 1 : 0;
  }
  return out;
})();

/** Global vote numbers that land under each option, in order. */
const VOTES_BY_SIDE: readonly (readonly number[])[] = [0, 1].map((s) =>
  VOTE_ORDER.flatMap((side, i) => (side === s ? [i] : [])),
);

/**
 * "12/25 doctors" under one option. The count steps up on the same vote clock
 * the icons used, and the line keeps a fixed width so the buttons stay put.
 */
export function PhysicianVotes({ index, enterOf }: { index: 0 | 1; enterOf: (vote: number) => number }) {
  const votes = VOTES_BY_SIDE[index];
  const present = votes.reduce((n, vote) => n + enterOf(vote), 0);
  const shown = present <= 0 ? 0 : Math.max(1, Math.min(votes.length, Math.round(present)));
  return (
    <p
      role="img"
      aria-hidden={present <= 0}
      aria-label={`${shown} of ${PHYSICIAN_VOTE_COUNT} doctors`}
      className="mx-auto whitespace-nowrap text-center font-semibold tabular-nums leading-none"
      style={{ color: CHARCOAL, opacity: Math.min(1, present), fontSize: "1.8em" }}
    >
      <span className="inline-block text-right" style={{ minWidth: "2ch", fontSize: "2.15em", letterSpacing: "-0.03em" }}>
        {shown}
      </span>
      <span style={{ fontSize: "1.35em", opacity: 0.45 }}>/{PHYSICIAN_VOTE_COUNT}</span>
      <span style={{ marginLeft: "0.4em", fontSize: "1.35em", opacity: 0.45 }}>
        doctors
      </span>
    </p>
  );
}
