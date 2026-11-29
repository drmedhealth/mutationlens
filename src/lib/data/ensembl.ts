import { z } from "zod";

import { toOneLetter } from "@/lib/variant/aminoAcids";
import type { ParsedVariant } from "@/lib/variant/parse";

import { SourceError, fetchData, type FetchLike } from "./http";

/**
 * Ensembl VEP resolves any supported input to GRCh38 coordinates and the consequence on the
 * MANE Select (or canonical) transcript, including the UniProt accession and protein position.
 */

export const ENSEMBL_BASE = "https://rest.ensembl.org";
const VEP_PARAMS = "canonical=1&mane=1&uniprot=1&hgvs=1&variant_class=1&vcf_string=1";

const TranscriptSchema = z
  .object({
    transcript_id: z.string(),
    gene_id: z.string().optional(),
    gene_symbol: z.string().optional(),
    hgnc_id: z.string().optional(),
    biotype: z.string().optional(),
    canonical: z.number().optional(),
    mane_select: z.string().optional(),
    hgvsc: z.string().optional(),
    hgvsp: z.string().optional(),
    amino_acids: z.string().optional(),
    protein_start: z.number().optional(),
    protein_end: z.number().optional(),
    consequence_terms: z.array(z.string()).default([]),
    impact: z.string().optional(),
    swissprot: z.array(z.string()).optional(),
    uniprot_isoform: z.array(z.string()).optional(),
    variant_allele: z.string().optional(),
    vcf_string: z.string().optional(),
    exon: z.string().optional(),
    intron: z.string().optional(),
    strand: z.number().optional(),
  })
  .loose();

const VepRecordSchema = z
  .object({
    input: z.string().optional(),
    id: z.string().optional(),
    seq_region_name: z.string(),
    start: z.number(),
    end: z.number(),
    allele_string: z.string(),
    assembly_name: z.string().optional(),
    most_severe_consequence: z.string().optional(),
    variant_class: z.string().optional(),
    vcf_string: z.union([z.string(), z.array(z.string())]).optional(),
    colocated_variants: z.array(z.object({ id: z.string().optional() }).loose()).optional(),
    transcript_consequences: z.array(TranscriptSchema).optional(),
  })
  .loose();

export const VepResponseSchema = z.array(VepRecordSchema);
export type VepResponse = z.infer<typeof VepResponseSchema>;
type VepTranscript = z.infer<typeof TranscriptSchema>;

export interface Vcf {
  chrom: string;
  pos: number;
  ref: string;
  alt: string;
}

/** One concrete allele with everything downstream sources need. */
export interface ResolvedVariant {
  /** Where the resolution came from: Ensembl VEP, or the MyVariant/dbNSFP fallback. */
  via: "ensembl" | "myvariant";
  input: string;
  assembly: "GRCh38";
  vcf: Vcf | null;
  /** "17-7675088-C-T" (gnomAD style), when known. */
  variantId: string | null;
  rsIds: string[];
  gene: string | null;
  geneId: string | null;
  hgncId: string | null;
  transcriptId: string | null;
  /** RefSeq MANE Select transcript, e.g. NM_000546.6. */
  maneSelect: string | null;
  /** "c.524G>A" without the transcript prefix. */
  hgvsc: string | null;
  /** "p.Arg175His" without the protein prefix. */
  hgvsp: string | null;
  consequences: string[];
  mostSevere: string | null;
  impact: string | null;
  variantClass: string | null;
  exon: string | null;
  proteinStart: number | null;
  proteinEnd: number | null;
  /** One-letter reference and alternate residues ("R", "H"); "-" for none, "X"/"*" for stop. */
  refAa: string | null;
  altAa: string | null;
  /** Canonical Swiss-Prot accession without version, e.g. P04637. */
  uniprot: string | null;
  /** True when Ensembl says the transcript encodes UniProt isoform -1 (the canonical one). */
  uniprotCanonical: boolean;
}

