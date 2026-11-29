"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { ResolvedVariant } from "@/lib/data/ensembl";
import {
  EMPTY_EVIDENCE,
  isAborted,
  loadEvidence,
  resolveVariant,
  type Evidence,
  type ResolveFailure,
  type ResolveSuccess,
} from "@/lib/data/lookup";
import { parseVariantInput, variantQueryValue, type ParseResult } from "@/lib/variant/parse";

export type Phase = "idle" | "resolving" | "ready" | "failed";

export interface LookupView {
  parse: ParseResult | null;
  phase: Phase;
  resolution: ResolveSuccess | ResolveFailure | null;
  variant: ResolvedVariant | null;
  selected: number;
  evidence: Evidence;
  select: (index: number) => void;
  retry: () => void;
}

/**
 * Drives one lookup from the URL's query. Async results are stored with the key of the request
 * that produced them, and everything shown is derived from "does the stored key match the
 * current one", so a stale answer can never appear and no state is reset inside an effect.
 * Results live only in memory: nothing about what was looked up is written to storage.
 */
export function useLookup(query: string, initialAllele: string | null): LookupView {
  const parse = useMemo(() => (query.trim() ? parseVariantInput(query) : null), [query]);
  const [attempt, setAttempt] = useState(0);
  const lookupKey = parse?.ok ? `${variantQueryValue(parse.variant)}#${attempt}` : null;

  const [resolved, setResolved] = useState<{
    key: string;
    result: ResolveSuccess | ResolveFailure;
  } | null>(null);
  const [picked, setPicked] = useState<{ key: string; index: number } | null>(null);
  const [loaded, setLoaded] = useState<{ key: string; evidence: Evidence } | null>(null);

  useEffect(() => {
    if (!parse?.ok || !lookupKey) return;
    const abort = new AbortController();
    resolveVariant(parse.variant, { signal: abort.signal })
      .then((result) => {
        if (!abort.signal.aborted) setResolved({ key: lookupKey, result });
      })
      .catch((error: unknown) => {
        if (isAborted(error) || abort.signal.aborted) return;
        setResolved({
          key: lookupKey,
          result: {
            ok: false,
            outage: true,
            message: "Something went wrong while resolving the variant.",
            hint: "Try again in a moment.",
          },
        });
      });
    return () => abort.abort();
  }, [parse, lookupKey]);

  const resolution = resolved && resolved.key === lookupKey ? resolved.result : null;
  const phase: Phase = !lookupKey
    ? "idle"
    : !resolution
      ? "resolving"
      : resolution.ok
        ? "ready"
        : "failed";

  const selected = useMemo(() => {
    if (!resolution?.ok || !lookupKey) return 0;
    if (picked && picked.key === lookupKey) return picked.index;
    const index = initialAllele
      ? resolution.candidates.findIndex((c) => c.variantId === initialAllele)
      : -1;
    return index >= 0 ? index : 0;
  }, [resolution, lookupKey, picked, initialAllele]);

  const variant = resolution?.ok ? (resolution.candidates[selected] ?? null) : null;
  const evidenceKey = variant && lookupKey ? `${lookupKey}@${selected}` : null;

  useEffect(() => {
    if (!variant || !evidenceKey) return;
    const abort = new AbortController();
    loadEvidence(
      variant,
      (patch) => {
        if (abort.signal.aborted) return;
        setLoaded((prev) => ({
          key: evidenceKey,
          evidence: {
            ...(prev && prev.key === evidenceKey ? prev.evidence : EMPTY_EVIDENCE),
            ...patch,
          },
        }));
      },
      { signal: abort.signal },
    ).catch(() => undefined);
    return () => abort.abort();
  }, [variant, evidenceKey]);

  const evidence = loaded && loaded.key === evidenceKey ? loaded.evidence : EMPTY_EVIDENCE;

  const select = useCallback(
    (index: number) => {
      if (lookupKey) setPicked({ key: lookupKey, index });
    },
    [lookupKey],
  );
  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
    // Keep the allele choice across a retry.
    setPicked((p) => (p ? { ...p, key: p.key.replace(/#\d+$/, `#${attempt + 1}`) } : p));
  }, [attempt]);

  return { parse, phase, resolution, variant, selected, evidence, select, retry };
}
