import { z } from "zod";

import { fetchData, type FetchLike } from "./http";

/**
 * AlphaFold DB: the prediction API names the model files and, for human canonical entries,
 * the AlphaMissense substitution table (`amAnnotationsUrl`). The API also lists every isoform,
 * so we pick the entry whose accession is exactly the canonical one.
 */

export const ALPHAFOLD_API = "https://alphafold.ebi.ac.uk/api/prediction";

const PredictionSchema = z
  .object({
    entryId: z.string(),
    uniprotAccession: z.string(),
    uniprotStart: z.number().optional(),
    uniprotEnd: z.number().optional(),
    pdbUrl: z.string(),
    cifUrl: z.string().optional(),
    amAnnotationsUrl: z.string().optional(),
    globalMetricValue: z.number().optional(),
    latestVersion: z.number().optional(),
    modelCreatedDate: z.string().optional(),
    sequence: z.string().optional(),
    uniprotSequence: z.string().optional(),
  })
  .loose();

export interface AlphaFoldEntry {
  entryId: string;
  accession: string;
  pdbUrl: string;
  amAnnotationsUrl: string | null;
  globalPlddt: number | null;
  version: number | null;
  modelDate: string | null;
  start: number;
  end: number;
  sequence: string | null;
  pageUrl: string;
}

const ALLOWED_FILE_HOST = "alphafold.ebi.ac.uk";

/** Only follow file URLs on the AlphaFold host (the CSP would block anything else anyway). */
function safeUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.host === ALLOWED_FILE_HOST ? u.toString() : null;
  } catch {
    return null;
  }
}

export function normalizePredictions(json: unknown, accession: string): AlphaFoldEntry | null {
  const list = z.array(PredictionSchema).safeParse(json);
  if (!list.success) return null;
  const entry = list.data.find((e) => e.uniprotAccession === accession);
  if (!entry) return null;
  const pdbUrl = safeUrl(entry.pdbUrl);
  if (!pdbUrl) return null;
  const sequence = entry.uniprotSequence ?? entry.sequence ?? null;
  return {
    entryId: entry.entryId,
    accession,
    pdbUrl,
    amAnnotationsUrl: safeUrl(entry.amAnnotationsUrl),
    globalPlddt: entry.globalMetricValue ?? null,
    version: entry.latestVersion ?? null,
    modelDate: entry.modelCreatedDate?.slice(0, 10) ?? null,
    start: entry.uniprotStart ?? 1,
    end: entry.uniprotEnd ?? sequence?.length ?? 0,
    sequence,
    pageUrl: `https://alphafold.ebi.ac.uk/entry/${accession}`,
  };
}

export interface CaAtom {
  resi: number;
  resn: string;
  x: number;
  y: number;
  z: number;
  /** pLDDT, which AlphaFold stores in the B-factor column. */
  plddt: number;
}

/** Reads the C-alpha trace and per-residue pLDDT from an AlphaFold PDB file. */
export function parsePdbCa(pdb: string): CaAtom[] {
  const out: CaAtom[] = [];
  for (const line of pdb.split(/\r?\n/)) {
    if (!line.startsWith("ATOM")) continue;
    if (line.slice(12, 16).trim() !== "CA") continue;
    const resi = Number(line.slice(22, 26));
    const x = Number(line.slice(30, 38));
    const y = Number(line.slice(38, 46));
    const z = Number(line.slice(46, 54));
    const plddt = Number(line.slice(60, 66));
    if ([resi, x, y, z, plddt].some((n) => !Number.isFinite(n))) continue;
    out.push({ resi, resn: line.slice(17, 20).trim(), x, y, z, plddt });
  }
  return out;
}

export type PlddtBand = "very_high" | "confident" | "low" | "very_low";

/** AlphaFold DB's four confidence bands. */
export function plddtBand(score: number): PlddtBand {
  if (score > 90) return "very_high";
  if (score > 70) return "confident";
  if (score > 50) return "low";
  return "very_low";
}

export const PLDDT_LABEL: Readonly<Record<PlddtBand, string>> = {
  very_high: "Very high (pLDDT > 90)",
  confident: "Confident (70-90)",
  low: "Low (50-70)",
  very_low: "Very low (< 50)",
};

/** The official AlphaFold DB band colours. */
export const PLDDT_COLOR: Readonly<Record<PlddtBand, string>> = {
  very_high: "#0053d6",
  confident: "#65cbf3",
  low: "#ffdb13",
  very_low: "#ff7d45",
};

interface Opts {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

export async function fetchAlphaFoldEntry(
  accession: string,
  opts: Opts = {},
): Promise<AlphaFoldEntry | null> {
  const json = await fetchData<unknown>(`${ALPHAFOLD_API}/${encodeURIComponent(accession)}`, {
    source: "alphafold",
    allowNotFound: true,
    ...opts,
  });
  return json ? normalizePredictions(json, accession) : null;
}

export async function fetchPdb(url: string, opts: Opts = {}): Promise<string | null> {
  return fetchData<string>(url, { source: "alphafold", as: "text", ...opts });
}
