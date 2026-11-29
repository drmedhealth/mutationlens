import { CloudOff, ExternalLink, Info } from "lucide-react";
import type { ReactNode } from "react";

import type { SourceState } from "@/lib/data/lookup";
import { SOURCES, type SourceId } from "@/lib/data/sources";
import { cn } from "@/lib/utils/cn";

/**
 * Frame for one evidence card. Handles the four non-success states the same way everywhere,
 * so a source outage is always labelled "source unavailable" and never looks like "no data".
 */
export function SourceCard<T>({
  title,
  source,
  state,
  children,
  className,
  tour,
  accent = "primary",
}: {
  title: string;
  source: SourceId;
  state: SourceState<T>;
  children: (data: T, via: SourceId, note: string | undefined) => ReactNode;
  className?: string;
  tour?: string;
  accent?: "primary" | "pop" | "sun" | "ok";
}) {
  const bar = { primary: "bg-primary", pop: "bg-pop", sun: "bg-sun", ok: "bg-ok" }[accent];
  return (
    <section
      className={cn("card relative overflow-hidden p-5", className)}
      aria-label={title}
      aria-busy={state.status === "loading" || state.status === "idle"}
      data-tour={tour}
      data-testid={`card-${source}`}
    >
      <span aria-hidden className={cn("absolute inset-x-0 top-0 h-1.5", bar)} />
      <h2 className="text-lg">{title}</h2>
      <div className="mt-3">
        {(state.status === "loading" || state.status === "idle") && (
          <div className="space-y-2" aria-hidden="true">
            <div className="skeleton h-6 w-3/5" />
            <div className="skeleton h-4 w-full" />
            <div className="skeleton h-4 w-4/5" />
          </div>
        )}
        {state.status === "loading" && <p className="sr-only">Loading {title}…</p>}
        {state.status === "error" && (
          <div
            className="flex gap-2.5 rounded-2xl border border-warn/40 bg-warn-soft p-3 text-sm"
            role="status"
          >
            <CloudOff aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />
            <div>
              <p className="font-bold">Source unavailable: {SOURCES[state.source].label}</p>
              <p className="mt-0.5 text-ink/80">
                {state.message} Everything else on this page still works.
              </p>
            </div>
          </div>
        )}
        {state.status === "empty" && (
          <p className="flex gap-2 text-sm text-ink/85">
            <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
            {state.message}
          </p>
        )}
        {state.status === "ok" && children(state.data, state.via, state.note)}
      </div>
      <p className="mt-4 border-t border-line/20 pt-2 text-[11.5px] text-muted">
        Source:{" "}
        <a
          href={SOURCES[state.status === "ok" ? state.via : source].homepage}
          target="_blank"
          rel="noreferrer"
        >
          {SOURCES[state.status === "ok" ? state.via : source].label}
          <ExternalLink aria-hidden className="ml-0.5 inline size-3" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>{" "}
        · {SOURCES[state.status === "ok" ? state.via : source].licence}
      </p>
    </section>
  );
}

/** ClinVar review stars, with a text equivalent. */
export function Stars({ n, className }: { n: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-0.5", className)}
      role="img"
      aria-label={`${n} of 4 review stars`}
    >
      {[0, 1, 2, 3].map((i) => (
        <svg key={i} viewBox="0 0 20 20" className="size-4" aria-hidden="true">
          <path
            d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.6L10 14.7l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"
            fill={i < n ? "rgb(var(--c-sun))" : "transparent"}
            stroke="rgb(var(--c-ink))"
            strokeWidth="1.2"
          />
        </svg>
      ))}
    </span>
  );
}

export function FallbackNote({ note }: { note: string | undefined }) {
  if (!note) return null;
  return (
    <p className="mt-3 rounded-xl border border-primary/25 bg-sky-soft px-3 py-2 text-xs text-ink">
      <span className="font-bold">Fallback in use. </span>
      {note}
    </p>
  );
}
