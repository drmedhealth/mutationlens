import type { ParsedVariant } from "@/lib/variant/parse";

import {
  fetchAlphaFoldEntry,
  fetchPdb,
  parsePdbCa,
  type AlphaFoldEntry,
  type CaAtom,
} from "./alphafold";
import { amLookup, fetchAlphaMissense, type AmLookup, type AmProfile } from "./alphamissense";
import {
  fetchClinVarForVariant,
  fetchNearbyPathogenic,
  type ClinVarRecord,
  type NearbyVariant,
} from "./clinvar";
import {
  classifyVepError,
  fetchVep,
  residueLetter,
  vepFailureMessage,
  type ResolvedVariant,
} from "./ensembl";
import { fetchGnomad, type PopulationFrequency } from "./gnomad";
import { SourceError, type FetchLike } from "./http";
import {
  clinvarFromMyVariant,
  fetchMyVariantEvidence,
  frequencyFromMyVariant,
  resolveViaMyVariant,
} from "./myvariant";
import type { SourceId } from "./sources";
import { fetchUniprotEntry, searchUniprotByGene, type ProteinInfo } from "./uniprot";

/**
 * Orchestrates every source for one variant. Each source has its own status, so one outage
 * marks one card "source unavailable" and everything else still renders. Order:
 *   resolve (Ensembl VEP, MyVariant fallback)
 *   -> UniProt, AlphaFold entry, ClinVar, gnomAD in parallel
 *   -> structure file, AlphaMissense table, nearby ClinVar variants.
 */

export type SourceState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; data: T; via: SourceId; note?: string }
  | { status: "empty"; message: string }
  | { status: "error"; message: string; source: SourceId };

export interface Structure {
  entry: AlphaFoldEntry;
  pdb: string;
  ca: CaAtom[];
}

export interface MissenseData {
  profile: AmProfile;
  /** Score for this exact substitution (missense only). */
  lookup: AmLookup | null;
}

export interface Evidence {
  protein: SourceState<ProteinInfo>;
  structure: SourceState<Structure>;
  alphamissense: SourceState<MissenseData>;
  clinvar: SourceState<ClinVarRecord>;
  gnomad: SourceState<PopulationFrequency>;
  nearby: SourceState<{ variants: NearbyVariant[]; truncated: boolean }>;
  /** Did the residue in the input match UniProt's canonical sequence? */
  numbering: { ok: boolean; message: string } | null;
}

export const EMPTY_EVIDENCE: Evidence = {
  protein: { status: "idle" },
  structure: { status: "idle" },
  alphamissense: { status: "idle" },
  clinvar: { status: "idle" },
  gnomad: { status: "idle" },
  nearby: { status: "idle" },
  numbering: null,
};

export interface ResolveSuccess {
  ok: true;
  candidates: ResolvedVariant[];
  via: "ensembl" | "myvariant";
  /** Shown when the fallback was used. */
  note: string | null;
}
export interface ResolveFailure {
  ok: false;
  message: string;
  hint: string;
  /** True for outages (retry may help); false for problems with the input. */
  outage: boolean;
}

interface Opts {
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}

function messageOf(error: unknown): string {
  if (error instanceof SourceError) {
    if (error.kind === "network") return "The service couldn't be reached from this browser.";
    if (error.status && error.status >= 500) return "The service is having trouble right now.";
    return error.message;
  }
  return error instanceof Error ? error.message : "Something went wrong.";
}

export function isAborted(error: unknown): boolean {
  return error instanceof SourceError && error.kind === "aborted";
}

/** Resolves input to concrete alleles. Falls back to MyVariant only when Ensembl is unreachable. */
export async function resolveVariant(
  parsed: ParsedVariant,
  opts: Opts = {},
): Promise<ResolveSuccess | ResolveFailure> {
  try {
    const candidates = await fetchVep(parsed, opts);
    if (candidates.length === 0) {
      return { ok: false, outage: false, ...vepFailureMessage("not_found", parsed.label) };
    }
    return { ok: true, candidates, via: "ensembl", note: null };
  } catch (error) {
    if (isAborted(error)) throw error;
    if (error instanceof SourceError && error.status === 400) {
      return {
        ok: false,
        outage: false,
        ...vepFailureMessage(classifyVepError(error.message), parsed.label),
      };
    }
    try {
      const fallback = await resolveViaMyVariant(parsed, opts);
      if (fallback.length > 0) {
        return {
          ok: true,
          candidates: fallback,
          via: "myvariant",
          note: "Ensembl VEP is unavailable, so this change was resolved through MyVariant.info (dbNSFP). Transcript and cDNA details are missing until Ensembl is back.",
        };
      }
    } catch (fallbackError) {
      if (isAborted(fallbackError)) throw fallbackError;
    }
    return {
      ok: false,
      outage: true,
      message:
        "Ensembl VEP, which turns your input into genomic coordinates, is unavailable right now.",
      hint:
        parsed.kind === "protein" && parsed.change.type === "missense"
          ? "The fallback couldn't resolve it either. Try again in a minute."
          : "While it is down, missense changes (TP53 p.R175H), rsIDs and GRCh38 SNVs can still be resolved through MyVariant.info. Try again in a minute.",
    };
  }
}

