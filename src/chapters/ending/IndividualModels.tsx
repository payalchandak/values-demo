import { useRef } from "react";
import Donut, { useBox, useFontEpoch } from "../../components/Donut";
import type { Profile } from "../../study/types";
import { individualState, ramp } from "./beats";
import { EndingHeader, ModelMark, ModelName, NAME_LEADING, nameFontSize } from "./shared";
import { paperName } from "./profiles";

/** One line under the ring, so the model name is there the moment the donut is. */
const NAME_BAND_MIN = 56;
/** Share of a column left empty beside its ring once the row holds more than one model. */
const COLUMN_GUTTER = 0.08;

/**
 * The ring takes the largest square that fits above a name line. That line is
 * always reserved, even when the square would otherwise fill the frame, and any
 * further height under a narrower ring goes to the name too. The morph uses
 * the same split.
 */
export function heroSplit(width: number, height: number): { donutH: number; nameH: number } {
  const w = Math.max(width, 0);
  const h = Math.max(height, 0);
  const band = Math.min(NAME_BAND_MIN, h * 0.22);
  const donutH = Math.min(w, Math.max(0, h - band));
  return { donutH, nameH: Math.max(0, h - donutH) };
}

/** Cell `i` of `count` equal columns across a frame of this width (count may be fractional while a column slides in). */
export const heldCell = (width: number, count: number, i: number) => ({ left: (i * width) / count, width: width / count });

/**
 * One held column: ring, name band, caption size, and how far the block sits
 * from the top. `spread` is 0 with a single model (the morph's frame, ring at
 * the top) and 1 once there are several: rings get a gutter and, with their
 * names, are centered in the column. The gallery flight starts from this.
 */
export function heldColumn(cellWidth: number, height: number, spread: number, names: readonly string[]) {
  const { donutH, nameH } = heroSplit(cellWidth * (1 - COLUMN_GUTTER * spread), height);
  const nameSize = Math.min(...names.map((n) => nameFontSize(n, cellWidth, nameH)));
  const top = spread * Math.max(0, (height - donutH - nameSize * NAME_LEADING) / 2);
  return { donutH, nameH, nameSize, top };
}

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
  const spread = Math.min(Math.max(count - 1, 0), 1);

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
            const names = models.slice(0, state.to + 1).map(paperName);
            const { donutH, nameH, nameSize, top } = heldColumn(cell.width, H, spread, names);
            return (
              <div
                key={model.key}
                data-held-model={model.key}
                className="absolute flex flex-col"
                style={{ left: cell.left, top, width: cell.width, height: H - top, opacity }}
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
                <div className="grid shrink-0 content-start" style={{ height: nameH - top }}>
                  <ModelName profile={model} large size={nameSize} />
                </div>
              </div>
            );
          })}
      </div>
    </div>
  );
}
