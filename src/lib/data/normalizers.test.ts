import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { normalizePredictions, parsePdbCa, plddtBand } from "./alphafold";
import { amClassOf, amLookup, parseAmCsv, windowMean } from "./alphamissense";
import {
  matchClinVarRecord,
  nearbyFromRecords,
  normalizeClinVarSummary,
  parseTitleProtein,
  reviewStars,
  vcfToSpdiParts,
} from "./clinvar";
import { classifyVepError, normalizeVep, residueLetter } from "./ensembl";
import { combineAf, formatAf, matchIndelInRegion, normalizeGnomad } from "./gnomad";
import { clinvarFromMyVariant, frequencyFromMyVariant, normalizeDbnsfpHit } from "./myvariant";
import { SOURCES, dataOrigins } from "./sources";
import { domainAt, featuresAt, normalizeUniprot, trackFeatures } from "./uniprot";

/** Recorded responses (captured from the live APIs once); unit tests never touch the network. */
function fixture(name: string): string {
  return readFileSync(join(process.cwd(), "src/lib/data/fixtures", name), "utf8");
}
function json(name: string): unknown {
  return JSON.parse(fixture(name)) as unknown;
}

describe("Ensembl VEP", () => {
  it("resolves a protein change to the MANE transcript, UniProt and GRCh38", () => {
    const [v, ...rest] = normalizeVep(json("vep-tp53-r175h.json"), "TP53 p.R175H");
    expect(rest).toHaveLength(0);
    expect(v).toMatchObject({
      gene: "TP53",
      maneSelect: "NM_000546.6",
      hgvsc: "c.524G>A",
      hgvsp: "p.Arg175His",
      proteinStart: 175,
      refAa: "R",
      altAa: "H",
      uniprot: "P04637",
      uniprotCanonical: true,
      variantId: "17-7675088-C-T",
      consequences: ["missense_variant"],
    });
    expect(v?.rsIds).toContain("rs28934578");
  });

  it("splits a multi-allelic rsID into one candidate per allele", () => {
    const all = normalizeVep(json("vep-rs28934578.json"), "rs28934578");
    expect(all.map((v) => v.variantId).sort()).toEqual([
      "17-7675088-C-A",
      "17-7675088-C-G",
      "17-7675088-C-T",
    ]);
    const t = all.find((v) => v.variantId === "17-7675088-C-T");
    expect(t?.hgvsp).toBe("p.Arg175His");
    expect(all.find((v) => v.variantId === "17-7675088-C-A")?.hgvsp).toBe("p.Arg175Leu");
  });

  it("handles a frameshift duplication with a per-transcript VCF string", () => {
    const [v] = normalizeVep(json("vep-brca1-c5266dupc.json"), "BRCA1 c.5266dupC");
    expect(v).toMatchObject({
      gene: "BRCA1",
      hgvsc: "c.5266dup",
      hgvsp: "p.Gln1756ProfsTer74",
      variantId: "17-43057063-G-GG",
      uniprot: "P38398",
      consequences: ["frameshift_variant"],
    });
  });

  it("handles an in-frame deletion", () => {
    const [v] = normalizeVep(json("vep-cftr-f508del.json"), "CFTR p.F508del");
    expect(v).toMatchObject({
      gene: "CFTR",
      hgvsp: "p.Phe508del",
      proteinStart: 508,
      refAa: "F",
      altAa: "-",
      uniprot: "P13569",
    });
    expect(residueLetter(v?.altAa ?? null)).toBe("-");
  });

  it("rejects responses of the wrong shape", () => {
    expect(() => normalizeVep({ error: "x" }, "x")).toThrow(/Unexpected response/);
  });

  it("classifies VEP error messages", () => {
    expect(
      classifyVepError(
        "Unable to parse HGVS notation 'FOO1:p.R175H': Could not get a Transcript object for 'FOO1'",
      ),
    ).toBe("unknown_gene");
    expect(
      classifyVepError(
        "Unable to parse HGVS notation 'TP53:p.W175H':  : Sequence translated from reference (CCT -> P) does not match input sequence (W)",
      ),
    ).toBe("reference_mismatch");
    expect(classifyVepError("Unable to parse HGVS notation 'X'")).toBe("unparseable");
    expect(classifyVepError("No variant found with ID 'rs1'")).toBe("not_found");
  });
});

