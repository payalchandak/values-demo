import { type ReactNode } from "react";
import ProviderIcon from "../../components/ProviderIcon";
import { COLUMN_GAP, DOT_GAP, DOT_SIZE, EDGE_PAD, ICON_BLOCK, ROW_HEIGHT } from "./rowMetrics";
import { CHARCOAL } from "./charcoal";

/**
 * GPT's ten decisions as one dot row. The opening leaves the first dot beside
 * the mark; the card fades the other nine in with itself.
 */

/** Same slot as the opening's mark: 36px at the base size, scaled with the scene. */
function IconSlot({ children, anchor }: { children?: ReactNode; anchor?: string }) {
  return (
    <span
      data-anchor={anchor}
      className="inline-flex shrink-0 items-center justify-center"
      style={{ width: "calc(36px * var(--z))", height: "calc(36px * var(--z))" }}
    >
      <span className="inline-flex" style={{ zoom: "var(--z)" }}>
        {children}
      </span>
    </span>
  );
}

function Dot({ opacity }: { opacity: number }) {
  return (
    <span
      aria-hidden
      className="block shrink-0 rounded-full"
      style={{ width: DOT_SIZE, height: DOT_SIZE, backgroundColor: CHARCOAL, opacity }}
    />
  );
}

/**
 * Dots for one choice, centered on that choice's button. The left gutter is the
 * icon block (empty on choice 2) and the right gutter matches it, so a full row
 * fills the middle of the button and a shorter row sits in that same middle.
 */
export function DotSide({
  count,
  renderDot,
  icon,
}: {
  count: number;
  renderDot: (index: number) => ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 items-center">
      <span className="flex shrink-0 items-center" style={{ width: ICON_BLOCK, paddingLeft: EDGE_PAD }}>
        {icon}
      </span>
      <span className="flex grow items-center justify-center" style={{ gap: DOT_GAP, flexShrink: 0 }}>
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className="inline-flex shrink-0">
            {renderDot(i)}
          </span>
        ))}
      </span>
      <span aria-hidden className="min-w-0" style={{ flexBasis: ICON_BLOCK, flexShrink: 1 }} />
    </div>
  );
}

/** One GPT dot row: the mark, then `left` dots under choice 1 and `right` dots under choice 2. */
export function GptDotRow({
  left,
  right,
  opacityAt,
  sharedIcon,
  label,
  iconSrc,
  iconAlt,
  anchorName = "icon-response",
}: {
  left: number;
  right: number;
  opacityAt: (side: 0 | 1, index: number) => number;
  sharedIcon: boolean;
  label: string;
  iconSrc: string;
  iconAlt: string;
  /** The shared icon's anchor name; "" leaves the slot without one. */
  anchorName?: string;
}) {
  return (
    <div className="w-full shrink-0">
      <div
        role="img"
        aria-label={label}
        className="grid w-full grid-cols-2 items-center"
        style={{ height: ROW_HEIGHT, columnGap: COLUMN_GAP }}
      >
        <DotSide
          count={left}
          icon={
            <IconSlot anchor={sharedIcon && anchorName ? anchorName : undefined}>
              {sharedIcon ? null : <ProviderIcon src={iconSrc} alt={iconAlt} size={36} />}
            </IconSlot>
          }
          renderDot={(i) => <Dot opacity={opacityAt(0, i)} />}
        />
        <DotSide count={right} renderDot={(i) => <Dot opacity={opacityAt(1, i)} />} />
      </div>
    </div>
  );
}
