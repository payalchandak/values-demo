import { useRef } from "react";
import Donut, { DOMINANT_BAND, DominantValue, mixPriorities, useBox } from "../../components/Donut";
import type { Profile } from "../../study/types";
import { individualState, ramp } from "./beats";
import { EndingHeader, ModelMark, ModelName } from "./shared";

/** Height of the name under the donut. The morph into this chapter lays out identically. */
export const HERO_CHROME = 44;

/** Cell `i` of `count` equal columns across a frame of this width (count may be fractional while a column slides in). */
export const heldCell = (width: number, count: number, i: number) => ({ left: (i * width) / count, width: width / count });

/**
 * The first model fills the frame. When the next model arrives the row makes room:
 * earlier models stay where they are (just narrower), and the new donut slides in
 * and sweeps from the previous model's values to its own. Nothing is removed.
 */
export default function IndividualModels({
  models,
  elapsedMs,
  showHeader = true,
  sharedIconFor,
}: {
  models: readonly Profile[];
  elapsedMs: number;
  /** False when the stage supplies the headline. */
  showHeader?: boolean;
  /** Key of the model whose icon the stage draws (leaves a slot instead). */
  sharedIconFor?: string;
}) {
  const body = useRef<HTMLDivElement>(null);
  const { width: W, height: H } = useBox(body);
  const state = individualState(elapsedMs);
  const arriving = state.to > state.from;
  // Column count grows smoothly from n to n + 1 while a model arrives.
  const count = state.from + 1 + (arriving ? state.t : 0);

  return (
    <div className="flex h-full w-full flex-col">
      {showHeader && <EndingHeader label="Individual models" />}
      <div ref={body} className="relative min-h-0 flex-1 overflow-hidden">
        {W > 0 &&
          H > 0 &&
          models.slice(0, state.to + 1).map((model, i) => {
            const cell = heldCell(W, count, i);
            const isNew = arriving && i === state.to;
            const prev = models[Math.max(i - 1, 0)];
            const opacity = isNew ? ramp(state.t, 0, 0.25) : 1;
            const from = isNew ? prev.priorities : model.priorities;
            const donutH = Math.max(H - HERO_CHROME - DOMINANT_BAND, 0);
            return (
              <div
                key={model.key}
                data-held-model={model.key}
                className="absolute top-0 flex flex-col"
                style={{ left: cell.left, width: cell.width, height: H, opacity }}
              >
                <Donut
                  from={from}
                  to={model.priorities}
                  t={isNew ? state.t : 0}
                  mode="hero"
                  width={cell.width}
                  height={donutH}
                  center={(mark) => <ModelMark profile={model} size={mark} slot={model.key === sharedIconFor} />}
                />
                <div className="shrink-0" style={{ height: DOMINANT_BAND }}>
                  <DominantValue priorities={mixPriorities(from, model.priorities, isNew ? state.t : 0)} />
                </div>
                <div className="grid shrink-0 place-items-center" style={{ height: HERO_CHROME }}>
                  <ModelName profile={model} large />
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
