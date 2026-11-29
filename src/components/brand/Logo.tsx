import { BRAND } from "@/lib/config/site";

/**
 * The MutationLens mark: a two-strand helix under a lens, with one pink "changed" rung.
 * Part of the owner's "Lens" family in the blue / yellow / pink poster palette.
 */
export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden="true" focusable="false">
      <rect width="40" height="40" rx="11" fill="rgb(var(--c-primary))" />
      <path
        d="M10 6c10 6 10 10 0 16s-10 10 0 12"
        fill="none"
        stroke="rgb(var(--c-surface))"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M22 6c-10 6-10 10 0 16s10 10 0 12"
        fill="none"
        stroke="rgb(var(--c-sky-soft))"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <rect x="11" y="9.5" width="10" height="2" rx="1" fill="rgb(var(--c-surface))" />
      <rect x="9" y="26.5" width="9" height="2" rx="1" fill="rgb(var(--c-surface))" />
      <rect x="12" y="13.6" width="8" height="2.4" rx="1.2" fill="rgb(var(--c-pop))" />
      <circle
        cx="25.5"
        cy="22"
        r="7"
        fill="rgb(var(--c-sun) / 0.3)"
        stroke="rgb(var(--c-sun))"
        strokeWidth="3"
      />
      <rect
        x="29.6"
        y="26.8"
        width="4"
        height="8.5"
        rx="2"
        transform="rotate(-45 31.6 31)"
        fill="rgb(var(--c-pop))"
      />
    </svg>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      {!compact && (
        <span className="font-display text-[19px] font-extrabold tracking-[-0.03em] text-ink">
          Mutation<span className="text-primary">Lens</span>
          <span className="sr-only"> ({BRAND.tagline})</span>
        </span>
      )}
    </span>
  );
}
