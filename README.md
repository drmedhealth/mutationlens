# MutationLens

**See a variant in 3D, with the evidence beside it.** An open-source variant explorer for
clinicians, genetic counsellors, students and researchers.

Type a gene and HGVS change (`TP53 p.R175H`, `BRCA1 c.5266dupC`, `CFTR p.F508del`), a transcript
change (`NM_000546.6:c.524G>A`), an rsID (`rs28934578`) or a GRCh38 position (`17-7675088-C-T`).
MutationLens shows:

- an animated, interactive **3D protein structure** (the AlphaFold DB model of the canonical
  UniProt protein) with the changed residue glowing, coloured by pLDDT confidence or AlphaMissense;
- an **AlphaMissense heat map** across the whole protein (per-residue mean), the exact score for
  your substitution, and a matrix of every possible substitution nearby;
- **ClinVar** classification with review stars, **gnomAD** allele frequency, **UniProt** domains and
  sites at the position, and nearby ClinVar pathogenic missense variants on the 1D map and in 3D;
- an optional **bring-your-own-key AI** plain-language explanation built only from those facts,
  citing a fact for every claim.

> **For education and research, not a clinical report.** MutationLens never classifies a
> variant. Every classification is attributed to its source ("ClinVar: Pathogenic, 3★").
> Confirm any finding with a certified clinical lab.

Live at **[mutationlens.com](https://mutationlens.com)** · MIT licence · Developed by
**Dr. Nilesh Panchal**

## Features

- **Forgiving input.** One- or three-letter amino acids, with or without `p.`, ClinVar-style names
  (`NM_000546.6(TP53):c.524G>A`), reversed order, lower case. Unsupported or malformed input gets a
  specific message before anything is fetched.
- **Shareable URLs.** The variant lives in the query string (`/explore?v=TP53%20p.R175H`), and a
  multi-allelic rsID remembers the allele you picked. A variant is public reference data.
- **Example chips and a guided tour** on the explorer.
- **3D viewer (3Dmol.js)** with drag, zoom, keyboard controls (arrows, + and −, F, R, Space),
  on-screen buttons, hover read-outs, a text description and a static 2D projection when WebGL is
  missing, motion is reduced, or 3D is turned off.
- **Keyboard protein map.** The heat map is a slider: arrows move residue by residue and the
  substitution matrix follows.
- **Per-source status.** Each card loads independently; an outage says "Source unavailable" for
  that card only, and fallbacks are labelled.
- **BYOK AI** with Anthropic (`claude-opus-5-5` by default), OpenAI, Google Gemini, OpenRouter or a
  local Ollama. Keys are encrypted in your browser.
- Animated, colourful UI (R3F hero: a DNA double helix folding into a protein bundle), light and
  dark themes, WCAG 2.2 AA, and everything respects `prefers-reduced-motion`.

## How it works

1. **Parse** the input offline (`src/lib/variant/parse.ts`).
2. **Resolve** it with Ensembl VEP: GRCh38 position, MANE Select transcript, cDNA and protein
   change, consequence and the Swiss-Prot accession. If Ensembl is unreachable, missense changes,
   rsIDs and SNVs resolve through MyVariant.info (dbNSFP).
3. **Check numbering** against UniProt's canonical sequence.
4. **Fetch evidence in parallel**: UniProt entry and features; the AlphaFold DB prediction for the
   canonical accession, its PDB model and its AlphaMissense table (`amAnnotationsUrl`); ClinVar
   records at the position matched to this exact allele; gnomAD v4 frequency; ClinVar pathogenic
   missense variants in the gene.
5. **Explain (optional)**: the facts on the page become a numbered list; your AI provider writes a
   short explanation citing them; a deterministic check flags uncited claims, unknown fact ids and
   wording that states a condition.

Everything runs in your browser. There is no MutationLens server.

## Data sources and licences

| Source                                                                               | Used for                                           | Licence                                                         |
| ------------------------------------------------------------------------------------ | -------------------------------------------------- | --------------------------------------------------------------- |
| [Ensembl VEP REST](https://rest.ensembl.org)                                         | Resolution to GRCh38, MANE transcript, consequence | Ensembl data without restriction; code Apache 2.0               |
| [UniProtKB](https://www.uniprot.org)                                                 | Protein, sequence, function, domains and sites     | CC BY 4.0                                                       |
| [AlphaFold DB](https://alphafold.ebi.ac.uk)                                          | Predicted structure and pLDDT                      | CC BY 4.0, subject to EMBL-EBI Terms of Use                     |
| [AlphaMissense](https://github.com/google-deepmind/alphamissense) (via AlphaFold DB) | Substitution pathogenicity predictions             | CC BY 4.0 (since 13 March 2024); not validated for clinical use |
| [ClinVar](https://www.ncbi.nlm.nih.gov/clinvar/) via NCBI E-utilities                | Classification, review status, nearby variants     | Public domain; please cite                                      |
| [gnomAD v4](https://gnomad.broadinstitute.org) GraphQL API                           | Allele frequency                                   | CC0 1.0                                                         |
| [MyVariant.info](https://myvariant.info)                                             | Fallback for resolution, ClinVar and gnomAD        | Free API; aggregated sources keep their licences                |
| [3Dmol.js](https://3dmol.org)                                                        | 3D rendering                                       | BSD 3-Clause                                                    |

Citations for each dataset are on the [Methods page](https://mutationlens.com/methods). Every
endpoint was verified to allow cross-origin requests from a browser. Requests are cached in memory
for the tab and spaced politely per host (NCBI at most 3 per second).

## Privacy

- No accounts, analytics, cookies or server. Nothing about your lookups is stored.
- Your browser sends only the variant notation, gene, position or accession to the public APIs.
- The AI (optional) receives only the numbered public facts, directly from your browser.
- API keys are encrypted with AES-GCM using a non-extractable Web Crypto device key in IndexedDB.
- Never type a person's name or details into the search box. See [SECURITY.md](SECURITY.md).

## Run locally

Requires Node.js 22+.

```bash
npm install
npm run dev          # http://localhost:3401
npm run lint && npm run typecheck && npm test
npm run build        # static export in out/
npx playwright install chromium   # once
npm run test:e2e     # serves out/ and runs smoke tests with every API mocked
npm run preview      # serve out/ locally
```

No environment variables are needed. `NEXT_PUBLIC_SITE_URL` sets the canonical URL (defaults to
`https://mutationlens.com`).

## Deploy

MutationLens is a static site. `render.yaml` is a Render Blueprint: `npm ci && npm run build`,
publish `./out`, clean-URL rewrites for every route, security headers and a Content Security
Policy whose `connect-src` lists every data API and AI provider the browser calls. Any static host
works if you copy the rewrites and headers. The `postbuild` step
(`scripts/flatten-segment-prefetch.mjs`) fixes Next.js prefetch 404s on static hosts.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Security reports:
[SECURITY.md](SECURITY.md).

## Support

MutationLens is free. If it helps your teaching or research, you can
[support the project](https://mutationlens.com/support) or star the repository.

## Licence

[MIT](LICENSE) © 2026 Dr. Nilesh Panchal. Data remains under each source's licence.
