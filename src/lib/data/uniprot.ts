import { z } from "zod";

import { fetchData, type FetchLike } from "./http";

/** UniProtKB REST: protein name, canonical sequence, function and positional features. */

export const UNIPROT_BASE = "https://rest.uniprot.org/uniprotkb";

const FEATURE_FIELDS = [
  "ft_domain",
  "ft_region",
  "ft_dna_bind",
  "ft_zn_fing",
  "ft_motif",
  "ft_act_site",
  "ft_binding",
  "ft_site",
  "ft_transmem",
  "ft_topo_dom",
  "ft_repeat",
  "ft_coiled",
  "ft_intramem",
  "ft_signal",
  "ft_transit",
  "ft_propep",
  "ft_disulfid",
  "ft_mod_res",
  "ft_carbohyd",
];
const FIELDS = [
  "accession",
  "protein_name",
  "gene_names",
  "length",
  "sequence",
  "cc_function",
  ...FEATURE_FIELDS,
].join(",");

const FeatureSchema = z
  .object({
    type: z.string(),
    description: z.string().default(""),
    location: z.object({
      start: z.object({ value: z.number().nullable().optional() }).loose(),
      end: z.object({ value: z.number().nullable().optional() }).loose(),
    }),
    ligand: z.object({ name: z.string().optional() }).loose().optional(),
  })
  .loose();

const EntrySchema = z
  .object({
    primaryAccession: z.string(),
    uniProtkbId: z.string().optional(),
    proteinDescription: z
      .object({
        recommendedName: z
          .object({ fullName: z.object({ value: z.string() }).loose() })
          .loose()
          .optional(),
        submissionNames: z
          .array(z.object({ fullName: z.object({ value: z.string() }).loose() }).loose())
          .optional(),
      })
      .loose()
      .optional(),
    genes: z
      .array(z.object({ geneName: z.object({ value: z.string() }).loose().optional() }).loose())
      .optional(),
    sequence: z.object({ value: z.string(), length: z.number() }).loose(),
    comments: z
      .array(
        z
          .object({
            commentType: z.string().optional(),
            texts: z.array(z.object({ value: z.string() }).loose()).optional(),
          })
          .loose(),
      )
      .optional(),
    features: z.array(FeatureSchema).default([]),
  })
  .loose();

export type FeatureKind =
  "domain" | "region" | "site" | "motif" | "membrane" | "modification" | "other";

export interface ProteinFeature {
  type: string;
  kind: FeatureKind;
  start: number;
  end: number;
  description: string;
}

export interface ProteinInfo {
  accession: string;
  name: string;
  gene: string | null;
  length: number;
  sequence: string;
  function: string | null;
  features: ProteinFeature[];
  url: string;
}

const KIND: Readonly<Record<string, FeatureKind>> = {
  Domain: "domain",
  "DNA binding": "domain",
  "Zinc finger": "domain",
  Repeat: "domain",
  "Coiled coil": "region",
  Region: "region",
  Motif: "motif",
  "Active site": "site",
  "Binding site": "site",
  Site: "site",
  Transmembrane: "membrane",
  Intramembrane: "membrane",
  "Topological domain": "membrane",
  Signal: "region",
  "Transit peptide": "region",
  Propeptide: "region",
  "Disulfide bond": "modification",
  "Modified residue": "modification",
  Glycosylation: "modification",
};

export function normalizeUniprot(json: unknown): ProteinInfo | null {
  const parsed = EntrySchema.safeParse(json);
  if (!parsed.success) return null;
  const e = parsed.data;
  const name =
    e.proteinDescription?.recommendedName?.fullName.value ??
    e.proteinDescription?.submissionNames?.[0]?.fullName.value ??
    e.primaryAccession;
  const fn = e.comments?.find((c) => c.commentType === "FUNCTION")?.texts?.[0]?.value ?? null;
  const features: ProteinFeature[] = [];
  for (const f of e.features) {
    const start = f.location.start.value;
    const end = f.location.end.value;
    if (typeof start !== "number" || typeof end !== "number") continue;
    const description = f.description || (f.ligand?.name ? `Binds ${f.ligand.name}` : "") || f.type;
    features.push({ type: f.type, kind: KIND[f.type] ?? "other", start, end, description });
  }
  return {
    accession: e.primaryAccession,
    name,
    gene: e.genes?.[0]?.geneName?.value ?? null,
    length: e.sequence.length,
    sequence: e.sequence.value,
    function: fn,
    features,
    url: `https://www.uniprot.org/uniprotkb/${e.primaryAccession}/entry`,
  };
}

/** Features overlapping a residue range, most specific (shortest) first. */
export function featuresAt(info: ProteinInfo, start: number, end = start): ProteinFeature[] {
  return info.features
    .filter((f) => f.start <= end && f.end >= start)
    .sort((a, b) => a.end - a.start - (b.end - b.start));
}

const DOMAIN_PRIORITY: readonly FeatureKind[] = ["domain", "membrane", "motif", "region"];

/**
 * The single best "where is it" answer: the most specific domain-like feature covering the
 * position, ignoring broad interaction regions when a named domain exists.
 */
export function domainAt(info: ProteinInfo, pos: number): ProteinFeature | null {
  const hits = featuresAt(info, pos).filter((f) => f.kind !== "site" && f.kind !== "modification");
  for (const kind of DOMAIN_PRIORITY) {
    const hit = hits.find(
      (f) => f.kind === kind && !(kind === "region" && /^Interaction with/i.test(f.description)),
    );
    if (hit) return hit;
  }
  return hits[0] ?? null;
}

/** Features drawn as blocks on the 1D track (domains, membrane spans, motifs, named regions). */
export function trackFeatures(info: ProteinInfo): ProteinFeature[] {
  return info.features.filter(
    (f) =>
      (f.kind === "domain" ||
        f.kind === "membrane" ||
        f.kind === "motif" ||
        (f.kind === "region" &&
          !/^Interaction with|Required for interaction/i.test(f.description))) &&
      f.end > f.start,
  );
}

interface Opts {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

export async function fetchUniprotEntry(
  accession: string,
  opts: Opts = {},
): Promise<ProteinInfo | null> {
  const url = `${UNIPROT_BASE}/${encodeURIComponent(accession)}.json?fields=${FIELDS}`;
  const json = await fetchData<unknown>(url, { source: "uniprot", allowNotFound: true, ...opts });
  return json ? normalizeUniprot(json) : null;
}

/** Fallback when Ensembl gave no Swiss-Prot accession: the reviewed human entry for the gene. */
export async function searchUniprotByGene(gene: string, opts: Opts = {}): Promise<string | null> {
  const query = `gene_exact:${gene} AND organism_id:9606 AND reviewed:true`;
  const url = `${UNIPROT_BASE}/search?query=${encodeURIComponent(query)}&fields=accession&format=json&size=1`;
  const json = await fetchData<{ results?: { primaryAccession?: string }[] }>(url, {
    source: "uniprot",
    ...opts,
  });
  return json?.results?.[0]?.primaryAccession ?? null;
}
