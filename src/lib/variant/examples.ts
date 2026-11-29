/**
 * Example chips. Each is a well-known, heavily studied variant chosen to show a different
 * situation: a missense hotspot, an in-frame deletion, a frameshift, a common population
 * variant, an rsID and a cDNA change on a transcript. All are public reference data.
 */
export interface Example {
  query: string;
  label: string;
  /** Why it is a useful teaching example (no clinical claims). */
  why: string;
}

export const EXAMPLES: readonly Example[] = [
  { query: "TP53 p.R175H", label: "TP53 p.R175H", why: "Missense in a DNA-binding domain" },
  { query: "CFTR p.F508del", label: "CFTR p.F508del", why: "In-frame deletion" },
  { query: "BRCA1 c.5266dupC", label: "BRCA1 c.5266dupC", why: "Frameshift from a cDNA change" },
  { query: "KRAS p.G12D", label: "KRAS p.G12D", why: "Small GTPase, P-loop residue" },
  { query: "HBB p.E7V", label: "HBB p.E7V", why: "Classic textbook missense" },
  { query: "rs1801133", label: "rs1801133", why: "Common variant, high gnomAD frequency" },
  { query: "PAH p.R408W", label: "PAH p.R408W", why: "Enzyme catalytic domain" },
  { query: "NM_000546.6:c.743G>A", label: "NM_000546.6:c.743G>A", why: "Transcript cDNA notation" },
];

export function exploreHref(query: string): string {
  return `/explore?v=${encodeURIComponent(query)}`;
}
