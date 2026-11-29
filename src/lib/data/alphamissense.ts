import { fetchData, type FetchLike } from "./http";

/**
 * AlphaMissense substitution table from AlphaFold DB: one row per possible single amino-acid
 * change ("R175H,0.9927,LPath"). We keep the full matrix for the heat map and the exact
 * lookup, plus a per-position mean (AlphaMissense's own "average pathogenicity" view).
 */

export type AmClass = "likely_benign" | "ambiguous" | "likely_pathogenic";

/** Cheng et al. 2023 thresholds, also used by AlphaFold DB. */
export const AM_THRESHOLDS = { benign: 0.34, pathogenic: 0.564 } as const;

export function amClassOf(score: number): AmClass {
  if (score > AM_THRESHOLDS.pathogenic) return "likely_pathogenic";
  if (score < AM_THRESHOLDS.benign) return "likely_benign";
  return "ambiguous";
}

export const AM_CLASS_LABEL: Readonly<Record<AmClass, string>> = {
  likely_benign: "Likely benign",
  ambiguous: "Ambiguous",
  likely_pathogenic: "Likely pathogenic",
};

export interface AmProfile {
  /** Highest residue number seen. */
  length: number;
  /** Reference residue by position (1-based index; index 0 unused). */
  refs: string[];
  /** Mean score per position; NaN where the table has no row. */
  means: Float32Array;
  /** scores[pos][alt] */
  scores: Map<number, Map<string, number>>;
}

export function parseAmCsv(text: string): AmProfile {
  const scores = new Map<number, Map<string, number>>();
  const refs: string[] = [];
  let length = 0;
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Z])(\d+)([A-Z]),([0-9.]+)/.exec(line);
    if (!m) continue;
    const pos = Number(m[2]);
    const score = Number(m[4]);
    if (!Number.isFinite(score)) continue;
    let row = scores.get(pos);
    if (!row) {
      row = new Map();
      scores.set(pos, row);
    }
    row.set(m[3] ?? "", score);
    refs[pos] = m[1] ?? "";
    if (pos > length) length = pos;
  }
  const means = new Float32Array(length + 1).fill(Number.NaN);
  for (const [pos, row] of scores) {
    let sum = 0;
    for (const v of row.values()) sum += v;
    means[pos] = row.size > 0 ? sum / row.size : Number.NaN;
  }
  return { length, refs, means, scores };
}

export interface AmLookup {
  score: number;
  amClass: AmClass;
  positionMean: number | null;
  /** Rank of this substitution among the 19 possible at the position (1 = most damaging). */
  rank: number;
  of: number;
}

export function amLookup(
  profile: AmProfile,
  pos: number,
  ref: string,
  alt: string,
): AmLookup | null {
  const row = profile.scores.get(pos);
  if (!row || profile.refs[pos] !== ref) return null;
  const score = row.get(alt);
  if (score === undefined) return null;
  const sorted = [...row.values()].sort((a, b) => b - a);
  const mean = profile.means[pos];
  return {
    score,
    amClass: amClassOf(score),
    positionMean: mean === undefined || Number.isNaN(mean) ? null : mean,
    rank: sorted.indexOf(score) + 1,
    of: sorted.length,
  };
}

/** Mean of positional means over a window, for smoothed overviews and summaries. */
export function windowMean(profile: AmProfile, start: number, end: number): number | null {
  let sum = 0;
  let n = 0;
  for (let p = Math.max(1, start); p <= Math.min(profile.length, end); p++) {
    const v = profile.means[p];
    if (v !== undefined && !Number.isNaN(v)) {
      sum += v;
      n++;
    }
  }
  return n ? sum / n : null;
}

export async function fetchAlphaMissense(
  url: string,
  opts: { signal?: AbortSignal; fetchImpl?: FetchLike } = {},
): Promise<AmProfile | null> {
  const text = await fetchData<string>(url, {
    source: "alphamissense",
    as: "text",
    allowNotFound: true,
    ...opts,
  });
  if (!text) return null;
  const profile = parseAmCsv(text);
  return profile.length > 0 ? profile : null;
}
