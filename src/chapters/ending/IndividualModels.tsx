import { useRef } from "react";
import Donut, { useBox, useFontEpoch } from "../../components/Donut";
import type { Profile } from "../../study/types";
import { individualState, ramp } from "./beats";
import { EndingHeader, ModelMark, ModelName, nameFontSize } from "./shared";
import { paperName } from "./profiles";

/**
 * The ring takes the largest square that fits the cell. The name gets whatever
 * height is left under that square, and no more. The morph uses the same split.
 */
export function heroSplit(width: number, height: number): { donutH: number; nameH: number } {
  const donutH = Math.min(Math.max(width, 0), Math.max(height, 0));
  return { donutH, nameH: Math.max(0, height - donutH) };
}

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
  useFontEpoch();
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
            const { donutH, nameH } = heroSplit(cell.width, H);
            const shown = models.slice(0, state.to + 1);
            const nameSize = Math.min(...shown.map((m) => nameFontSize(paperName(m), cell.width, nameH)));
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
                <div className="grid shrink-0 content-start" style={{ height: nameH }}>
                  <ModelName profile={model} large size={nameSize} />
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
