/** The 20 standard amino acids plus selenocysteine, with one- and three-letter codes. */
export const AMINO_ACIDS = [
  { one: "A", three: "Ala", name: "Alanine" },
  { one: "R", three: "Arg", name: "Arginine" },
  { one: "N", three: "Asn", name: "Asparagine" },
  { one: "D", three: "Asp", name: "Aspartate" },
  { one: "C", three: "Cys", name: "Cysteine" },
  { one: "Q", three: "Gln", name: "Glutamine" },
  { one: "E", three: "Glu", name: "Glutamate" },
  { one: "G", three: "Gly", name: "Glycine" },
  { one: "H", three: "His", name: "Histidine" },
  { one: "I", three: "Ile", name: "Isoleucine" },
  { one: "L", three: "Leu", name: "Leucine" },
  { one: "K", three: "Lys", name: "Lysine" },
  { one: "M", three: "Met", name: "Methionine" },
  { one: "F", three: "Phe", name: "Phenylalanine" },
  { one: "P", three: "Pro", name: "Proline" },
  { one: "S", three: "Ser", name: "Serine" },
  { one: "T", three: "Thr", name: "Threonine" },
  { one: "W", three: "Trp", name: "Tryptophan" },
  { one: "Y", three: "Tyr", name: "Tyrosine" },
  { one: "V", three: "Val", name: "Valine" },
  { one: "U", three: "Sec", name: "Selenocysteine" },
] as const;

/** Order used for the AlphaMissense substitution matrix rows (grouped by chemistry). */
export const MATRIX_ORDER = "AVLIMFWYCGPSTNQDEKRH".split("");

const BY_ONE = new Map<string, (typeof AMINO_ACIDS)[number]>(AMINO_ACIDS.map((a) => [a.one, a]));
const BY_THREE = new Map<string, (typeof AMINO_ACIDS)[number]>(
  AMINO_ACIDS.map((a) => [a.three.toLowerCase(), a]),
);

/** "Arg" | "arg" | "R" -> "R"; "Ter" | "*" | "X" -> "*"; unknown -> null. */
export function toOneLetter(code: string): string | null {
  const c = code.trim();
  if (c === "*" || /^ter$/i.test(c) || c === "X") return "*";
  if (c.length === 1) return BY_ONE.has(c.toUpperCase()) ? c.toUpperCase() : null;
  if (c.length === 3) return BY_THREE.get(c.toLowerCase())?.one ?? null;
  return null;
}

/** "R" -> "Arg"; "*" -> "Ter". */
export function toThreeLetter(one: string): string | null {
  if (one === "*") return "Ter";
  return BY_ONE.get(one.toUpperCase())?.three ?? null;
}

export function aminoAcidName(one: string): string {
  if (one === "*") return "Stop";
  return BY_ONE.get(one.toUpperCase())?.name ?? one;
}