describe("UniProt", () => {
  const info = normalizeUniprot(json("uniprot-p04637.json"));

  it("normalises the entry", () => {
    expect(info).toMatchObject({
      accession: "P04637",
      name: "Cellular tumor antigen p53",
      gene: "TP53",
      length: 393,
    });
    expect(info?.sequence[174]).toBe("R");
    expect(info?.function).toMatch(/tumor suppressor/i);
  });

  it("finds the domain at the variant position", () => {
    if (!info) throw new Error("no info");
    expect(domainAt(info, 175)).toMatchObject({ type: "DNA binding", start: 102, end: 292 });
    expect(domainAt(info, 330)).toMatchObject({ description: "Oligomerization" });
    expect(
      featuresAt(info, 176).some((f) => f.type === "Binding site" && /Zn/.test(f.description)),
    ).toBe(true);
    expect(trackFeatures(info).some((f) => /Interaction with/.test(f.description))).toBe(false);
  });

  it("returns null for junk", () => {
    expect(normalizeUniprot({ nope: true })).toBeNull();
  });
});

describe("AlphaFold DB", () => {
  it("picks the canonical entry, not an isoform, and reads the AlphaMissense URL", () => {
    const entry = normalizePredictions(json("alphafold-p04637.json"), "P04637");
    expect(entry).toMatchObject({
      entryId: "AF-P04637-F1",
      pdbUrl: "https://alphafold.ebi.ac.uk/files/AF-P04637-F1-model_v6.pdb",
      amAnnotationsUrl: "https://alphafold.ebi.ac.uk/files/AF-P04637-F1-aa-substitutions.csv",
      start: 1,
      end: 393,
    });
  });

  it("refuses file URLs on other hosts", () => {
    const tampered = [
      { entryId: "X", uniprotAccession: "P1", pdbUrl: "https://evil.example/x.pdb" },
    ];
    expect(normalizePredictions(tampered, "P1")).toBeNull();
  });

  it("reads the C-alpha trace and pLDDT from the PDB", () => {
    const ca = parsePdbCa(fixture("af-p04637-170-180.pdb"));
    expect(ca.map((a) => a.resi)).toEqual([170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180]);
    const r175 = ca.find((a) => a.resi === 175);
    expect(r175?.resn).toBe("ARG");
    expect(r175?.plddt).toBeGreaterThan(0);
    expect(plddtBand(95)).toBe("very_high");
    expect(plddtBand(80)).toBe("confident");
    expect(plddtBand(60)).toBe("low");
    expect(plddtBand(30)).toBe("very_low");
  });
});

describe("AlphaMissense", () => {
  const profile = parseAmCsv(fixture("am-tp53-165-185.csv"));

  it("parses the substitution table", () => {
    expect(profile.length).toBe(185);
    expect(profile.refs[175]).toBe("R");
    expect(profile.scores.get(175)?.size).toBe(19);
    expect(Number.isNaN(profile.means[10] ?? 0)).toBe(true);
  });

  it("looks up the exact substitution with its rank", () => {
    const hit = amLookup(profile, 175, "R", "H");
    expect(hit?.score).toBeGreaterThan(0.9);
    expect(hit?.amClass).toBe("likely_pathogenic");
    expect(hit?.rank).toBeGreaterThanOrEqual(1);
    expect(hit?.of).toBe(19);
    expect(amLookup(profile, 175, "W", "H")).toBeNull();
  });

  it("uses the published thresholds", () => {
    expect(amClassOf(0.2)).toBe("likely_benign");
    expect(amClassOf(0.4)).toBe("ambiguous");
    expect(amClassOf(0.9)).toBe("likely_pathogenic");
    expect(windowMean(profile, 170, 180)).toBeGreaterThan(0);
    expect(windowMean(profile, 1, 10)).toBeNull();
  });
});

