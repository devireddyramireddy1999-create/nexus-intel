import { cn } from "@/lib/utils";

/**
 * The NEXUS "Slipstream" mark: italic N with a red diagonal and three speed lines.
 * Same geometry as public/logo.svg, without the background, so it sits on any surface.
 */
export function LogoMark({ className, title = "NEXUS" }: { className?: string; title?: string }) {
  return (
    <svg viewBox="40 120 340 272" className={cn("shrink-0", className)} role="img" aria-label={title}>
      <g transform="translate(256 256) skewX(-14) translate(-256 -256)">
        <rect x="152" y="132" width="64" height="248" fill="#F2F4F8" />
        <rect x="296" y="132" width="64" height="248" fill="#F2F4F8" />
        <polygon points="152,132 216,132 360,380 296,380" fill="#D70A1F" />
      </g>
      <rect x="52" y="212" width="74" height="13" fill="#D70A1F" />
      <rect x="74" y="248" width="52" height="13" fill="#F2F4F8" />
      <rect x="96" y="284" width="30" height="13" fill="#D70A1F" />
    </svg>
  );
}

/**
 * The NEXUS wordmark: the Slipstream mark *is* the N, followed by "EXUS", so it reads as one word
 * (not "N NEXUS"). Sized in em, so it scales with the surrounding font size.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="NEXUS"
      className={cn("inline-flex items-baseline font-display font-extrabold italic leading-none tracking-tight text-white", className)}
    >
      {/* Cropped exactly to the N and its speed lines (no padding). 0.69em = Saira's capital height at
          the wrapper's size; as a flex baseline item its bottom edge sits on the text baseline. The right
          margin is the gap before EXUS. */}
      <svg viewBox="52 132 339 248" aria-hidden className="h-[0.69em] w-auto shrink-0" style={{ marginRight: "-0.03em" }}>
        <g transform="translate(256 256) skewX(-14) translate(-256 -256)">
          <rect x="152" y="132" width="64" height="248" fill="#F2F4F8" />
          <rect x="296" y="132" width="64" height="248" fill="#F2F4F8" />
          <polygon points="152,132 216,132 360,380 296,380" fill="#D70A1F" />
        </g>
        <rect x="52" y="212" width="74" height="13" fill="#D70A1F" />
        <rect x="74" y="248" width="52" height="13" fill="#F2F4F8" />
        <rect x="96" y="284" width="30" height="13" fill="#D70A1F" />
      </svg>
      {/* EXUS smaller than the logo-N, so the N leads like a race number. */}
      <span aria-hidden className="text-[0.78em]">EXUS</span>
    </span>
  );
}
