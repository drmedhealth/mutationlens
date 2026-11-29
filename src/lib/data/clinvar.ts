import { z } from "zod";

import { toOneLetter } from "@/lib/variant/aminoAcids";

import type { ResolvedVariant } from "./ensembl";
import { fetchData, type FetchLike } from "./http";

/**
 * ClinVar through NCBI E-utilities (CORS-enabled). MutationLens reports ClinVar's aggregate
 * germline classification exactly as published, with its review status as stars, and never
 * re-classifies anything.
 */

export const EUTILS_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const TOOL = "tool=mutationlens";

/** ClinVar's review-status-to-stars mapping (ncbi.nlm.nih.gov/clinvar/docs/review_status). */
export function reviewStars(status: string | null | undefined): number {
  const s = (status ?? "").toLowerCase();
  if (s.includes("practice guideline")) return 4;
  if (s.includes("expert panel")) return 3;
  if (s.includes("multiple submitters") && s.includes("no conflicts")) return 2;
  if (s.includes("conflicting")) return 1;
  if (s.includes("single submitter")) return 1;
  return 0;
}

const SummaryDocSchema = z
  .object({
    uid: z.string(),
    accession: z.string().optional(),
    title: z.string().default(""),
    germline_classification: z
      .object({
        description: z.string().default(""),
        review_status: z.string().default(""),
        last_evaluated: z.string().default(""),
        trait_set: z.array(z.object({ trait_name: z.string().default("") }).loose()).default([]),
      })
      .loose()
      .optional(),
    variation_set: z
      .array(
        z
          .object({
            variation_name: z.string().default(""),
            cdna_change: z.string().default(""),
            canonical_spdi: z.string().default(""),
          })
          .loose(),
      )
      .default([]),
    genes: z.array(z.object({ symbol: z.string().default("") }).loose()).default([]),
    molecular_consequence_list: z.array(z.string()).default([]),
  })
  .loose();

export interface ClinVarRecord {
  uid: string;
  /** VCV accession, e.g. VCV000012374. */
  accession: string;
  title: string;
  classification: string;
  reviewStatus: string;
  stars: number;
  lastEvaluated: string | null;
  conditions: string[];
  cdna: string | null;
  spdi: string | null;
  /** Parsed from the title: "(p.Arg175His)" -> {ref R, pos 175, alt H}. */
  protein: { ref: string; pos: number; alt: string; hgvs: string } | null;
  genes: string[];
  url: string;
  /** "eutils" normally; "myvariant" when built from the fallback. */
  via: "eutils" | "myvariant";
}

const TITLE_PROTEIN = /\(p\.([A-Z][a-z]{2})(\d+)([A-Z][a-z]{2}|Ter|=)\)/;

export function parseTitleProtein(title: string): ClinVarRecord["protein"] {
  const m = TITLE_PROTEIN.exec(title);
  if (!m) return null;
  const ref = toOneLetter(m[1] ?? "");
  const alt = m[3] === "=" ? ref : toOneLetter(m[3] ?? "");
  if (!ref || !alt) return null;
  return { ref, pos: Number(m[2]), alt, hgvs: `p.${m[1]}${m[2]}${m[3]}` };
}

function clinvarUrl(uid: string): string {
  return `https://www.ncbi.nlm.nih.gov/clinvar/variation/${uid}/`;
}

/** Normalises an esummary JSON payload into records, in the order NCBI returned them. */
export function normalizeClinVarSummary(json: unknown): ClinVarRecord[] {
  if (!json || typeof json !== "object") return [];
  const result = (json as { result?: Record<string, unknown> }).result;
  const uids = Array.isArray(result?.uids) ? (result.uids as unknown[]) : [];
  const out: ClinVarRecord[] = [];
  for (const uid of uids) {
    if (typeof uid !== "string") continue;
    const parsed = SummaryDocSchema.safeParse(result?.[uid]);
    if (!parsed.success) continue;
    const doc = parsed.data;
    const gc = doc.germline_classification;
    const vs = doc.variation_set[0];
    const lastEvaluated = gc?.last_evaluated ? (gc.last_evaluated.split(" ")[0] ?? null) : null;
    out.push({
      uid,
      accession: doc.accession ?? `VCV${uid.padStart(9, "0")}`,
      title: doc.title,
      classification: gc?.description || "Not provided",
      reviewStatus: gc?.review_status ?? "",
      stars: reviewStars(gc?.review_status),
      lastEvaluated: lastEvaluated ? lastEvaluated.replaceAll("/", "-") : null,
      conditions: [...new Set((gc?.trait_set ?? []).map((t) => t.trait_name).filter(Boolean))],
      cdna: vs?.cdna_change || null,
      spdi: vs?.canonical_spdi || null,
      protein: parseTitleProtein(doc.title),
      genes: doc.genes.map((g) => g.symbol).filter(Boolean),
      url: clinvarUrl(uid),
      via: "eutils",
    });
  }
  return out;
}

/** VCF -> SPDI position/ref/alt (0-based, common prefix trimmed), as ClinVar reports it. */
export function vcfToSpdiParts(pos: number, ref: string, alt: string): [number, string, string] {
  let p = 0;
  while (p < ref.length && p < alt.length && ref[p] === alt[p]) p++;
  return [pos - 1 + p, ref.slice(p), alt.slice(p)];
}

