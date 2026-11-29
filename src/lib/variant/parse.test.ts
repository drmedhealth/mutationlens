import { describe, expect, it } from "vitest";

import {
  normalizeGene,
  parseProteinChange,
  parseVariantInput,
  proteinChangeHgvs,
  proteinChangeShort,
  variantQueryValue,
  vcfToHgvs,
  type ParsedVariant,
} from "./parse";

function ok(input: string): ParsedVariant {
  const result = parseVariantInput(input);
  if (!result.ok) throw new Error(`expected ${input} to parse: ${result.error.message}`);
  return result.variant;
}

function errorCode(input: string): string {
  const result = parseVariantInput(input);
  if (result.ok) throw new Error(`expected ${input} to fail`);
  return result.error.code;
}

describe("protein changes", () => {
  it.each([
    ["TP53 p.R175H", "TP53:p.Arg175His", "TP53 p.R175H"],
    ["TP53:p.Arg175His", "TP53:p.Arg175His", "TP53 p.R175H"],
    ["tp53 r175h", "TP53:p.Arg175His", "TP53 p.R175H"],
    ["TP53 p.(Arg175His)", "TP53:p.Arg175His", "TP53 p.R175H"],
    ["TP53:R175H", "TP53:p.Arg175His", "TP53 p.R175H"],
    ["R175H TP53", "TP53:p.Arg175His", "TP53 p.R175H"],
    ["CFTR p.F508del", "CFTR:p.Phe508del", "CFTR p.F508del"],
    ["CFTR Phe508del", "CFTR:p.Phe508del", "CFTR p.F508del"],
    ["KRAS p.G12D", "KRAS:p.Gly12Asp", "KRAS p.G12D"],
    ["BRCA1 p.Q1756Pfs*74", "BRCA1:p.Gln1756ProfsTer74", "BRCA1 p.Q1756Pfs*74"],
    ["CFTR p.G542*", "CFTR:p.Gly542Ter", "CFTR p.G542*"],
    ["CFTR p.Gly542Ter", "CFTR:p.Gly542Ter", "CFTR p.G542*"],
    ["CFTR p.G542X", "CFTR:p.Gly542Ter", "CFTR p.G542*"],
    ["EGFR p.E746_A750del", "EGFR:p.Glu746_Ala750del", "EGFR p.E746_A750del"],
    ["HBB p.E7V", "HBB:p.Glu7Val", "HBB p.E7V"],
  ])("%s", (input, hgvs, label) => {
    const v = ok(input);
    expect(v.kind).toBe("protein");
    if (v.kind !== "protein") return;
    expect(v.hgvs).toBe(hgvs);
    expect(v.label).toBe(label);
  });

  it("classifies change types", () => {
    expect(parseProteinChange("R175H")?.type).toBe("missense");
    expect(parseProteinChange("R213*")?.type).toBe("nonsense");
    expect(parseProteinChange("R175=")?.type).toBe("synonymous");
    expect(parseProteinChange("F508del")?.type).toBe("deletion");
    expect(parseProteinChange("A12dup")?.type).toBe("duplication");
    expect(parseProteinChange("K2_M3insQS")?.inserted).toBe("QS");
    expect(parseProteinChange("C28delinsWV")?.type).toBe("delins");
    expect(parseProteinChange("Q1756Pfs*74")).toMatchObject({
      type: "frameshift",
      fsStop: 74,
      alt: "P",
    });
  });

  it("round-trips three-letter and short forms", () => {
    const c = parseProteinChange("Lys2_Met3insGlnSer");
    expect(c).not.toBeNull();
    if (!c) return;
    expect(proteinChangeHgvs(c)).toBe("Lys2_Met3insGlnSer");
    expect(proteinChangeShort(c)).toBe("K2_M3insQS");
  });

  it("rejects malformed protein changes", () => {
    expect(parseProteinChange("R175")).toBeNull();
    expect(parseProteinChange("B175H")).toBeNull();
    expect(parseProteinChange("E750_A746del")).toBeNull();
    expect(parseProteinChange("*175H")).toBeNull();
  });
});

