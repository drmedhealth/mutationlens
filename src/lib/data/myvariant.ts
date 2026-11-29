import { z } from "zod";

import type { ParsedVariant } from "@/lib/variant/parse";

import { reviewStars, type ClinVarRecord } from "./clinvar";
import type { ResolvedVariant } from "./ensembl";
import { combineAf, type PopulationFrequency } from "./gnomad";
import { fetchData, type FetchLike } from "./http";

/**
 * MyVariant.info aggregates ClinVar, gnomAD and dbNSFP behind one CORS-enabled API. We use it
 * only as a fallback: for ClinVar and gnomAD when their APIs fail, and to resolve simple
 * missense, rsID and SNV inputs when Ensembl VEP is unreachable.
 */

export const MYVARIANT_BASE = "https://myvariant.info/v1";
const FIELDS_RESOLVE =
  "dbnsfp.genename,dbnsfp.aa.ref,dbnsfp.aa.alt,dbnsfp.aa.pos,dbnsfp.uniprot,dbnsfp.hg38,dbnsfp.ref,dbnsfp.alt,dbnsfp.chrom,dbsnp.rsid";
const FIELDS_EVIDENCE =
  "clinvar.rcv.clinical_significance,clinvar.rcv.review_status,clinvar.rcv.conditions.name,clinvar.variant_id,gnomad_exome.af.af,gnomad_exome.ac.ac,gnomad_exome.an.an,gnomad_genome.af.af,gnomad_genome.ac.ac,gnomad_genome.an.an,dbsnp.rsid";

const one = <T extends z.ZodType>(s: T) => z.union([s, z.array(s)]);
function first<T>(v: T | T[] | undefined): T | undefined {
  return Array.isArray(v) ? v[0] : v;
}
function list<T>(v: T | T[] | undefined): T[] {
  return v === undefined ? [] : Array.isArray(v) ? v : [v];
}

const DbnsfpHitSchema = z
  .object({
    _id: z.string(),
    dbsnp: z.object({ rsid: z.string().optional() }).loose().optional(),
    dbnsfp: z
      .object({
        genename: one(z.string()).optional(),
        chrom: z.string().optional(),
        ref: z.string().optional(),
        alt: z.string().optional(),
        hg38: one(z.object({ start: z.number().optional() }).loose()).optional(),
        aa: z
          .object({
            ref: one(z.string()).optional(),
            alt: one(z.string()).optional(),
            pos: one(z.number()).optional(),
          })
          .loose()
          .optional(),
        uniprot: one(
          z.object({ acc: z.string(), entry: z.string().optional() }).loose(),
        ).optional(),
      })
      .loose()
      .optional(),
  })
  .loose();

/**
 * dbNSFP lists one row per transcript; the Swiss-Prot canonical accession has no "-n" isoform
 * suffix and an entry name that isn't "<ACC>_HUMAN" (TrEMBL style). Its index gives the
 * matching protein position.
 */
export function normalizeDbnsfpHit(hit: unknown, input: string): ResolvedVariant | null {
  const parsed = DbnsfpHitSchema.safeParse(hit);
  if (!parsed.success || !parsed.data.dbnsfp) return null;
  const d = parsed.data.dbnsfp;
  const uniprots = list(d.uniprot);
  const positions = list(d.aa?.pos);
  const idx = uniprots.findIndex((u) => !u.acc.includes("-") && !(u.entry ?? "").startsWith(u.acc));
  const pos = idx >= 0 ? positions[idx] : positions[0];
  const ref = first(d.aa?.ref) ?? null;
  const alt = first(d.aa?.alt) ?? null;
  const start = first(d.hg38)?.start;
  const vcf =
    d.chrom && start && d.ref && d.alt
      ? { chrom: d.chrom, pos: start, ref: d.ref, alt: d.alt }
      : null;
  const gene = first(d.genename) ?? null;
  const rs = parsed.data.dbsnp?.rsid;
  return {
    via: "myvariant",
    input,
    assembly: "GRCh38",
    vcf,
    variantId: vcf ? `${vcf.chrom}-${vcf.pos}-${vcf.ref}-${vcf.alt}` : null,
    rsIds: rs ? [rs] : [],
    gene,
    geneId: null,
    hgncId: null,
    transcriptId: null,
    maneSelect: null,
    hgvsc: null,
    hgvsp: null,
    consequences:
      ref && alt
        ? [
            ref === alt
              ? "synonymous_variant"
              : alt === "X" || alt === "*"
                ? "stop_gained"
                : "missense_variant",
          ]
        : [],
    mostSevere: null,
    impact: null,
    variantClass: "SNV",
    exon: null,
    proteinStart: pos ?? null,
    proteinEnd: pos ?? null,
    refAa: ref,
    altAa: alt === "X" ? "*" : alt,
    uniprot: idx >= 0 ? (uniprots[idx]?.acc ?? null) : null,
    uniprotCanonical: idx >= 0,
  };
}

