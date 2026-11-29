import { readFileSync } from "node:fs";
import { join } from "node:path";

import { beforeEach, describe, expect, it } from "vitest";

import { parseVariantInput, type ParsedVariant } from "@/lib/variant/parse";

import { fetchData, resetDataCache, SourceError, type FetchLike } from "./http";
import { EMPTY_EVIDENCE, loadEvidence, resolveVariant, type Evidence } from "./lookup";

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), "src/lib/data/fixtures", name), "utf8");
}

function parsed(input: string): ParsedVariant {
  const r = parseVariantInput(input);
  if (!r.ok) throw new Error(r.error.message);
  return r.variant;
}

const json = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "application/json" } });

interface MockOptions {
  down?: RegExp[];
}

/** Routes each request to a recorded fixture; records every URL. Never touches the network. */
function routedFetch(options: MockOptions = {}) {
  const calls: string[] = [];
  const nearby = JSON.parse(fixture("clinvar-nearby-tp53.json")) as { result: { uids: string[] } };
  const impl: FetchLike = async (url, init) => {
    calls.push(url);
    if (options.down?.some((re) => re.test(url))) return new Response("down", { status: 500 });
    if (url.startsWith("https://rest.ensembl.org/vep/human/hgvs/TP53"))
      return json(fixture("vep-tp53-r175h.json"));
    if (url.startsWith("https://rest.ensembl.org/vep/human/hgvs/FOO1")) {
      return json(
        JSON.stringify({
          error:
            "Unable to parse HGVS notation 'FOO1:p.Arg175His': Could not get a Transcript object for 'FOO1'",
        }),
        400,
      );
    }
    if (url.startsWith("https://rest.uniprot.org/uniprotkb/P04637.json"))
      return json(fixture("uniprot-p04637.json"));
    if (url === "https://alphafold.ebi.ac.uk/api/prediction/P04637")
      return json(fixture("alphafold-p04637.json"));
    if (url.endsWith(".pdb")) return new Response(fixture("af-p04637-170-180.pdb"));
    if (url.endsWith(".csv")) return new Response(fixture("am-tp53-165-185.csv"));
    if (url.includes("esearch.fcgi") && url.includes("%5Bgene%5D")) {
      return json(JSON.stringify({ esearchresult: { idlist: nearby.result.uids } }));
    }
    if (url.includes("esearch.fcgi")) return json(fixture("clinvar-esearch-7675088.json"));
    if (url.includes("esummary.fcgi") && url.includes("12374"))
      return json(fixture("clinvar-esummary-7675088.json"));
    if (url.includes("esummary.fcgi")) return json(fixture("clinvar-nearby-tp53.json"));
    if (url === "https://gnomad.broadinstitute.org/api" && init?.method === "POST")
      return json(fixture("gnomad-17-7675088-C-T.json"));
    if (url.startsWith("https://myvariant.info/v1/query"))
      return json(fixture("myvariant-dbnsfp-tp53-r175h.json"));
    if (url.startsWith("https://myvariant.info/v1/variant/"))
      return json(fixture("myvariant-chr17-7675088-C-T.json"));
    return new Response("not mocked", { status: 404 });
  };
  return { impl, calls };
}

async function collect(fetchImpl: FetchLike): Promise<Evidence> {
  const r = await resolveVariant(parsed("TP53 p.R175H"), { fetchImpl });
  if (!r.ok) throw new Error(r.message);
  const variant = r.candidates[0];
  if (!variant) throw new Error("no candidate");
  let evidence: Evidence = EMPTY_EVIDENCE;
  await loadEvidence(variant, (patch) => (evidence = { ...evidence, ...patch }), { fetchImpl });
  return evidence;
}

beforeEach(() => resetDataCache());

