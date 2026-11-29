import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { Page, Route } from "@playwright/test";

/**
 * Serves every public data API from the recorded fixtures in src/lib/data/fixtures, so the
 * smoke tests are deterministic and never touch the real services. Pass `down` patterns to
 * simulate an outage for specific hosts.
 */

const FIXTURES = join(process.cwd(), "src/lib/data/fixtures");
const fixture = (name: string) => readFileSync(join(FIXTURES, name), "utf8");

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

const DATA_HOSTS =
  /https:\/\/(rest\.ensembl\.org|rest\.uniprot\.org|alphafold\.ebi\.ac\.uk|eutils\.ncbi\.nlm\.nih\.gov|gnomad\.broadinstitute\.org|myvariant\.info)\/.*/;

function json(route: Route, body: string, status = 200) {
  return route.fulfill({ status, headers: { ...CORS, "content-type": "application/json" }, body });
}

export async function mockApis(page: Page, options: { down?: RegExp[] } = {}) {
  const calls: string[] = [];
  const nearbyIds = (
    JSON.parse(fixture("clinvar-nearby-tp53.json")) as { result: { uids: string[] } }
  ).result.uids;
  await page.route(DATA_HOSTS, async (route) => {
    const request = route.request();
    const url = request.url();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    calls.push(`${request.method()} ${url}`);
    if (options.down?.some((re) => re.test(url))) {
      return route.fulfill({ status: 500, headers: CORS, body: "down" });
    }
    if (url.includes("rest.ensembl.org/vep/human/hgvs/TP53"))
      return json(route, fixture("vep-tp53-r175h.json"));
    if (url.includes("rest.ensembl.org/vep/human/id/rs28934578"))
      return json(route, fixture("vep-rs28934578.json"));
    if (url.includes("rest.ensembl.org/vep/human/hgvs/FOO1")) {
      return json(
        route,
        JSON.stringify({
          error: "Unable to parse HGVS notation: Could not get a Transcript object for 'FOO1'",
        }),
        400,
      );
    }
    if (url.includes("rest.uniprot.org/uniprotkb/P04637.json"))
      return json(route, fixture("uniprot-p04637.json"));
    if (url.endsWith("/api/prediction/P04637"))
      return json(route, fixture("alphafold-p04637.json"));
    if (url.endsWith(".pdb"))
      return route.fulfill({
        status: 200,
        headers: { ...CORS, "content-type": "text/plain" },
        body: fixture("af-p04637-170-180.pdb"),
      });
    if (url.endsWith(".csv"))
      return route.fulfill({
        status: 200,
        headers: { ...CORS, "content-type": "text/csv" },
        body: fixture("am-tp53-165-185.csv"),
      });
    if (url.includes("esearch.fcgi") && url.includes("%5Bgene%5D")) {
      return json(route, JSON.stringify({ esearchresult: { idlist: nearbyIds } }));
    }
    if (url.includes("esearch.fcgi")) return json(route, fixture("clinvar-esearch-7675088.json"));
    if (url.includes("esummary.fcgi") && url.includes("12374"))
      return json(route, fixture("clinvar-esummary-7675088.json"));
    if (url.includes("esummary.fcgi")) return json(route, fixture("clinvar-nearby-tp53.json"));
    if (url.includes("gnomad.broadinstitute.org/api"))
      return json(route, fixture("gnomad-17-7675088-C-T.json"));
    if (url.includes("myvariant.info/v1/query"))
      return json(route, fixture("myvariant-dbnsfp-tp53-r175h.json"));
    if (url.includes("myvariant.info/v1/variant/"))
      return json(route, fixture("myvariant-chr17-7675088-C-T.json"));
    return route.fulfill({ status: 404, headers: CORS, body: "not mocked" });
  });
  return calls;
}

/** Intercepts every AI provider so tests can never reach a real one. */
export async function mockProviders(page: Page, sse: string) {
  const calls: string[] = [];
  await page.route(
    /https:\/\/(api\.anthropic\.com|api\.openai\.com|generativelanguage\.googleapis\.com|openrouter\.ai)\/.*/,
    async (route) => {
      const method = route.request().method();
      if (method === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
      calls.push(`${method} ${route.request().url()}`);
      if (method === "GET") {
        return route.fulfill({
          status: 200,
          headers: { ...CORS, "content-type": "application/json" },
          body: '{"id":"claude-opus-5-5"}',
        });
      }
      return route.fulfill({
        status: 200,
        headers: { ...CORS, "content-type": "text/event-stream" },
        body: sse,
      });
    },
  );
  return calls;
}