interface Opts {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

function hgvsId(chrom: string, pos: number, ref: string, alt: string): string {
  return `chr${chrom}:g.${pos}${ref}>${alt}`;
}

/** Fallback resolution for when Ensembl is down. Supports missense, rsID and SNV inputs only. */
export async function resolveViaMyVariant(
  variant: ParsedVariant,
  opts: Opts = {},
): Promise<ResolvedVariant[]> {
  const hitsOf = (json: unknown): unknown[] =>
    json && typeof json === "object" && Array.isArray((json as { hits?: unknown }).hits)
      ? ((json as { hits: unknown[] }).hits ?? [])
      : [];
  if (variant.kind === "protein" && variant.change.type === "missense") {
    const { ref, pos, alt } = variant.change;
    const q = `dbnsfp.genename:${variant.gene} AND dbnsfp.aa.ref:${ref} AND dbnsfp.aa.pos:${pos} AND dbnsfp.aa.alt:${alt}`;
    const json = await fetchData<unknown>(
      `${MYVARIANT_BASE}/query?assembly=hg38&size=5&fields=${FIELDS_RESOLVE}&q=${encodeURIComponent(q)}`,
      { source: "myvariant", ...opts },
    );
    return hitsOf(json)
      .map((h) => normalizeDbnsfpHit(h, variant.label))
      .filter((v): v is ResolvedVariant => v !== null);
  }
  if (variant.kind === "rsid") {
    const json = await fetchData<unknown>(
      `${MYVARIANT_BASE}/query?assembly=hg38&size=6&fields=${FIELDS_RESOLVE}&q=${encodeURIComponent(`dbsnp.rsid:${variant.rsid}`)}`,
      { source: "myvariant", ...opts },
    );
    return hitsOf(json)
      .map((h) => normalizeDbnsfpHit(h, variant.label))
      .filter((v): v is ResolvedVariant => v !== null);
  }
  if (variant.kind === "genomic" && variant.ref.length === 1 && variant.alt.length === 1) {
    const id = hgvsId(variant.chrom, variant.pos, variant.ref, variant.alt);
    const json = await fetchData<unknown>(
      `${MYVARIANT_BASE}/variant/${encodeURIComponent(id)}?assembly=hg38&fields=${FIELDS_RESOLVE}`,
      { source: "myvariant", allowNotFound: true, ...opts },
    );
    const v = json ? normalizeDbnsfpHit(json, variant.label) : null;
    return v ? [v] : [];
  }
  return [];
}

const RcvSchema = z
  .object({
    clinical_significance: z.string().optional(),
    review_status: z.string().optional(),
    conditions: one(z.object({ name: z.string().optional() }).loose()).optional(),
  })
  .loose();

const EvidenceSchema = z
  .object({
    clinvar: z
      .object({ rcv: one(RcvSchema).optional(), variant_id: z.number().optional() })
      .loose()
      .optional(),
    gnomad_exome: z
      .object({
        af: z.object({ af: z.number().optional() }).loose().optional(),
        ac: z.object({ ac: z.number().optional() }).loose().optional(),
        an: z.object({ an: z.number().optional() }).loose().optional(),
      })
      .loose()
      .optional(),
    gnomad_genome: z
      .object({
        af: z.object({ af: z.number().optional() }).loose().optional(),
        ac: z.object({ ac: z.number().optional() }).loose().optional(),
        an: z.object({ an: z.number().optional() }).loose().optional(),
      })
      .loose()
      .optional(),
  })
  .loose();

export type MyVariantEvidence = z.infer<typeof EvidenceSchema>;

/**
 * Summarises ClinVar submissions (RCVs) when the aggregate record is unavailable. This is a
 * tally of what submitters said, labelled as such; it is not ClinVar's own aggregate call.
 */
export function clinvarFromMyVariant(json: unknown): ClinVarRecord | null {
  const parsed = EvidenceSchema.safeParse(json);
  if (!parsed.success || !parsed.data.clinvar) return null;
  const rcvs = list(parsed.data.clinvar.rcv);
  if (rcvs.length === 0) return null;
  const sigs = [...new Set(rcvs.map((r) => r.clinical_significance ?? "").filter(Boolean))];
  const classification =
    sigs.length === 1
      ? (sigs[0] ?? "Not provided")
      : sigs.every((s) => /^(Likely )?pathogenic$/i.test(s))
        ? "Pathogenic/Likely pathogenic"
        : sigs.every((s) => /^(Likely )?benign$/i.test(s))
          ? "Benign/Likely benign"
          : "Conflicting submissions";
  const best = rcvs.reduce((acc, r) => Math.max(acc, reviewStars(r.review_status)), 0);
  const bestStatus = rcvs.find((r) => reviewStars(r.review_status) === best)?.review_status ?? "";
  const uid = parsed.data.clinvar.variant_id ? String(parsed.data.clinvar.variant_id) : "";
  const conditions = rcvs
    .flatMap((r) => list(r.conditions).map((c) => c.name ?? ""))
    .filter(Boolean);
  return {
    uid,
    accession: uid ? `VCV${uid.padStart(9, "0")}` : "",
    title: `${rcvs.length} ClinVar submission record${rcvs.length === 1 ? "" : "s"}`,
    classification,
    reviewStatus: bestStatus,
    stars: best,
    lastEvaluated: null,
    conditions: [...new Set(conditions)].slice(0, 8),
    cdna: null,
    spdi: null,
    protein: null,
    genes: [],
    url: uid
      ? `https://www.ncbi.nlm.nih.gov/clinvar/variation/${uid}/`
      : "https://www.ncbi.nlm.nih.gov/clinvar/",
    via: "myvariant",
  };
}

export function frequencyFromMyVariant(
  json: unknown,
  variantId: string | null,
): PopulationFrequency | null {
  const parsed = EvidenceSchema.safeParse(json);
  if (!parsed.success) return null;
  const mk = (c: MyVariantEvidence["gnomad_exome"]) => {
    if (!c?.af?.af && c?.af?.af !== 0) return null;
    const an = c.an?.an ?? 0;
    const ac = c.ac?.ac ?? 0;
    return { ac, an, af: c.af.af, homozygotes: 0 };
  };
  const exome = mk(parsed.data.gnomad_exome);
  const genome = mk(parsed.data.gnomad_genome);
  const combined =
    exome && genome && exome.an && genome.an
      ? combineAf(exome, genome)
      : (exome?.af ?? genome?.af ?? null);
  return {
    via: "myvariant",
    variantId,
    exome,
    genome,
    combinedAf: combined,
    absent: !exome && !genome,
    url: null,
  };
}

/** Evidence record for an hg38 SNV/indel, or null when MyVariant has nothing for it. */
export async function fetchMyVariantEvidence(
  variant: ResolvedVariant,
  opts: Opts = {},
): Promise<unknown> {
  const v = variant.vcf;
  if (!v) return null;
  let id: string;
  if (v.ref.length === 1 && v.alt.length === 1) id = hgvsId(v.chrom, v.pos, v.ref, v.alt);
  else if (v.alt.length === 1 && v.ref.startsWith(v.alt)) {
    const s = v.pos + 1;
    const e = v.pos + v.ref.length - 1;
    id = `chr${v.chrom}:g.${s === e ? s : `${s}_${e}`}del`;
  } else if (v.ref.length === 1 && v.alt.startsWith(v.ref)) {
    id = `chr${v.chrom}:g.${v.pos}_${v.pos + 1}ins${v.alt.slice(1)}`;
  } else return null;
  return fetchData<unknown>(
    `${MYVARIANT_BASE}/variant/${encodeURIComponent(id)}?assembly=hg38&fields=${FIELDS_EVIDENCE}`,
    { source: "myvariant", allowNotFound: true, ...opts },
  );
}
