interface ProviderIconProps {
  /** URL of the logo image (e.g. an imported SVG from `src/assets/providers/`). */
  src: string;
  /** Accessible name for the logo, e.g. "OpenAI". Required; announced by screen readers. */
  alt: string;
  /** Outer diameter of the badge in pixels. Defaults to 40. Ignored when `fill` is set. */
  size?: number;
  /**
   * Scale of the artwork inside the badge. 1 keeps the file's own margins.
   * Larger values bleed to the circular clip so a padded asset fills the badge.
   */
  glyphScale?: number;
  /** Fill the parent box instead of using `size`. The parent owns the diameter. */
  fill?: boolean;
}

/**
 * Round, static badge showing a provider logo on a light background with a
 * subtle neutral border. Decorative container only: no text, hover state,
 * animation, or button semantics.
 *
 * The logo fills the badge box; official provider assets (e.g. OpenAI's
 * Blossom) already include generous built-in margins, which provides the
 * internal padding around the mark. The artwork is drawn in black so a
 * brand color never competes with the value colors.
 */
export function ProviderIcon({ src, alt, size = 40, glyphScale = 1, fill = false }: ProviderIconProps) {
  return (
    <span
      className={`${fill ? "flex h-full w-full" : "inline-flex"} shrink-0 items-center justify-center overflow-hidden rounded-full border border-neutral-200 bg-white`}
      style={fill ? undefined : { width: size, height: size }}
    >
      <img
        src={src}
        alt={alt}
        width={fill ? undefined : size}
        height={fill ? undefined : size}
        draggable={false}
        className="block select-none"
        style={{
          width: `${glyphScale * 100}%`,
          height: `${glyphScale * 100}%`,
          maxWidth: "none",
          flex: "none",
          objectFit: "contain",
          filter: "brightness(0)",
        }}
      />
    </span>
  );
}

export default ProviderIcon;
