import { z } from "zod";

import { SourceError, fetchData, type FetchLike } from "./http";

/** gnomAD v4 GraphQL (CORS-enabled POST). Allele counts from exomes and genomes. */

export const GNOMAD_API = "https://gnomad.broadinstitute.org/api";
export const GNOMAD_DATASET = "gnomad_r4";

const COHORT = "{ ac an af homozygote_count }";
export const GNOMAD_QUERY_BY_ID = `query MutationLensVariant($id: String!) { variant(variantId: $id, dataset: ${GNOMAD_DATASET}) { variant_id rsids exome ${COHORT} genome ${COHORT} } }`;
export const GNOMAD_QUERY_BY_RSID = `query MutationLensRsid($rsid: String!) { variant(rsid: $rsid, dataset: ${GNOMAD_DATASET}) { variant_id rsids exome ${COHORT} genome ${COHORT} } }`;

const CohortSchema = z
  .object({
    ac: z.number().nullable().optional(),
    an: z.number().nullable().optional(),
    af: z.number().nullable().optional(),
    homozygote_count: z.number().nullable().optional(),
  })
  .nullable()
  .optional();

const ResponseSchema = z.object({
  data: z
    .object({
      variant: z
        .object({
          variant_id: z.string(),
          rsids: z.array(z.string()).nullable().optional(),
          exome: CohortSchema,
          genome: CohortSchema,
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  errors: z.array(z.object({ message: z.string() }).loose()).optional(),
});

export interface Cohort {
  ac: number;
  an: number;
  af: number;
  homozygotes: number;
}

export interface PopulationFrequency {
  via: "gnomad" | "myvariant";
  variantId: string | null;
  exome: Cohort | null;
  genome: Cohort | null;
  /** Exome + genome combined (AC sum / AN sum), or the single available af. */
  combinedAf: number | null;
  /** True when gnomAD answered and the variant is absent from it. */
  absent: boolean;
  url: string | null;
}

function cohort(c: z.infer<typeof CohortSchema>): Cohort | null {
  if (!c || typeof c.an !== "number" || c.an === 0) return null;
  const ac = c.ac ?? 0;
  return { ac, an: c.an, af: c.af ?? ac / c.an, homozygotes: c.homozygote_count ?? 0 };
}

export function combineAf(exome: Cohort | null, genome: Cohort | null): number | null {
  const an = (exome?.an ?? 0) + (genome?.an ?? 0);
  if (an === 0) return null;
  return ((exome?.ac ?? 0) + (genome?.ac ?? 0)) / an;
}

export function gnomadUrl(variantId: string): string {
  return `https://gnomad.broadinstitute.org/variant/${encodeURIComponent(variantId)}?dataset=${GNOMAD_DATASET}`;
}

/** Normalises a gnomAD response; "Variant not found" becomes an `absent` result, not an error. */
export function normalizeGnomad(json: unknown): PopulationFrequency {
  const parsed = ResponseSchema.safeParse(json);
  if (!parsed.success)
    throw new SourceError("gnomad", "invalid", "Unexpected response from gnomAD.");
  const v = parsed.data.data?.variant;
  if (!v) {
    const message = parsed.data.errors?.[0]?.message ?? "";
    if (/not found/i.test(message) || !message) {
      return {
        via: "gnomad",
        variantId: null,
        exome: null,
        genome: null,
        combinedAf: null,
        absent: true,
        url: null,
      };
    }
    throw new SourceError("gnomad", "http", message);
  }
  const exome = cohort(v.exome);
  const genome = cohort(v.genome);
  return {
    via: "gnomad",
    variantId: v.variant_id,
    exome,
    genome,
    combinedAf: combineAf(exome, genome),
    absent: !exome && !genome,
    url: gnomadUrl(v.variant_id),
  };
}

interface Opts {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

export const GNOMAD_QUERY_REGION = `query MutationLensRegion($chrom: String!, $start: Int!, $stop: Int!) { region(chrom: $chrom, start: $start, stop: $stop, reference_genome: GRCh38) { variants(dataset: ${GNOMAD_DATASET}) { variant_id transcript_id hgvsc hgvsp exome ${COHORT} genome ${COHORT} } } }`;

const RegionSchema = z.object({
  data: z
    .object({
      region: z
        .object({
          variants: z.array(
            z
              .object({
                variant_id: z.string(),
                transcript_id: z.string().nullable().optional(),
                hgvsc: z.string().nullable().optional(),
                hgvsp: z.string().nullable().optional(),
                exome: CohortSchema,
                genome: CohortSchema,
              })
              .loose(),
          ),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
});

/** What the region match needs to know about our variant. */
export interface IndelQuery {
  chrom: string;
  pos: number;
  ref: string;
  alt: string;
  transcriptId: string | null;
  hgvsc: string | null;
  hgvsp: string | null;
}

/** "c.5266dupC" and "c.5266dup" describe the same change. */
function bareHgvs(h: string | null | undefined): string | null {
  return h ? h.replace(/(del|dup)[ACGT]+$/, "$1") : null;
}

/**
 * Finds an indel in a gnomAD region listing. Ensembl's VCF string for an indel is not always
 * left-aligned like gnomAD's IDs (CFTR p.F508del is 7-117559592-CTTT-C in VEP but
 * 7-117559590-ATCT-A in gnomAD), so we match on the same transcript, the same net length change,
 * and the same cDNA or protein HGVS, and accept only a unique match.
 */
export function matchIndelInRegion(json: unknown, q: IndelQuery): PopulationFrequency | null {
  const parsed = RegionSchema.safeParse(json);
  const variants = parsed.success ? (parsed.data.data?.region?.variants ?? []) : [];
  const delta = q.alt.length - q.ref.length;
  const tx = q.transcriptId?.split(".")[0] ?? null;
  const ours = { c: bareHgvs(q.hgvsc), p: q.hgvsp };
  const hits = variants.filter((v) => {
    const [, , ref, alt] = v.variant_id.split("-");
    if (!ref || !alt || alt.length - ref.length !== delta) return false;
    if (tx && v.transcript_id && v.transcript_id.split(".")[0] !== tx) return false;
    return (
      (ours.c !== null && bareHgvs(v.hgvsc) === ours.c) || (ours.p !== null && v.hgvsp === ours.p)
    );
  });
  const hit = hits.length === 1 ? hits[0] : undefined;
  if (!hit) return null;
  const exome = cohort(hit.exome);
  const genome = cohort(hit.genome);
  if (!exome && !genome) return null;
  return {
    via: "gnomad",
    variantId: hit.variant_id,
    exome,
    genome,
    combinedAf: combineAf(exome, genome),
    absent: false,
    url: gnomadUrl(hit.variant_id),
  };
}

const ABSENT: PopulationFrequency = {
  via: "gnomad",
  variantId: null,
  exome: null,
  genome: null,
  combinedAf: null,
  absent: true,
  url: null,
};

/**
 * By variant id first; then by rsID when there is exactly one; then, for indels only, by a
 * small region query matched on HGVS (catches indel normalisation differences).
 */
export async function fetchGnomad(
  variantId: string | null,
  rsId: string | null,
  opts: Opts = {},
  indel: IndelQuery | null = null,
): Promise<PopulationFrequency> {
  let result: PopulationFrequency | null = null;
  if (variantId) {
    result = normalizeGnomad(
      await fetchData<unknown>(GNOMAD_API, {
        source: "gnomad",
        body: { query: GNOMAD_QUERY_BY_ID, variables: { id: variantId } },
        ...opts,
      }),
    );
    if (!result.absent) return result;
  }
  if (rsId) {
    try {
      const byRs = normalizeGnomad(
        await fetchData<unknown>(GNOMAD_API, {
          source: "gnomad",
          body: { query: GNOMAD_QUERY_BY_RSID, variables: { rsid: rsId } },
          ...opts,
        }),
      );
      if (!byRs.absent) return byRs;
    } catch (error) {
      // "Multiple variants found" for multi-allelic rsIDs: keep the by-id answer.
      if (!(error instanceof SourceError) || result === null) throw error;
    }
  }
  if (indel && indel.ref.length !== indel.alt.length) {
    const json = await fetchData<unknown>(GNOMAD_API, {
      source: "gnomad",
      body: {
        query: GNOMAD_QUERY_REGION,
        variables: {
          chrom: indel.chrom,
          start: Math.max(1, indel.pos - 30),
          stop: indel.pos + indel.ref.length + 30,
        },
      },
      ...opts,
    });
    const byRegion = matchIndelInRegion(json, indel);
    if (byRegion) return byRegion;
  }
  return result ?? ABSENT;
}

/** "0.0000041" -> "1 in 243,000"; tiny numbers read better as a ratio. */
export function formatAf(af: number | null): string {
  if (af === null) return "Not available";
  if (af === 0) return "0";
  if (af >= 0.01) return `${(af * 100).toFixed(af >= 0.1 ? 1 : 2)}%`;
  const oneIn = Math.round(1 / af);
  const rounded = oneIn >= 10_000 ? Math.round(oneIn / 1000) * 1000 : oneIn;
  return `1 in ${rounded.toLocaleString("en-US")}`;
}

export function formatAfScientific(af: number | null): string {
  if (af === null) return "n/a";
  if (af === 0) return "0";
  return af.toExponential(2);
}
