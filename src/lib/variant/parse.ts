import { toOneLetter, toThreeLetter } from "./aminoAcids";

/**
 * Parses what a person types into the search box into one of four variant kinds, without any
 * network. The goal is forgiving input ("tp53 r175h", "TP53:p.(Arg175His)", "17-7675088-C-T")
 * and specific, friendly errors for the rest. Ensembl VEP later validates the change against
 * the reference sequence; this parser only checks that the notation is well formed.
 */

export type ProteinChangeType =
  | "missense"
  | "nonsense"
  | "synonymous"
  | "deletion"
  | "duplication"
  | "insertion"
  | "delins"
  | "frameshift";

export interface ProteinChange {
  type: ProteinChangeType;
  /** One-letter reference residue at `pos` ("*" for a stop). */
  ref: string;
  pos: number;
  /** One-letter alternate for substitutions; null for deletions and frameshifts. */
  alt: string | null;
  /** End of a range (`Glu746_Ala750del`). */
  endRef: string | null;
  endPos: number | null;
  /** Inserted residues for ins / delins, one-letter. */
  inserted: string | null;
  /** Frameshift new-stop distance when given ("fs*74" -> 74). */
  fsStop: number | null;
}

export type ParsedVariant =
  | {
      kind: "protein";
      gene: string;
      change: ProteinChange;
      /** HGVS for Ensembl, three-letter: "TP53:p.Arg175His". */
      hgvs: string;
      /** Short display form: "TP53 p.R175H". */
      label: string;
    }
  | { kind: "coding"; reference: string; notation: string; hgvs: string; label: string }
  | { kind: "rsid"; rsid: string; label: string }
  | {
      kind: "genomic";
      chrom: string;
      pos: number;
      ref: string;
      alt: string;
      hgvs: string;
      label: string;
    };

export type ParseErrorCode =
  "empty" | "too_long" | "gene_only" | "missing_gene" | "bad_gene" | "unsupported" | "unrecognized";

export interface ParseError {
  code: ParseErrorCode;
  message: string;
  hint: string;
}

export type ParseResult = { ok: true; variant: ParsedVariant } | { ok: false; error: ParseError };

export const MAX_INPUT_LENGTH = 120;

const FORMATS_HINT =
  "Try a gene with a protein or cDNA change (TP53 p.R175H, CFTR p.F508del, BRCA1 c.5266dupC), a transcript change (NM_000546.6:c.524G>A), an rsID (rs28934578) or a GRCh38 position (17-7675088-C-T).";

// Three-letter codes first so "Ala" is never read as "A" + "la".
const AA =
  "(?:Ala|Arg|Asn|Asp|Cys|Gln|Glu|Gly|His|Ile|Leu|Lys|Met|Phe|Pro|Ser|Thr|Trp|Tyr|Val|Sec|Ter|[ACDEFGHIKLMNPQRSTVWYUX*])";
const AA_SEQ = `(?:${AA})+`;

const RE_FRAMESHIFT = new RegExp(`^(${AA})(\\d+)(${AA})?fs(?:\\*|Ter|X)?(\\d+|\\?)?$`, "i");
const RE_RANGE = new RegExp(
  `^(${AA})(\\d+)_(${AA})(\\d+)(del|dup|ins(${AA_SEQ})|delins(${AA_SEQ}))$`,
  "i",
);
const RE_SINGLE_INDEL = new RegExp(`^(${AA})(\\d+)(del|dup|delins(${AA_SEQ}))$`, "i");
const RE_SUBSTITUTION = new RegExp(`^(${AA})(\\d+)(${AA}|=)$`, "i");
const RE_AA_TOKEN = new RegExp(AA, "gi");

const RE_GENE = /^[A-Za-z][A-Za-z0-9-]{0,19}$/;
const RE_TRANSCRIPT = /^(?:N[MRP]_\d+|X[MRP]_\d+|ENS[TP]\d{11}|LRG_\d+(?:t\d+|p\d+)?)(?:\.\d+)?$/i;
const RE_RSID = /^rs\d{1,12}$/i;
const RE_CODING =
  /^c\.(?:[-*]?\d+(?:[+-]\d+)?)(?:_[-*]?\d+(?:[+-]\d+)?)?(?:[ACGT]>[ACGT]|del[ACGT]*|dup[ACGT]*|ins[ACGT]+|delins[ACGT]+|inv|=)$/i;
