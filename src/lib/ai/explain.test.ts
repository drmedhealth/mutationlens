import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { normalizePredictions, parsePdbCa } from "@/lib/data/alphafold";
import { amLookup, parseAmCsv } from "@/lib/data/alphamissense";
import { nearbyFromRecords, normalizeClinVarSummary } from "@/lib/data/clinvar";
import { normalizeVep } from "@/lib/data/ensembl";
import { normalizeGnomad } from "@/lib/data/gnomad";
import { EMPTY_EVIDENCE, checkNumbering, type Evidence } from "@/lib/data/lookup";
import { normalizeUniprot } from "@/lib/data/uniprot";

import {
  CLOSING_LINE,
  buildFacts,
  cleanModelOutput,
  explainMessages,
  explainSystemPrompt,
  reviewExplanation,
} from "./explain";

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), "src/lib/data/fixtures", name), "utf8");
}
const j = (name: string): unknown => JSON.parse(fixture(name)) as unknown;

function setup() {
  const [variant] = normalizeVep(j("vep-tp53-r175h.json"), "TP53 p.R175H");
  const protein = normalizeUniprot(j("uniprot-p04637.json"));
  const entry = normalizePredictions(j("alphafold-p04637.json"), "P04637");
  if (!variant || !protein || !entry) throw new Error("fixtures");
  const pdb = fixture("af-p04637-170-180.pdb");
  const profile = parseAmCsv(fixture("am-tp53-165-185.csv"));
  const clinvar = normalizeClinVarSummary(j("clinvar-esummary-7675088.json")).find(
    (r) => r.uid === "12374",
  );
  if (!clinvar) throw new Error("clinvar");
  const evidence: Evidence = {
    protein: { status: "ok", data: protein, via: "uniprot" },
    structure: { status: "ok", data: { entry, pdb, ca: parsePdbCa(pdb) }, via: "alphafold" },
    alphamissense: {
      status: "ok",
      data: { profile, lookup: amLookup(profile, 175, "R", "H") },
      via: "alphamissense",
    },
    clinvar: { status: "ok", data: clinvar, via: "clinvar" },
    gnomad: { status: "ok", data: normalizeGnomad(j("gnomad-17-7675088-C-T.json")), via: "gnomad" },
    nearby: {
      status: "ok",
      data: {
        variants: nearbyFromRecords(
          normalizeClinVarSummary(j("clinvar-nearby-tp53.json")),
          protein.sequence,
        ),
        truncated: false,
      },
      via: "clinvar",
    },
    numbering: checkNumbering(variant, protein),
  };
  return { variant, evidence };
}

describe("buildFacts", () => {
  it("builds numbered, attributed facts from every source", () => {
    const { variant, evidence } = setup();
    const facts = buildFacts(variant, evidence);
    expect(facts.map((f) => f.id)).toEqual(facts.map((_, i) => `F${i + 1}`));
    const text = facts.map((f) => `${f.source}: ${f.text}`).join("\n");
    expect(text).toContain("protein change p.Arg175His");
    expect(text).toContain('Residue 175 lies in dna binding "DNA binding" (residues 102-292)');
    expect(text).toContain(
      'ClinVar: Pathogenic; review status "reviewed by expert panel" (3 stars of 4)',
    );
    expect(text).toContain("Li-Fraumeni syndrome");
    expect(text).toMatch(/AlphaMissense score for this substitution: 0\.9\d\d \(likely pathogenic/);
    expect(text).toMatch(/residue 175 has pLDDT \d+\.\d/);
    expect(text).toMatch(/Population frequency: 1 in [\d,]+/);
    expect(text).toContain("Pathogenic or likely pathogenic missense variants in ClinVar");
  });

  it("states plainly when a source is unavailable instead of inventing", () => {
    const { variant, evidence } = setup();
    const facts = buildFacts(variant, {
      ...evidence,
      clinvar: { status: "error", message: "down", source: "clinvar" },
      gnomad: { status: "empty", message: "Not found in gnomAD v4." },
    });
    const text = facts.map((f) => f.text).join("\n");
    expect(text).toContain("ClinVar was unavailable");
    expect(text).toContain("Not found in gnomAD v4.");
    expect(text).not.toContain("Pathogenic;");
  });

  it("works with nothing but the resolved variant", () => {
    const { variant } = setup();
    const facts = buildFacts(variant, EMPTY_EVIDENCE);
    expect(facts).toHaveLength(1);
    expect(facts[0]?.source).toBe("Ensembl VEP");
  });

  it("says when UniProt annotates no domain at the residue", () => {
    const { variant, evidence } = setup();
    if (evidence.protein.status !== "ok") throw new Error();
    const bare = { ...evidence.protein.data, features: [] };
    const facts = buildFacts(variant, {
      ...evidence,
      protein: { status: "ok", data: bare, via: "uniprot" },
    });
    expect(
      facts.some((f) =>
        f.text.startsWith("UniProt annotates no domain or named region at residue 175"),
      ),
    ).toBe(true);
  });
});

describe("prompt", () => {
  it("forbids diagnosis and outside knowledge, and requires citations and the domain", () => {
    const system = explainSystemPrompt();
    expect(system).toMatch(/Use ONLY the numbered facts/);
    expect(system).toMatch(/Never diagnose/);
    expect(system).toMatch(/Cite the fact id/);
    expect(system).toMatch(/which domain or region/);
    expect(system).toMatch(/ClinVar: Pathogenic, 3 stars/);
    expect(system).toContain(CLOSING_LINE);
  });

  it("wraps the facts as data with their ids and sources", () => {
    const { variant, evidence } = setup();
    const facts = buildFacts(variant, evidence);
    const [message] = explainMessages("TP53 p.R175H", facts);
    expect(message?.role).toBe("user");
    expect(message?.text).toContain("<facts>");
    expect(message?.text).toContain("[F1] (Ensembl VEP)");
    expect(message?.text.match(/^\[F\d+\]/gm)).toHaveLength(facts.length);
  });
});

describe("reviewExplanation", () => {
  const facts = [
    { id: "F1", source: "Ensembl VEP", text: "x" },
    { id: "F2", source: "ClinVar", text: "y" },
  ];

  it("passes a well-cited answer", () => {
    const text = `## In one sentence\nA missense change in the DNA-binding domain [F1].\n## What the sources say\n- ClinVar: Pathogenic, 3 stars [F2].\n${CLOSING_LINE}`;
    expect(reviewExplanation(text, facts)).toEqual({
      unknownIds: [],
      uncitedLines: 0,
      bannedPhrases: [],
      hasClosingLine: true,
    });
  });

  it("flags invented ids, uncited claims and diagnostic wording", () => {
    const text =
      "ClinVar says Pathogenic [F9].\nThe variant sits in a domain.\nThis would diagnose Li-Fraumeni; you have a high risk.";
    const review = reviewExplanation(text, facts);
    expect(review.unknownIds).toEqual(["F9"]);
    expect(review.uncitedLines).toBe(1);
    expect(review.bannedPhrases).toEqual(expect.arrayContaining(["diagnose"]));
    expect(review.hasClosingLine).toBe(false);
  });

  it("strips code fences", () => {
    expect(cleanModelOutput("```text\nHello\n```")).toBe("Hello");
  });
});