describe("lookup", () => {
  it("fills every card from its own source", async () => {
    const { impl, calls } = routedFetch();
    const e = await collect(impl);
    expect(e.protein.status).toBe("ok");
    expect(e.numbering?.ok).toBe(true);
    expect(e.structure.status === "ok" && e.structure.data.ca.length).toBe(11);
    expect(e.alphamissense.status === "ok" && e.alphamissense.data.lookup?.amClass).toBe(
      "likely_pathogenic",
    );
    expect(e.clinvar.status === "ok" && e.clinvar.data).toMatchObject({
      classification: "Pathogenic",
      stars: 3,
      via: "eutils",
    });
    expect(e.gnomad.status === "ok" && e.gnomad.data.via).toBe("gnomad");
    expect(e.nearby.status === "ok" && e.nearby.data.variants.length).toBeGreaterThan(0);
    // The fallback is never touched when the primary sources answer.
    expect(calls.some((u) => u.includes("myvariant.info"))).toBe(false);
  }, 20_000);

  it("falls back per source and marks only the failed one", async () => {
    const { impl } = routedFetch({
      down: [/eutils\.ncbi/, /gnomad\.broadinstitute/, /alphafold\.ebi\.ac\.uk\/api/],
    });
    const e = await collect(impl);
    expect(e.clinvar.status === "ok" && e.clinvar.via).toBe("myvariant");
    expect(e.clinvar.status === "ok" && e.clinvar.note).toMatch(/tally/);
    expect(e.gnomad.status === "ok" && e.gnomad.via).toBe("myvariant");
    expect(e.structure).toMatchObject({ status: "error", source: "alphafold" });
    expect(e.alphamissense).toMatchObject({ status: "error" });
    expect(e.nearby).toMatchObject({ status: "error", source: "clinvar" });
    expect(e.protein.status).toBe("ok");
  }, 20_000);

  it("resolves through MyVariant when Ensembl is down", async () => {
    const { impl } = routedFetch({ down: [/rest\.ensembl\.org/] });
    const r = await resolveVariant(parsed("TP53 p.R175H"), { fetchImpl: impl });
    expect(r.ok && r.via).toBe("myvariant");
    expect(r.ok && r.candidates[0]?.uniprot).toBe("P04637");
    expect(r.ok && r.note).toMatch(/Ensembl VEP is unavailable/);
  });

  it("reports input problems without falling back", async () => {
    const { impl, calls } = routedFetch();
    const r = await resolveVariant(parsed("FOO1 p.R175H"), { fetchImpl: impl });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.outage).toBe(false);
    expect(!r.ok && r.message).toMatch(/doesn't recognise the gene/);
    expect(calls.some((u) => u.includes("myvariant"))).toBe(false);
  });

  it("says Ensembl is down when nothing can resolve the input", async () => {
    const { impl } = routedFetch({ down: [/rest\.ensembl\.org/, /myvariant/] });
    const r = await resolveVariant(parsed("BRCA1 c.5266dupC"), { fetchImpl: impl });
    expect(!r.ok && r.outage).toBe(true);
  });
});

describe("fetchData", () => {
  it("caches identical requests for the session", async () => {
    let n = 0;
    const impl: FetchLike = async () => {
      n++;
      return json('{"a":1}');
    };
    await fetchData("https://rest.uniprot.org/x", { source: "uniprot", fetchImpl: impl });
    await fetchData("https://rest.uniprot.org/x", { source: "uniprot", fetchImpl: impl });
    expect(n).toBe(1);
  });

  it("evicts failures so a retry really retries", async () => {
    let n = 0;
    const impl: FetchLike = async () => {
      n++;
      return n === 1 ? new Response("x", { status: 500 }) : json('{"ok":true}');
    };
    await expect(
      fetchData("https://rest.uniprot.org/y", { source: "uniprot", fetchImpl: impl }),
    ).rejects.toBeInstanceOf(SourceError);
    await expect(
      fetchData("https://rest.uniprot.org/y", { source: "uniprot", fetchImpl: impl }),
    ).resolves.toEqual({ ok: true });
  });

  it("one caller aborting never poisons the shared cached request", async () => {
    let n = 0;
    const impl: FetchLike = async () => {
      n++;
      await new Promise((r) => setTimeout(r, 30));
      return json('{"v":1}');
    };
    const first = new AbortController();
    const a = fetchData("https://rest.uniprot.org/shared", {
      source: "uniprot",
      fetchImpl: impl,
      signal: first.signal,
    });
    first.abort();
    await expect(a).rejects.toMatchObject({ kind: "aborted" });
    const b = await fetchData("https://rest.uniprot.org/shared", {
      source: "uniprot",
      fetchImpl: impl,
    });
    expect(b).toEqual({ v: 1 });
    expect(n).toBe(1);
  });

  it("turns network failures into a tagged SourceError", async () => {
    const impl: FetchLike = async () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(
      fetchData("https://myvariant.info/z", { source: "myvariant", fetchImpl: impl }),
    ).rejects.toMatchObject({
      source: "myvariant",
      kind: "network",
    });
  });

  it("spaces requests to NCBI to stay under 3 per second", async () => {
    const times: number[] = [];
    const impl: FetchLike = async () => {
      times.push(Date.now());
      return json("{}");
    };
    await Promise.all(
      [1, 2, 3].map((i) =>
        fetchData(`https://eutils.ncbi.nlm.nih.gov/q${i}`, { source: "clinvar", fetchImpl: impl }),
      ),
    );
    const sorted = times.sort((a, b) => a - b);
    expect((sorted[2] ?? 0) - (sorted[0] ?? 0)).toBeGreaterThanOrEqual(700);
  });
});
