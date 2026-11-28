import { useMemo, useState } from "react";
import Donut, { DOMINANT_BAND, DominantValue, mixPriorities } from "../../components/Donut";
import { ALL_MODELS, ALL_PHYSICIANS } from "./profiles";
import type { Profile } from "../../study/types";

/**
 * `#/dev/donut`: the hero and compact donut, scrubbed by hand.
 *
 *   ?from=<key>&to=<key>&t=<0..1>   one frozen frame
 */

const ALL: readonly Profile[] = [...ALL_MODELS, ...ALL_PHYSICIANS];
const byKey = (key: string | null, fallback: Profile) => ALL.find((p) => p.key === key) ?? fallback;

export default function DonutDev() {
  const q = new URLSearchParams(window.location.search);
  const [from, setFrom] = useState(byKey(q.get("from"), ALL_MODELS[0]).key);
  const [to, setTo] = useState(byKey(q.get("to"), ALL_MODELS[1]).key);
  const [t, setT] = useState(Number(q.get("t") ?? 0.5));
  const a = byKey(from, ALL[0]);
  const b = byKey(to, ALL[1]);
  const compact = useMemo(() => ALL_MODELS.slice(0, 6), []);

  const select = "rounded border border-line bg-white px-1.5 py-0.5 text-xs";
  return (
    <div className="flex h-screen w-screen flex-col gap-2 bg-canvas px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
        <label className="flex items-center gap-1">
          from
          <select className={select} value={from} onChange={(e) => setFrom(e.target.value)}>
            {ALL.map((p) => (
              <option key={p.key}>{p.key}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1">
          to
          <select className={select} value={to} onChange={(e) => setTo(e.target.value)}>
            {ALL.map((p) => (
              <option key={p.key}>{p.key}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1">
          t
          <input type="range" min={0} max={1} step={0.01} value={t} onChange={(e) => setT(Number(e.target.value))} className="w-32" />
          <span className="tabular-nums">{t.toFixed(2)}</span>
        </label>
      </div>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1">
          <Donut from={a.priorities} to={b.priorities} t={t} mode="hero" />
        </div>
        <div className="shrink-0" style={{ height: DOMINANT_BAND }}>
          <DominantValue priorities={mixPriorities(a.priorities, b.priorities, t)} />
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap items-end justify-center gap-3">
        {compact.map((p) => (
          <Donut key={p.key} from={p.priorities} to={p.priorities} t={0} mode="compact" size={56} />
        ))}
      </div>
    </div>
  );
}