/**
 * Picks the ClinVar record for exactly this allele: SPDI first, then the cDNA change on the
 * MANE transcript, then a unique protein change. Never guesses between alleles at one site.
 */
export function matchClinVarRecord(
  records: readonly ClinVarRecord[],
  variant: ResolvedVariant,
): ClinVarRecord | null {
  if (variant.vcf) {
    const [p, r, a] = vcfToSpdiParts(variant.vcf.pos, variant.vcf.ref, variant.vcf.alt);
    const bySpdi = records.find((rec) => {
      const parts = rec.spdi?.split(":");
      return parts?.length === 4 && Number(parts[1]) === p && parts[2] === r && parts[3] === a;
    });
    if (bySpdi) return bySpdi;
  }
  if (variant.hgvsc) {
    const c = variant.hgvsc.replace(/(del|dup)[ACGT]+$/, "$1");
    const byCdna = records.find((rec) => {
      const cdna = rec.cdna?.replace(/(del|dup)[ACGT]+$/, "$1");
      return cdna === c && (!variant.maneSelect || rec.title.startsWith(variant.maneSelect));
    });
    if (byCdna) return byCdna;
  }
  if (variant.hgvsp) {
    const tag = `(${variant.hgvsp})`;
    const byProtein = records.filter((rec) => rec.title.includes(tag));
    if (byProtein.length === 1) return byProtein[0] ?? null;
  }
  return null;
}

interface ESearchResult {
  esearchresult?: { idlist?: string[]; count?: string };
}

async function esearch(term: string, retmax: number, opts: Opts): Promise<string[]> {
  const url = `${EUTILS_BASE}/esearch.fcgi?db=clinvar&retmode=json&retmax=${retmax}&${TOOL}&term=${encodeURIComponent(term)}`;
  const json = await fetchData<ESearchResult>(url, { source: "clinvar", ...opts });
  return json?.esearchresult?.idlist ?? [];
}

async function esummary(ids: readonly string[], opts: Opts): Promise<ClinVarRecord[]> {
  if (ids.length === 0) return [];
  const url = `${EUTILS_BASE}/esummary.fcgi?db=clinvar&retmode=json&${TOOL}&id=${ids.join(",")}`;
  return normalizeClinVarSummary(await fetchData<unknown>(url, { source: "clinvar", ...opts }));
}

interface Opts {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

/** Looks up ClinVar records within a few bases of the variant and returns the exact match. */
export async function fetchClinVarForVariant(
  variant: ResolvedVariant,
  opts: Opts = {},
): Promise<ClinVarRecord | null> {
  if (!variant.vcf) return null;
  const chrom = variant.vcf.chrom === "MT" ? "MT" : variant.vcf.chrom;
  const start = Math.max(1, variant.vcf.pos - 2);
  const end = variant.vcf.pos + Math.max(variant.vcf.ref.length, 1) + 2;
  const ids = await esearch(`${chrom}[chr] AND ${start}:${end}[chrpos38]`, 60, opts);
  const records = await esummary(ids, opts);
  return matchClinVarRecord(records, variant);
}

/** ClinVar term for pathogenic / likely pathogenic missense variants in one gene. */
export function nearbyTerm(gene: string): string {
  return `${gene}[gene] AND ("clinsig pathogenic"[prop] OR "clinsig likely pathogenic"[prop]) AND "missense variant"[molecular consequence] AND single_gene[prop]`;
}

export interface NearbyVariant {
  uid: string;
  pos: number;
  ref: string;
  alt: string;
  hgvs: string;
  classification: string;
  stars: number;
  url: string;
}

/**
 * Keeps records whose protein change fits the UniProt sequence (the residue at that position
 * really is the stated reference), so a different isoform's numbering can't mark the wrong
 * residue on the structure.
 */
export function nearbyFromRecords(
  records: readonly ClinVarRecord[],
  sequence: string,
): NearbyVariant[] {
  const out: NearbyVariant[] = [];
  const seen = new Set<string>();
  for (const rec of records) {
    const p = rec.protein;
    if (!p || p.ref === p.alt || p.alt === "*") continue;
    if (sequence[p.pos - 1] !== p.ref) continue;
    const key = `${p.pos}${p.alt}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      uid: rec.uid,
      pos: p.pos,
      ref: p.ref,
      alt: p.alt,
      hgvs: p.hgvs,
      classification: rec.classification,
      stars: rec.stars,
      url: rec.url,
    });
  }
  return out.sort((a, b) => a.pos - b.pos);
}

export const NEARBY_LIMIT = 400;

export async function fetchNearbyPathogenic(
  gene: string,
  sequence: string,
  opts: Opts = {},
): Promise<{ variants: NearbyVariant[]; truncated: boolean }> {
  const ids = await esearch(nearbyTerm(gene), NEARBY_LIMIT, opts);
  // esummary accepts long id lists, but a URL over ~8 KB is risky; batch by 200.
  const records: ClinVarRecord[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    records.push(...(await esummary(ids.slice(i, i + 200), opts)));
  }
  return { variants: nearbyFromRecords(records, sequence), truncated: ids.length >= NEARBY_LIMIT };
}