describe("coding, transcript, rsID and genomic input", () => {
  it("accepts gene and transcript cDNA changes", () => {
    expect(ok("BRCA1 c.5266dupC")).toMatchObject({ kind: "coding", hgvs: "BRCA1:c.5266dupC" });
    expect(ok("NM_000546.6:c.524G>A")).toMatchObject({
      kind: "coding",
      hgvs: "NM_000546.6:c.524G>A",
    });
    expect(ok("nm_000546.6:c.524g>a")).toMatchObject({ hgvs: "NM_000546.6:c.524G>A" });
    expect(ok("NM_000546.6(TP53):c.524G>A")).toMatchObject({ hgvs: "NM_000546.6:c.524G>A" });
    expect(ok("CFTR c.1521_1523delCTT")).toMatchObject({ hgvs: "CFTR:c.1521_1523delCTT" });
    expect(ok("BRCA2 c.68-7T>A")).toMatchObject({ hgvs: "BRCA2:c.68-7T>A" });
  });

  it("accepts rsIDs case-insensitively", () => {
    expect(ok("RS28934578")).toEqual({ kind: "rsid", rsid: "rs28934578", label: "rs28934578" });
  });

  it("accepts GRCh38 positions in several spellings", () => {
    for (const input of [
      "17-7675088-C-T",
      "chr17:7675088:C:T",
      "chr17 7675088 C T",
      "17:g.7675088C>T",
      "chr17:g.7675088C>T",
      "NC_000017.11:g.7675088C>T",
    ]) {
      expect(ok(input)).toMatchObject({
        kind: "genomic",
        chrom: "17",
        pos: 7675088,
        ref: "C",
        alt: "T",
        hgvs: "17:g.7675088C>T",
      });
    }
    expect(ok("chrX-100-A-G")).toMatchObject({ chrom: "X" });
  });

  it("converts VCF indels to HGVS", () => {
    expect(vcfToHgvs("17", 43057063, "G", "GG")).toBe("17:g.43057063_43057064insG");
    expect(vcfToHgvs("7", 117559592, "CTTT", "C")).toBe("7:g.117559593_117559595del");
    expect(vcfToHgvs("1", 10, "AT", "A")).toBe("1:g.11del");
    expect(vcfToHgvs("1", 10, "AT", "GC")).toBe("1:g.10_11delinsGC");
  });

  it("keeps C-orf gene symbols in HGNC case", () => {
    expect(normalizeGene("c9orf72")).toBe("C9orf72");
    expect(normalizeGene("brca1")).toBe("BRCA1");
  });

  it("builds the shareable query value", () => {
    expect(variantQueryValue(ok("tp53 arg175his"))).toBe("TP53 p.R175H");
    expect(variantQueryValue(ok("rs28934578"))).toBe("rs28934578");
    expect(variantQueryValue(ok("chr17:g.7675088C>T"))).toBe("17-7675088-C-T");
  });
});

describe("friendly errors", () => {
  it.each([
    ["", "empty"],
    ["   ", "empty"],
    ["TP53", "gene_only"],
    ["p.R175H", "missing_gene"],
    ["R175H", "missing_gene"],
    ["c.524G>A", "missing_gene"],
    ["BRCA1 deletion of exons 8-13", "unsupported"],
    ["TP53 p.?", "unsupported"],
    ["BCR::ABL1", "unsupported"],
    ["TP53 g.7675088C>T", "unsupported"],
    ["NM_000546.6:p.R175H", "unsupported"],
    ["TP53 p.R175", "unrecognized"],
    ["TP53 c.524G", "unrecognized"],
    ["hello world!", "unrecognized"],
    ["123ABC R175H", "bad_gene"],
    ["!!!", "unrecognized"],
    ["x".repeat(200), "too_long"],
  ])("%j -> %s", (input, code) => {
    expect(errorCode(input)).toBe(code);
  });

  it("names the gene in the gene-only hint", () => {
    const result = parseVariantInput("brca2");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.message).toContain("BRCA2");
  });
});