export function vepUrl(variant: ParsedVariant): string | null {
  switch (variant.kind) {
    case "rsid":
      return `${ENSEMBL_BASE}/vep/human/id/${encodeURIComponent(variant.rsid)}?${VEP_PARAMS}`;
    case "protein":
    case "coding":
    case "genomic":
      return `${ENSEMBL_BASE}/vep/human/hgvs/${encodeURIComponent(variant.hgvs)}?${VEP_PARAMS}`;
  }
}

function parseVcf(value: string | undefined): Vcf | null {
  if (!value) return null;
  const parts = value.split("-");
  if (parts.length !== 4) return null;
  const [chrom, pos, ref, alt] = parts;
  const n = Number(pos);
  if (!chrom || !ref || !alt || !Number.isInteger(n)) return null;
  return { chrom, pos: n, ref, alt };
}

function stripPrefix(hgvs: string | undefined): string | null {
  if (!hgvs) return null;
  const i = hgvs.indexOf(":");
  return i === -1 ? hgvs : hgvs.slice(i + 1);
}

function pickTranscript(transcripts: readonly VepTranscript[]): VepTranscript | null {
  const coding = transcripts.filter((t) => t.biotype === "protein_coding" || t.hgvsp);
  return (
    transcripts.find((t) => t.mane_select) ??
    coding.find((t) => t.canonical === 1) ??
    transcripts.find((t) => t.canonical === 1) ??
    coding[0] ??
    transcripts[0] ??
    null
  );
}

function parseAminoAcids(value: string | undefined): { ref: string | null; alt: string | null } {
  if (!value) return { ref: null, alt: null };
  const [ref, alt] = value.split("/");
  return { ref: ref ?? null, alt: alt ?? ref ?? null };
}

function accession(list: readonly string[] | undefined): string | null {
  const first = list?.[0];
  return first ? (first.split(".")[0] ?? null) : null;
}

/**
 * Turns a VEP response into resolved alleles. An rsID can carry several alternate alleles
 * (rs28934578 is C>A, C>G and C>T); each becomes its own candidate so the person can choose.
 */
export function normalizeVep(json: unknown, input: string): ResolvedVariant[] {
  const parsed = VepResponseSchema.safeParse(json);
  if (!parsed.success)
    throw new SourceError("ensembl", "invalid", "Unexpected response from Ensembl VEP.");
  const out: ResolvedVariant[] = [];
  for (const record of parsed.data) {
    const transcripts = record.transcript_consequences ?? [];
    const rsIds = (record.colocated_variants ?? [])
      .map((c) => c.id ?? "")
      .filter((id) => /^rs\d+$/.test(id));
    if (record.id && /^rs\d+$/.test(record.id) && !rsIds.includes(record.id))
      rsIds.unshift(record.id);

    const topVcfs = Array.isArray(record.vcf_string)
      ? record.vcf_string
      : record.vcf_string
        ? [record.vcf_string]
        : [];
    const allelesInRecord = [...new Set(transcripts.map((t) => t.variant_allele ?? ""))].filter(
      Boolean,
    );
    const alleles = allelesInRecord.length > 0 ? allelesInRecord : [null];

    for (const allele of alleles) {
      const forAllele =
        allele === null ? transcripts : transcripts.filter((t) => t.variant_allele === allele);
      const t = pickTranscript(forAllele);
      // VCF string: per-transcript when VEP gives it (indels), else the top-level one whose
      // alt matches this allele (SNVs of multi-allelic rsIDs), else the only one.
      const vcf =
        parseVcf(t?.vcf_string) ??
        parseVcf(
          topVcfs.find((v) => {
            const alt = v.split("-")[3];
            return allele !== null && alt !== undefined && (alt === allele || alt.endsWith(allele));
          }) ?? (topVcfs.length === 1 ? topVcfs[0] : undefined),
        );
      const aaPair = parseAminoAcids(t?.amino_acids);
      const iso = t?.uniprot_isoform?.[0] ?? null;
      const uniprot = accession(t?.swissprot) ?? (iso ? (iso.split("-")[0] ?? null) : null);
      out.push({
        via: "ensembl",
        input: record.input ?? input,
        assembly: "GRCh38",
        vcf,
        variantId: vcf ? `${vcf.chrom}-${vcf.pos}-${vcf.ref}-${vcf.alt}` : null,
        rsIds,
        gene: t?.gene_symbol ?? null,
        geneId: t?.gene_id ?? null,
        hgncId: t?.hgnc_id ?? null,
        transcriptId: t?.transcript_id ?? null,
        maneSelect: t?.mane_select ?? null,
        hgvsc: stripPrefix(t?.hgvsc),
        hgvsp: stripPrefix(t?.hgvsp),
        consequences: t?.consequence_terms ?? [],
        mostSevere: record.most_severe_consequence ?? null,
        impact: t?.impact ?? null,
        variantClass: record.variant_class ?? null,
        exon: t?.exon ?? null,
        proteinStart: t?.protein_start ?? null,
        proteinEnd: t?.protein_end ?? t?.protein_start ?? null,
        refAa: aaPair.ref,
        altAa: aaPair.alt,
        uniprot,
        uniprotCanonical: iso === null ? uniprot !== null : /-1$/.test(iso),
      });
    }
  }
  return out;
}

