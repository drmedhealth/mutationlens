"use client";

import {
  CheckCircle2,
  CircleDashed,
  CloudOff,
  Loader2,
  MinusCircle,
  RefreshCw,
} from "lucide-react";

import type { Evidence, SourceState } from "@/lib/data/lookup";
import { SOURCES, type SourceId } from "@/lib/data/sources";

const ROWS: { key: keyof Omit<Evidence, "numbering">; source: SourceId; label: string }[] = [
  { key: "protein", source: "uniprot", label: "UniProt protein and features" },
  { key: "structure", source: "alphafold", label: "AlphaFold model" },
  { key: "alphamissense", source: "alphamissense", label: "AlphaMissense table" },
  { key: "clinvar", source: "clinvar", label: "ClinVar record" },
  { key: "gnomad", source: "gnomad", label: "gnomAD frequency" },
  { key: "nearby", source: "clinvar", label: "Nearby ClinVar variants" },
];

function Icon({ state }: { state: SourceState<unknown> }) {
  switch (state.status) {
    case "ok":
      return <CheckCircle2 aria-hidden className="size-4 text-ok" />;
    case "loading":
      return <Loader2 aria-hidden className="size-4 animate-spin text-primary" />;
    case "error":
      return <CloudOff aria-hidden className="size-4 text-warn" />;
    case "empty":
      return <MinusCircle aria-hidden className="size-4 text-muted" />;
    case "idle":
      return <CircleDashed aria-hidden className="size-4 text-muted" />;
  }
}

function word(state: SourceState<unknown>): string {
  switch (state.status) {
    case "ok":
      return state.via === "myvariant" ? "loaded (fallback: MyVariant.info)" : "loaded";
    case "loading":
      return "loading";
    case "error":
      return "source unavailable";
    case "empty":
      return "no data";
    case "idle":
      return "waiting";
  }
}

/** One line per source so it is always clear what loaded, what fell back and what is down. */
export function SourcesStatus({
  evidence,
  via,
  onRetry,
}: {
  evidence: Evidence;
  via: "ensembl" | "myvariant";
  onRetry: () => void;
}) {
  const anyError = ROWS.some((r) => evidence[r.key].status === "error");
  return (
    <section aria-labelledby="sources-title" className="card p-5" data-testid="sources-status">
      <h2 id="sources-title" className="text-lg">
        Data sources for this page
      </h2>
      <ul className="mt-3 space-y-1.5 text-sm">
        <li className="flex items-center gap-2">
          <CheckCircle2 aria-hidden className="size-4 text-ok" />
          <span className="flex-1">Variant resolution</span>
          <span className="text-xs text-muted">
            {via === "ensembl" ? SOURCES.ensembl.label : "MyVariant.info (fallback)"}
          </span>
        </li>
        {ROWS.map((r) => {
          const state = evidence[r.key] as SourceState<unknown>;
          return (
            <li key={r.key} className="flex items-center gap-2">
              <Icon state={state} />
              <span className="flex-1">{r.label}</span>
              <span className="text-xs text-muted">{word(state)}</span>
            </li>
          );
        })}
      </ul>
      {anyError && (
        <button type="button" className="btn-outline mt-4 btn-sm" onClick={onRetry}>
          <RefreshCw aria-hidden className="size-4" /> Retry unavailable sources
        </button>
      )}
      <p className="mt-3 text-xs text-muted">
        Responses are cached in memory for this tab only and requests are spaced politely. Nothing
        is stored.
      </p>
    </section>
  );
}
