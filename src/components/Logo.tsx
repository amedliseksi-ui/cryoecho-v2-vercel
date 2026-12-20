/**
 * CryoEcho v2 — Winterfest Alpine Beacon Emblem
 * Crisp geometric diamond, subtle pine-evergreen inner ridge,
 * dual local echo arcs, and flare-vermilion pinpoint core.
 */
export function LogoMark({ size = 34, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      role="img"
      aria-label="CryoEcho v2"
    >
      <rect
        x="2"
        y="2"
        width="44"
        height="44"
        rx="10"
        fill="var(--logo-bg)"
        stroke="var(--logo-border)"
        strokeWidth="1.5"
      />
      <path d="M24 8V11.5M24 36.5V40M8 24H11.5M36.5 24H40" stroke="var(--logo-tick)" strokeWidth="1.4" strokeLinecap="round" />
      <path
        d="M24 12L36 24L24 36L12 24Z"
        stroke="var(--logo-ink)"
        strokeWidth="1.7"
        strokeLinejoin="round"
        fill="var(--logo-fill)"
      />
      {/* Subtle pine-evergreen inner facet for Winterfest */}
      <path
        d="M24 17.2L29.2 24L24 30.8L18.8 24Z"
        stroke="#3f8f65"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path d="M29.4 18.6A7.6 7.6 0 0 1 31.6 24" stroke="var(--accent)" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M18.6 29.4A7.6 7.6 0 0 1 16.4 24" stroke="var(--accent)" strokeOpacity="0.65" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="24" cy="24" r="3.4" fill="var(--flare)" />
      <circle cx="24" cy="24" r="1.2" fill="#fff4ed" />
    </svg>
  );
}

export function LogoWordmark({ size = 32 }: { size?: number }) {
  return (
    <span className="inline-flex select-none items-center gap-2.5">
      <LogoMark size={size} />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[1.15rem] tracking-[0.06em] text-[var(--ink)]">
          <span className="font-semibold">CRYO</span>
          <span className="font-normal text-[var(--accent)]">ECHO</span>
          <span className="ml-1.5 rounded bg-[var(--pine-soft)] px-1.5 py-0.5 font-mono text-[0.62rem] font-semibold tracking-normal text-[var(--pine)]">
            v2
          </span>
        </span>
        <span className="mt-0.5 font-mono text-[0.6rem] uppercase tracking-[0.12em] text-[var(--muted-faint)]">
          Winterfest Rescue
        </span>
      </span>
    </span>
  );
}