describe("ClinVar", () => {
  const records = normalizeClinVarSummary(json("clinvar-esummary-7675088.json"));

  it("normalises esummary records with stars", () => {
    const r175h = records.find((r) => r.uid === "12374");
    expect(r175h).toMatchObject({
      classification: "Pathogenic",
      reviewStatus: "reviewed by expert panel",
      stars: 3,
      cdna: "c.524G>A",
      protein: { ref: "R", pos: 175, alt: "H", hgvs: "p.Arg175His" },
    });
    expect(r175h?.url).toBe("https://www.ncbi.nlm.nih.gov/clinvar/variation/12374/");
  });

  it("maps review status to stars", () => {
    expect(reviewStars("practice guideline")).toBe(4);
    expect(reviewStars("reviewed by expert panel")).toBe(3);
    expect(reviewStars("criteria provided, multiple submitters, no conflicts")).toBe(2);
    expect(reviewStars("criteria provided, conflicting classifications")).toBe(1);
    expect(reviewStars("criteria provided, single submitter")).toBe(1);
    expect(reviewStars("no assertion criteria provided")).toBe(0);
  });

  it("matches exactly the right allele at a multi-allelic site", () => {
    const [vep] = normalizeVep(json("vep-tp53-r175h.json"), "TP53 p.R175H");
    if (!vep) throw new Error("no vep");
    expect(matchClinVarRecord(records, vep)?.uid).toBe("12374");
    const other = {
      ...vep,
      vcf: { chrom: "17", pos: 7675088, ref: "C", alt: "G" },
      hgvsc: "c.524G>C",
      hgvsp: "p.Arg175Pro",
    };
    expect(matchClinVarRecord(records, other)).toBeNull();
  });

  it("converts VCF to SPDI parts", () => {
    expect(vcfToSpdiParts(7675088, "C", "T")).toEqual([7675087, "C", "T"]);
    expect(vcfToSpdiParts(117559592, "CTTT", "C")).toEqual([117559592, "TTT", ""]);
  });

  it("keeps only nearby variants whose residue fits the UniProt sequence", () => {
    const info = normalizeUniprot(json("uniprot-p04637.json"));
    if (!info) throw new Error("no info");
    const nearby = nearbyFromRecords(
      normalizeClinVarSummary(json("clinvar-nearby-tp53.json")),
      info.sequence,
    );
    expect(nearby.length).toBeGreaterThan(5);
    expect(nearby.every((v) => info.sequence[v.pos - 1] === v.ref)).toBe(true);
    expect([...nearby].sort((a, b) => a.pos - b.pos)).toEqual(nearby);
    const shifted = nearbyFromRecords(
      normalizeClinVarSummary(json("clinvar-nearby-tp53.json")),
      "M".repeat(400),
    );
    expect(shifted).toEqual([]);
  });

  it("parses protein changes from titles", () => {
    expect(parseTitleProtein("NM_000546.6(TP53):c.742C>T (p.Arg248Trp)")).toEqual({
      ref: "R",
      pos: 248,
      alt: "W",
      hgvs: "p.Arg248Trp",
    });
    expect(parseTitleProtein("NM_000492.4(CFTR):c.1521_1523del (p.Phe508del)")).toBeNull();
  });
});

