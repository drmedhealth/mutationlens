<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# MutationLens: rules for contributors and coding agents

MutationLens is a **static, client-side** 3D variant explorer for education and research. A
variant goes in (gene + HGVS, transcript HGVS, rsID or GRCh38 position); out come the AlphaFold
structure with the residue highlighted, an AlphaMissense heat map, attributed ClinVar, gnomAD and
UniProt evidence, and an optional bring-your-own-key AI explanation built only from those facts.

The app is a static export (`output: "export"`): no route handlers that need a server, no server
actions, no `headers()` or `cookies()`, no middleware/proxy. All data is fetched by the browser.

## Non-negotiable product rules

1. **Education and research, not a clinical report.** Never classify a variant. Always attribute
   ("ClinVar: Pathogenic, 3★"), show `RESEARCH_NOTICE` near results and AI output, and say
   "confirm with a certified clinical lab".
2. **Wording.** Never use "diagnose", "AI doctor", "FDA approved" or "HIPAA compliant" in UI or
   docs (CI greps for them). The AI prompt forbids diagnosis; `reviewExplanation` flags it.
3. **AI sees only structured facts.** `buildFacts` in `src/lib/ai/explain.ts` is the only input;
   every claim must cite a fact id. Never call an AI provider in tests.
4. **Store nothing about lookups.** Results live in memory (`useLookup` + the per-session fetch
   cache). localStorage holds preferences and encrypted keys only. The variant in the URL is
   public reference data; never add anything personal to it.
5. **Degrade per source.** Every source has its own `SourceState`. An outage marks one card
   "Source unavailable" and must never look like "no data". Fallbacks are labelled.
6. **Be a courteous API client.** All requests go through `fetchData` (`src/lib/data/http.ts`):
   session cache, per-host spacing (NCBI at most 3 per second), one polite retry. Unit tests use
   recorded fixtures in `src/lib/data/fixtures/`, never the live network.
7. **New network destinations** require updating `src/lib/data/sources.ts`, the CSP in
   `render.yaml` (a unit test checks they match), `SECURITY.md`, the privacy and methods pages.
8. **Accessible (WCAG 2.2 AA).** The 3D viewer is keyboard operable with on-screen buttons and a
   text description, and falls back to a 2D projection without WebGL, with reduced motion or with
   3D off. The protein map is a keyboard slider. All motion respects `prefers-reduced-motion`.
9. **Design:** flat poster palette from `src/app/globals.css` tokens (navy, electric blue, sun
   yellow, hot pink, sticker shadows). Solid colours only (CI greps for colour blends), dark mode
   for every surface.

## Layout

| Path                             | What                                                               |
| -------------------------------- | ------------------------------------------------------------------ |
| `src/lib/config/site.ts`         | Brand name, `SITE_URL`, repo URL, research notice.                 |
| `src/lib/variant/`               | Offline input parser (HGVS, rsID, GRCh38), amino acids, examples.  |
| `src/lib/data/`                  | One module per source, `http.ts` (cache, rate limit), `lookup.ts`. |
| `src/lib/data/fixtures/`         | Recorded API responses for unit tests.                             |
| `src/lib/ai/`                    | Provider adapters, `explain.ts` (facts, prompt, citation check).   |
| `src/lib/crypto/`, `src/lib/db/` | Encrypted key vault (non-extractable AES-GCM device key).          |
| `src/features/structure/`        | 3Dmol.js viewer, 2D fallback, colouring.                           |
| `src/features/track/`            | AlphaMissense heat map, domains, ClinVar lollipops, matrix.        |
| `src/features/explore/`          | Explorer page, `useLookup`, summary, source status.                |
| `src/features/hero/`             | R3F hero (helix to protein) with a static 2D fallback.             |
| `e2e/`                           | Playwright smoke tests; every external API and AI provider mocked. |

## Code standards

TypeScript strict with `noUncheckedIndexedAccess`; no `any`, no non-null `!` outside tests;
inline type imports. `npm run lint`, `npm run typecheck`, `npm test`, `npm run build` and
`npm run test:e2e` must pass with zero warnings. Prettier at 100 columns. Comments explain why.
Tests live next to code as `*.test.ts(x)`. Dev server: `npm run dev` on port 3401.