export type VepFailure =
  "unknown_gene" | "reference_mismatch" | "unparseable" | "not_found" | "other";

/** Classifies a VEP error message so the UI can say something specific and kind. */
export function classifyVepError(message: string): VepFailure {
  if (
    /Could not get a Transcript object|No transcripts? found|not a valid gene|Gene .* not found/i.test(
      message,
    )
  ) {
    return "unknown_gene";
  }
  if (
    /does not match|Reference allele .* does not match|reference .* mismatch|is not consistent with/i.test(
      message,
    )
  ) {
    return "reference_mismatch";
  }
  if (/Unable to parse|Could not parse|not a valid HGVS|Invalid/i.test(message))
    return "unparseable";
  if (/No variant found|not found/i.test(message)) return "not_found";
  return "other";
}

export function vepFailureMessage(
  kind: VepFailure,
  label: string,
): { message: string; hint: string } {
  switch (kind) {
    case "unknown_gene":
      return {
        message: `Ensembl doesn't recognise the gene or transcript in "${label}".`,
        hint: "Check the HGNC symbol (for example TP53, not p53) or the transcript version.",
      };
    case "reference_mismatch":
      return {
        message: `The reference in "${label}" doesn't match the human reference sequence at that position.`,
        hint: "Check the residue or base before the position number, and that the numbering is for the MANE Select transcript.",
      };
    case "unparseable":
      return {
        message: `Ensembl couldn't interpret "${label}".`,
        hint: "Try the three-letter protein form (p.Arg175His) or a cDNA change on a RefSeq transcript.",
      };
    case "not_found":
      return {
        message: `No variant was found for "${label}".`,
        hint: "The rsID may have been merged or withdrawn. Try the HGVS change instead.",
      };
    case "other":
      return {
        message: `Ensembl couldn't resolve "${label}".`,
        hint: "Try another notation for the same change, or try again in a minute.",
      };
  }
}

/** Calls VEP. Errors in the notation come back as SourceError("invalid") with VEP's message. */
export async function fetchVep(
  variant: ParsedVariant,
  options: { signal?: AbortSignal; fetchImpl?: FetchLike } = {},
): Promise<ResolvedVariant[]> {
  const url = vepUrl(variant);
  if (!url) return [];
  try {
    const json = await fetchData<unknown>(url, { source: "ensembl", ...options });
    return normalizeVep(json, variant.label);
  } catch (error) {
    // VEP answers notation problems with 400 and a JSON {error}; those are the person's input,
    // not an outage, so they must not trigger the fallback.
    if (error instanceof SourceError && error.status === 400) {
      throw new SourceError("ensembl", "invalid", error.message, 400);
    }
    throw error;
  }
}

/** Converts VEP's "R"/"Arg"/"*" residue to one letter; "-" stays "-". */
export function residueLetter(value: string | null): string | null {
  if (value === null) return null;
  if (value === "-") return "-";
  return toOneLetter(value) ?? value;
}