describe("gnomAD", () => {
  it("normalises exome and genome counts", () => {
    const f = normalizeGnomad(json("gnomad-17-7675088-C-T.json"));
    expect(f.absent).toBe(false);
    expect(f.exome).toMatchObject({ ac: 6, an: 1461858 });
    expect(f.genome).toMatchObject({ ac: 1, an: 152204 });
    expect(f.combinedAf).toBeCloseTo(7 / (1461858 + 152204), 12);
    expect(f.url).toContain("17-7675088-C-T");
  });

  it("treats 'Variant not found' as absent, not an error", () => {
    const f = normalizeGnomad({
      errors: [{ message: "Variant not found" }],
      data: { variant: null },
    });
    expect(f.absent).toBe(true);
  });

  it("finds an indel whose gnomAD ID is normalised differently from Ensembl's", () => {
    const [vep] = normalizeVep(json("vep-cftr-f508del.json"), "CFTR p.F508del");
    if (!vep?.vcf) throw new Error("no vcf");
    expect(vep.variantId).not.toBe("7-117559590-ATCT-A");
    const query = {
      ...vep.vcf,
      transcriptId: vep.transcriptId,
      hgvsc: vep.hgvsc,
      hgvsp: vep.hgvsp,
    };
    const f = matchIndelInRegion(json("gnomad-region-cftr-f508del.json"), query);
    expect(f?.variantId).toBe("7-117559590-ATCT-A");
    expect(f?.exome?.ac).toBeGreaterThan(1000);
    // A different net length change never matches.
    expect(
      matchIndelInRegion(json("gnomad-region-cftr-f508del.json"), { ...query, alt: "CT" }),
    ).toBeNull();
  });

  it("formats tiny frequencies as ratios", () => {
    expect(formatAf(null)).toBe("Not available");
    expect(formatAf(0.25)).toBe("25.0%");
    expect(formatAf(0.012)).toBe("1.20%");
    expect(formatAf(1 / 230_000)).toBe("1 in 230,000");
    expect(combineAf(null, null)).toBeNull();
  });
});

describe("MyVariant.info fallback", () => {
  it("resolves a missense change from dbNSFP with the canonical UniProt position", () => {
    const hits = (json("myvariant-dbnsfp-tp53-r175h.json") as { hits: unknown[] }).hits;
    const v = normalizeDbnsfpHit(hits[0], "TP53 p.R175H");
    expect(v).toMatchObject({
      via: "myvariant",
      gene: "TP53",
      uniprot: "P04637",
      proteinStart: 175,
      refAa: "R",
      altAa: "H",
      variantId: "17-7675088-C-T",
      rsIds: ["rs28934578"],
    });
  });

  it("tallies ClinVar submissions and reads gnomAD frequencies", () => {
    const record = clinvarFromMyVariant(json("myvariant-chr17-7675088-C-T.json"));
    expect(record).toMatchObject({
      classification: "Pathogenic/Likely pathogenic",
      stars: 3,
      via: "myvariant",
      uid: "12374",
    });
    const freq = frequencyFromMyVariant(json("myvariant-chr17-7675088-C-T.json"), "17-7675088-C-T");
    expect(freq?.exome?.af).toBeCloseTo(3.97969e-6);
    expect(freq?.via).toBe("myvariant");
  });
});

describe("sources", () => {
  it("lists a licence and citation for every source", () => {
    for (const s of Object.values(SOURCES)) {
      expect(s.licence.length).toBeGreaterThan(3);
      expect(s.citation.length).toBeGreaterThan(10);
    }
    expect(SOURCES.alphamissense.licence).toMatch(/CC BY 4\.0/);
    expect(SOURCES.alphafold.licence).toMatch(/CC BY 4\.0/);
  });

  it("every data origin is allowed by the CSP in render.yaml", () => {
    const yaml = readFileSync(join(process.cwd(), "render.yaml"), "utf8");
    const csp = /^\s*connect-src ([^;]+);/m.exec(yaml)?.[1] ?? "";
    for (const origin of dataOrigins()) expect(csp.split(/\s+/)).toContain(origin);
    for (const ai of [
      "https://api.anthropic.com",
      "https://api.openai.com",
      "https://generativelanguage.googleapis.com",
      "https://openrouter.ai",
    ]) {
      expect(csp.split(/\s+/)).toContain(ai);
    }
  });
});