/** Checks that the stated reference residue really sits at that position in UniProt's sequence. */
export function checkNumbering(
  variant: ResolvedVariant,
  protein: ProteinInfo,
): Evidence["numbering"] {
  const pos = variant.proteinStart;
  const ref = residueLetter(variant.refAa);
  if (!pos || !ref || ref === "-" || ref.length !== 1) return null;
  const actual = protein.sequence[pos - 1];
  if (actual === ref) {
    return {
      ok: true,
      message: `Residue ${pos} is ${ref} in UniProt ${protein.accession}, matching the transcript.`,
    };
  }
  return {
    ok: false,
    message: `The transcript puts ${ref} at ${pos}, but UniProt ${protein.accession} has ${actual ?? "nothing"} there. Positions on the structure may be offset; treat structural context with caution.`,
  };
}

/** Collects all evidence for a resolved variant, reporting each source as it lands. */
export async function loadEvidence(
  variant: ResolvedVariant,
  onUpdate: (patch: Partial<Evidence>) => void,
  opts: Opts = {},
): Promise<void> {
  const guard = async <T>(fn: () => Promise<T>): Promise<T | SourceError | Error> => {
    try {
      return await fn();
    } catch (error) {
      if (isAborted(error)) throw error;
      return error instanceof Error ? error : new Error(String(error));
    }
  };

  onUpdate({
    protein: { status: "loading" },
    structure: { status: "loading" },
    alphamissense: { status: "loading" },
    clinvar: { status: "loading" },
    gnomad: { status: "loading" },
    nearby: { status: "loading" },
    numbering: null,
  });

  let myVariantEvidence: Promise<unknown> | null = null;
  const myVariant = () => (myVariantEvidence ??= fetchMyVariantEvidence(variant, opts));

  // ClinVar: E-utilities, then MyVariant's submission tally.
  const clinvarTask = (async () => {
    if (!variant.vcf) {
      onUpdate({
        clinvar: { status: "empty", message: "No genomic position, so ClinVar can't be searched." },
      });
      return;
    }
    const primary = await guard(() => fetchClinVarForVariant(variant, opts));
    if (!(primary instanceof Error)) {
      onUpdate({
        clinvar: primary
          ? { status: "ok", data: primary, via: "clinvar" }
          : {
              status: "empty",
              message:
                "Not in ClinVar. That means no submission exists, not that the variant is benign.",
            },
      });
      return;
    }
    const fb = await guard(myVariant);
    const record = fb instanceof Error ? null : clinvarFromMyVariant(fb);
    onUpdate({
      clinvar: record
        ? {
            status: "ok",
            data: record,
            via: "myvariant",
            note: "NCBI E-utilities is unavailable; this is a tally of ClinVar submissions from MyVariant.info, not ClinVar's aggregate classification.",
          }
        : { status: "error", message: messageOf(primary), source: "clinvar" },
    });
  })();

  // gnomAD: GraphQL, then MyVariant.
  const gnomadTask = (async () => {
    if (!variant.variantId && variant.rsIds.length !== 1) {
      onUpdate({
        gnomad: { status: "empty", message: "No genomic position, so gnomAD can't be searched." },
      });
      return;
    }
    const rs = variant.rsIds.length === 1 ? (variant.rsIds[0] ?? null) : null;
    const indel = variant.vcf
      ? {
          ...variant.vcf,
          transcriptId: variant.transcriptId,
          hgvsc: variant.hgvsc,
          hgvsp: variant.hgvsp,
        }
      : null;
    const primary = await guard(() => fetchGnomad(variant.variantId, rs, opts, indel));
    if (!(primary instanceof Error)) {
      onUpdate({
        gnomad: primary.absent
          ? {
              status: "empty",
              message:
                "Not found in gnomAD v4 (about 807,000 people). Absence suggests the variant is rare, not that it is harmful.",
            }
          : { status: "ok", data: primary, via: "gnomad" },
      });
      return;
    }
    const fb = await guard(myVariant);
    const freq =
      fb instanceof Error || fb === null ? null : frequencyFromMyVariant(fb, variant.variantId);
    onUpdate({
      gnomad:
        freq && !freq.absent
          ? {
              status: "ok",
              data: freq,
              via: "myvariant",
              note: "gnomAD's API is unavailable; frequency from MyVariant.info's gnomAD copy, which may be an older release.",
            }
          : { status: "error", message: messageOf(primary), source: "gnomad" },
    });
  })();

  // Protein, then structure, AlphaMissense and nearby variants.
  const proteinTask = (async () => {
    const accession = await guard(
      async () =>
        variant.uniprot ?? (variant.gene ? await searchUniprotByGene(variant.gene, opts) : null),
    );
    if (accession instanceof Error || !accession) {
      const message =
        accession instanceof Error
          ? messageOf(accession)
          : "No reviewed UniProt entry is linked to this transcript.";
      const fail =
        accession instanceof Error
          ? ({ status: "error", message, source: "uniprot" } as const)
          : ({ status: "empty", message } as const);
      onUpdate({
        protein: fail,
        structure: { status: "empty", message: "No UniProt protein, so no AlphaFold model." },
        alphamissense: {
          status: "empty",
          message: "No UniProt protein, so no AlphaMissense table.",
        },
        nearby: { status: "empty", message: "No protein sequence to place nearby variants on." },
      });
      return;
    }

    const [proteinResult, entryResult] = await Promise.all([
      guard(() => fetchUniprotEntry(accession, opts)),
      guard(() => fetchAlphaFoldEntry(accession, opts)),
    ]);

    const protein = proteinResult instanceof Error ? null : proteinResult;
    if (proteinResult instanceof Error) {
      onUpdate({
        protein: { status: "error", message: messageOf(proteinResult), source: "uniprot" },
      });
    } else if (!protein) {
      onUpdate({ protein: { status: "empty", message: `UniProt has no entry ${accession}.` } });
    } else {
      onUpdate({
        protein: { status: "ok", data: protein, via: "uniprot" },
        numbering: checkNumbering(variant, protein),
      });
    }

    const nearbyTask = (async () => {
      const gene = variant.gene ?? protein?.gene;
      if (!protein || !gene) {
        onUpdate({ nearby: { status: "empty", message: "Needs the gene and UniProt sequence." } });
        return;
      }
      const nearby = await guard(() => fetchNearbyPathogenic(gene, protein.sequence, opts));
      onUpdate({
        nearby:
          nearby instanceof Error
            ? { status: "error", message: messageOf(nearby), source: "clinvar" }
            : { status: "ok", data: nearby, via: "clinvar" },
      });
    })();

    if (entryResult instanceof Error) {
      const message = messageOf(entryResult);
      onUpdate({
        structure: { status: "error", message, source: "alphafold" },
        alphamissense: { status: "error", message, source: "alphamissense" },
      });
      await nearbyTask;
      return;
    }
    if (!entryResult) {
      onUpdate({
        structure: {
          status: "empty",
          message: `AlphaFold DB has no model for ${accession}. Very long proteins and some entries are not modelled.`,
        },
        alphamissense: {
          status: "empty",
          message: "AlphaMissense annotations come with the AlphaFold entry, which is missing.",
        },
      });
      await nearbyTask;
      return;
    }
    const entry = entryResult;
    const sequenceNote =
      protein && entry.sequence && entry.sequence !== protein.sequence
        ? "The AlphaFold model was built on a different sequence version than UniProt's current one; residue numbering may differ."
        : undefined;

    const structureTask = (async () => {
      const pdb = await guard(() => fetchPdb(entry.pdbUrl, opts));
      if (pdb instanceof Error || !pdb) {
        onUpdate({
          structure:
            pdb instanceof Error
              ? { status: "error", message: messageOf(pdb), source: "alphafold" }
              : { status: "empty", message: "The model file was empty." },
        });
        return;
      }
      onUpdate({
        structure: {
          status: "ok",
          data: { entry, pdb, ca: parsePdbCa(pdb) },
          via: "alphafold",
          note: sequenceNote,
        },
      });
    })();

    const amTask = (async () => {
      if (!entry.amAnnotationsUrl) {
        onUpdate({
          alphamissense: {
            status: "empty",
            message: "AlphaFold DB lists no AlphaMissense annotations for this entry.",
          },
        });
        return;
      }
      const profile = await guard(() => fetchAlphaMissense(entry.amAnnotationsUrl ?? "", opts));
      if (profile instanceof Error || !profile) {
        onUpdate({
          alphamissense:
            profile instanceof Error
              ? { status: "error", message: messageOf(profile), source: "alphamissense" }
              : { status: "empty", message: "The AlphaMissense table was empty." },
        });
        return;
      }
      const ref = residueLetter(variant.refAa);
      const alt = residueLetter(variant.altAa);
      const isMissense =
        variant.proteinStart !== null &&
        ref !== null &&
        alt !== null &&
        ref.length === 1 &&
        alt.length === 1 &&
        ref !== alt &&
        /^[A-Z]$/.test(alt);
      const lookup =
        isMissense && variant.proteinStart !== null && ref && alt
          ? amLookup(profile, variant.proteinStart, ref, alt)
          : null;
      onUpdate({
        alphamissense: { status: "ok", data: { profile, lookup }, via: "alphamissense" },
      });
    })();

    await Promise.all([structureTask, amTask, nearbyTask]);
  })();

  await Promise.all([clinvarTask, gnomadTask, proteinTask]);
}