const CHROMS = new Set([...Array.from({ length: 22 }, (_, i) => String(i + 1)), "X", "Y", "MT"]);
const UNSUPPORTED =
  /\b(?:exon|exons|cnv|copy number|fusion|translocation|deletion of|duplication of|whole gene)\b|::|^t\(|p\.\?|p\.0|\bext\b|ext[*\d]/i;

/** Splits a run of residues ("GlnSer" or "QS") into one-letter codes. */
function residues(run: string): string | null {
  const parts = run.match(RE_AA_TOKEN);
  if (!parts || parts.join("").length !== run.length) return null;
  const letters = parts.map(toOneLetter);
  if (letters.some((l) => l === null)) return null;
  return letters.join("");
}

function aa(code: string | undefined): string | null {
  return code === undefined ? null : toOneLetter(code);
}

/** Parses the part after "p." (or a bare "R175H"). */
export function parseProteinChange(raw: string): ProteinChange | null {
  const s = raw
    .trim()
    .replace(/^p\./i, "")
    .replace(/^\((.*)\)$/, "$1");
  if (!s) return null;
  const base = {
    alt: null,
    endRef: null,
    endPos: null,
    inserted: null,
    fsStop: null,
  } satisfies Partial<ProteinChange>;

  let m = RE_FRAMESHIFT.exec(s);
  if (m) {
    const ref = aa(m[1]);
    if (!ref) return null;
    const stop = m[4] && m[4] !== "?" ? Number(m[4]) : null;
    return {
      ...base,
      type: "frameshift",
      ref,
      pos: Number(m[2]),
      alt: m[3] ? aa(m[3]) : null,
      fsStop: stop,
    };
  }

  m = RE_RANGE.exec(s);
  if (m) {
    const ref = aa(m[1]);
    const endRef = aa(m[3]);
    const op = (m[5] ?? "").toLowerCase();
    if (!ref || !endRef) return null;
    const pos = Number(m[2]);
    const endPos = Number(m[4]);
    if (endPos <= pos) return null;
    if (op.startsWith("delins")) {
      const inserted = residues(m[7] ?? "");
      if (!inserted) return null;
      return { ...base, type: "delins", ref, pos, endRef, endPos, inserted };
    }
    if (op.startsWith("ins")) {
      const inserted = residues(m[6] ?? "");
      if (!inserted || endPos !== pos + 1) return null;
      return { ...base, type: "insertion", ref, pos, endRef, endPos, inserted };
    }
    return {
      ...base,
      type: op === "dup" ? "duplication" : "deletion",
      ref,
      pos,
      endRef,
      endPos,
    };
  }

  m = RE_SINGLE_INDEL.exec(s);
  if (m) {
    const ref = aa(m[1]);
    if (!ref) return null;
    const op = (m[3] ?? "").toLowerCase();
    if (op.startsWith("delins")) {
      const inserted = residues(m[4] ?? "");
      if (!inserted) return null;
      return { ...base, type: "delins", ref, pos: Number(m[2]), inserted };
    }
    return { ...base, type: op === "dup" ? "duplication" : "deletion", ref, pos: Number(m[2]) };
  }

  m = RE_SUBSTITUTION.exec(s);
  if (m) {
    const ref = aa(m[1]);
    if (!ref || ref === "*") return null;
    const pos = Number(m[2]);
    if (m[3] === "=") return { ...base, type: "synonymous", ref, pos, alt: ref };
    const alt = aa(m[3]);
    if (!alt) return null;
    const type: ProteinChangeType =
      alt === "*" ? "nonsense" : alt === ref ? "synonymous" : "missense";
    return { ...base, type, ref, pos, alt };
  }
  return null;
}

function three(one: string): string {
  return toThreeLetter(one) ?? one;
}

function threeRun(run: string): string {
  return run.split("").map(three).join("");
}

/** HGVS three-letter form without the "p." prefix: "Arg175His". */
export function proteinChangeHgvs(c: ProteinChange): string {
  const start = `${three(c.ref)}${c.pos}`;
  const range = c.endRef && c.endPos ? `${start}_${three(c.endRef)}${c.endPos}` : start;
  switch (c.type) {
    case "missense":
    case "nonsense":
      return `${start}${three(c.alt ?? "")}`;
    case "synonymous":
      return `${start}=`;
    case "deletion":
      return `${range}del`;
    case "duplication":
      return `${range}dup`;
    case "insertion":
      return `${range}ins${threeRun(c.inserted ?? "")}`;
    case "delins":
      return `${range}delins${threeRun(c.inserted ?? "")}`;
    case "frameshift":
      return `${start}${c.alt ? three(c.alt) : ""}fs${c.fsStop ? `Ter${c.fsStop}` : ""}`;
  }
}

/** Compact one-letter form: "R175H", "F508del", "Q1756Pfs*74", "R213*". */
export function proteinChangeShort(c: ProteinChange): string {
  const start = `${c.ref}${c.pos}`;
  const range = c.endRef && c.endPos ? `${start}_${c.endRef}${c.endPos}` : start;
  switch (c.type) {
    case "missense":
    case "nonsense":
      return `${start}${c.alt ?? ""}`;
    case "synonymous":
      return `${start}=`;
    case "deletion":
      return `${range}del`;
    case "duplication":
      return `${range}dup`;
    case "insertion":
      return `${range}ins${c.inserted ?? ""}`;
    case "delins":
      return `${range}delins${c.inserted ?? ""}`;
    case "frameshift":
      return `${start}${c.alt ?? ""}fs${c.fsStop ? `*${c.fsStop}` : ""}`;
  }
}

/** HGNC symbols are upper case except the "orf" in C1orf/C9orf-style names. */
export function normalizeGene(gene: string): string {
  return gene.toUpperCase().replace(/^(C\d+|CX|CY)ORF(\d+)$/, "$1orf$2");
}

function normalizeTranscript(ref: string): string {
  return ref
    .toUpperCase()
    .replace(/^LRG_(\d+)T/, "LRG_$1t")
    .replace(/^LRG_(\d+)P/, "LRG_$1p");
}

function looksLikeGene(token: string): boolean {
  return (
    RE_GENE.test(token) && !RE_RSID.test(token) && !/^chr/i.test(token) && !/^[cpg]\./i.test(token)
  );
}

function fail(code: ParseErrorCode, message: string, hint = FORMATS_HINT): ParseResult {
  return { ok: false, error: { code, message, hint } };
}

function normalizeChrom(chrom: string): string | null {
  const c = chrom.replace(/^chr/i, "").toUpperCase();
  const n = c === "M" ? "MT" : c;
  return CHROMS.has(n) ? n : null;
}

/** Converts a VCF-style allele pair to genomic HGVS that Ensembl VEP accepts. */
export function vcfToHgvs(chrom: string, pos: number, ref: string, alt: string): string {
  if (ref.length === 1 && alt.length === 1) return `${chrom}:g.${pos}${ref}>${alt}`;
  if (ref.length === 1 && alt.startsWith(ref)) {
    return `${chrom}:g.${pos}_${pos + 1}ins${alt.slice(1)}`;
  }
  if (alt.length === 1 && ref.startsWith(alt)) {
    const start = pos + 1;
    const end = pos + ref.length - 1;
    return start === end ? `${chrom}:g.${start}del` : `${chrom}:g.${start}_${end}del`;
  }
  const end = pos + ref.length - 1;
  return end === pos ? `${chrom}:g.${pos}delins${alt}` : `${chrom}:g.${pos}_${end}delins${alt}`;
}

function parseGenomic(s: string): ParseResult | null {
  // 17-7675088-C-T, chr17:7675088:C:T, chr17 7675088 C T, 17:7675088 C>T
  let m = /^(?:chr)?([0-9]{1,2}|[XYM]|MT)[-:\s]+(\d+)[-:\s]+([ACGT]+)(?:[-:\s]+|>)([ACGT]+)$/i.exec(
    s,
  );
  if (m) {
    const chrom = normalizeChrom(m[1] ?? "");
    const ref = (m[3] ?? "").toUpperCase();
    const alt = (m[4] ?? "").toUpperCase();
    const pos = Number(m[2]);
    if (!chrom || ref === alt || pos < 1)
      return fail("unrecognized", "That position doesn't look valid.");
    return {
      ok: true,
      variant: {
        kind: "genomic",
        chrom,
        pos,
        ref,
        alt,
        hgvs: vcfToHgvs(chrom, pos, ref, alt),
        label: `${chrom}-${pos}-${ref}-${alt}`,
      },
    };
  }
  // 17:g.7675088C>T, chr17:g.7675088C>T, NC_000017.11:g.7675088C>T (SNVs only)
  m = /^(?:chr)?([0-9]{1,2}|[XYM]|MT|NC_0000(\d{2})\.\d+):g\.(\d+)([ACGT])>([ACGT])$/i.exec(s);
  if (m) {
    const raw = m[2] ? String(Number(m[2])) : (m[1] ?? "");
    const chrom = normalizeChrom(raw === "23" ? "X" : raw === "24" ? "Y" : raw);
    if (!chrom) return fail("unrecognized", "That chromosome isn't recognised.");
    const pos = Number(m[3]);
    const ref = (m[4] ?? "").toUpperCase();
    const alt = (m[5] ?? "").toUpperCase();
    return {
      ok: true,
      variant: {
        kind: "genomic",
        chrom,
        pos,
        ref,
        alt,
        hgvs: vcfToHgvs(chrom, pos, ref, alt),
        label: `${chrom}-${pos}-${ref}-${alt}`,
      },
    };
  }
  return null;
}

function proteinResult(gene: string, change: ProteinChange): ParseResult {
  const g = normalizeGene(gene);
  return {
    ok: true,
    variant: {
      kind: "protein",
      gene: g,
      change,
      hgvs: `${g}:p.${proteinChangeHgvs(change)}`,
      label: `${g} p.${proteinChangeShort(change)}`,
    },
  };
}

function codingResult(reference: string, notation: string): ParseResult {
  const n = `c.${notation
    .slice(2)
    .toUpperCase()
    .replace(/(DEL|DUP|INS|INV)/g, (x) => x.toLowerCase())}`;
  const ref = RE_TRANSCRIPT.test(reference)
    ? normalizeTranscript(reference)
    : normalizeGene(reference);
  return {
    ok: true,
    variant: {
      kind: "coding",
      reference: ref,
      notation: n,
      hgvs: `${ref}:${n}`,
      label: `${ref} ${n}`,
    },
  };
}

/** Parses free text into a variant, or a friendly error. Never throws. */
export function parseVariantInput(input: string): ParseResult {
  const s = input
    .replace(/[‐-―−]/g, "-")
    .replace(/[ \s]+/g, " ")
    .trim();
  if (!s) return fail("empty", "Type a variant to explore, for example TP53 p.R175H.");
  if (s.length > MAX_INPUT_LENGTH) {
    return fail("too_long", "That is longer than any single variant notation.", FORMATS_HINT);
  }
  if (UNSUPPORTED.test(s)) {
    return fail(
      "unsupported",
      "MutationLens handles single-nucleotide variants and small insertions or deletions.",
      "Exon-level deletions, copy-number changes, fusions and unknown protein effects (p.?) aren't supported. " +
        FORMATS_HINT,
    );
  }

  if (RE_RSID.test(s)) {
    const rsid = s.toLowerCase();
    return { ok: true, variant: { kind: "rsid", rsid, label: rsid } };
  }

  const genomic = parseGenomic(s);
  if (genomic) return genomic;

  // NM_000546.6(TP53):c.524G>A -> NM_000546.6:c.524G>A (ClinVar's display style)
  const compact = s.replace(/^([A-Za-z0-9_.]+)\([A-Za-z0-9-]+\)/, "$1");

  // REFERENCE:CHANGE or REFERENCE CHANGE
  const split = /^([A-Za-z0-9_.-]+)\s*[:\s]\s*(.+)$/.exec(compact);
  let reference = split?.[1] ?? "";
  let change = (split?.[2] ?? "").replace(/\s+/g, "");

  // Allow the reverse order: "R175H TP53".
  if (
    split &&
    parseProteinChange(reference) !== null &&
    parseProteinChange(change) === null &&
    looksLikeGene(change)
  ) {
    [reference, change] = [change, reference];
  }

  if (!split) {
    const single = compact.replace(/\s+/g, "");
    if (/^[cp]\./i.test(single) || parseProteinChange(single)) {
      return fail(
        "missing_gene",
        "Which gene? Add the gene symbol before the change.",
        `For example TP53 ${/^c\./i.test(single) ? "c.524G>A" : "p.R175H"}, or use a transcript such as NM_000546.6:c.524G>A.`,
      );
    }
    if (looksLikeGene(single)) {
      const g = normalizeGene(single);
      return fail(
        "gene_only",
        `Add the change after ${g}.`,
        `For example ${g} p.R175H or ${g} c.524G>A. MutationLens explores one variant at a time.`,
      );
    }
    return fail("unrecognized", "That doesn't look like a variant notation MutationLens can read.");
  }

  const isTranscript = RE_TRANSCRIPT.test(reference);
  if (!isTranscript && !looksLikeGene(reference)) {
    return fail(
      "bad_gene",
      `"${reference}" isn't a gene symbol or transcript MutationLens recognises.`,
      "Use an HGNC gene symbol (TP53, BRCA1) or a RefSeq/Ensembl transcript (NM_000546.6).",
    );
  }

  if (/^c\./i.test(change)) {
    if (!RE_CODING.test(change)) {
      return fail(
        "unrecognized",
        `"${change}" isn't a cDNA change MutationLens can read.`,
        "cDNA changes look like c.524G>A, c.5266dupC, c.1521_1523delCTT or c.68_69delAG.",
      );
    }
    return codingResult(reference, change);
  }

  if (/^[gnmr]\./i.test(change)) {
    return fail(
      "unsupported",
      "Only protein (p.) and coding (c.) changes are supported after a gene or transcript.",
      "For genomic positions, use the GRCh38 form 17-7675088-C-T or 17:g.7675088C>T.",
    );
  }

  const protein = parseProteinChange(change);
  if (!protein) {
    return fail(
      "unrecognized",
      `"${change}" isn't a protein change MutationLens can read.`,
      "Protein changes look like p.R175H, p.Arg175His, p.F508del, p.R213* or p.Q1756Pfs*74.",
    );
  }
  if (isTranscript && /^(?:NM|NR|XM|XR|ENST)/i.test(reference)) {
    return fail(
      "unsupported",
      "A protein change needs a gene or protein reference, not a transcript.",
      `Use ${protein.ref}${protein.pos} with a gene (TP53 p.${proteinChangeShort(protein)}) or a c. change with the transcript.`,
    );
  }
  if (isTranscript) {
    // NP_/ENSP protein references go to VEP as-is.
    const ref = normalizeTranscript(reference);
    return {
      ok: true,
      variant: {
        kind: "protein",
        gene: ref,
        change: protein,
        hgvs: `${ref}:p.${proteinChangeHgvs(protein)}`,
        label: `${ref} p.${proteinChangeShort(protein)}`,
      },
    };
  }
  return proteinResult(reference, protein);
}

/** The canonical text for a parsed variant, used in the shareable URL (`?v=`). */
export function variantQueryValue(variant: ParsedVariant): string {
  switch (variant.kind) {
    case "protein":
      return variant.label;
    case "coding":
      return variant.hgvs;
    case "rsid":
      return variant.rsid;
    case "genomic":
      return variant.label;
  }
}
