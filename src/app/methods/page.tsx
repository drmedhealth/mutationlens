import type { Metadata } from "next";

import { PageHeader, PageShell } from "@/components/layout/PageShell";
import { PLDDT_COLOR, PLDDT_LABEL } from "@/lib/data/alphafold";
import { AM_THRESHOLDS } from "@/lib/data/alphamissense";
import { NEARBY_LIMIT } from "@/lib/data/clinvar";
import { SOURCES, SOURCE_ORDER } from "@/lib/data/sources";
import { SITE } from "@/lib/config/site";

export const metadata: Metadata = {
  title: "Methods and data sources",
  description:
    "How MutationLens resolves variants, which public datasets it reads (Ensembl, UniProt, AlphaFold DB, AlphaMissense, ClinVar, gnomAD, MyVariant.info), their licences and citations, and the limitations.",
  alternates: { canonical: "/methods" },
};

const STARS = [
  ["4", "practice guideline"],
  ["3", "reviewed by expert panel"],
  ["2", "criteria provided, multiple submitters, no conflicts"],
  ["1", "criteria provided, single submitter; or conflicting classifications"],
  ["0", "no assertion criteria provided / no classification provided"],
] as const;

export default function MethodsPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Methods"
        title="Methods, data sources and licences"
        lead="Everything MutationLens shows comes from a public dataset, fetched by your browser, and is attributed to that dataset. Nothing is re-classified."
      />
      <div className="container-page py-14">
        <article className="prose-page">
          <h2 id="sources">Data sources</h2>
          <p>
            Each source below is called directly from your browser (all support cross-origin
            requests). Responses are cached in memory for the tab and requests to each host are
            spaced out: at least 370 ms apart for NCBI (which asks for no more than 3 requests per
            second without an API key) and 80 ms for Ensembl. A request that gets a 429 or 503 is
            retried once, honouring Retry-After.
          </p>
        </article>

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          {SOURCE_ORDER.map((id) => {
            const s = SOURCES[id];
            return (
              <section key={id} className="card p-5" aria-labelledby={`src-${id}`}>
                <h3 id={`src-${id}`} className="text-lg">
                  <a href={s.homepage} target="_blank" rel="noreferrer">
                    {s.label}
                    <span className="sr-only"> (opens in a new tab)</span>
                  </a>
                </h3>
                <p className="mt-1 text-sm text-ink/85">{s.role}</p>
                <dl className="mt-3 space-y-1.5 text-sm">
                  <div>
                    <dt className="inline font-semibold">Licence: </dt>
                    <dd className="inline">
                      <a href={s.licenceUrl} target="_blank" rel="noreferrer">
                        {s.licence}
                      </a>
                    </dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Cite: </dt>
                    <dd className="inline text-ink/85">{s.citation}</dd>
                  </div>
                  <div>
                    <dt className="inline font-semibold">Browser connects to: </dt>
                    <dd className="inline font-mono text-xs">{s.connect.join(", ")}</dd>
                  </div>
                </dl>
                {s.note && (
                  <p className="mt-3 rounded-xl bg-sun-soft px-3 py-2 text-xs text-ink">{s.note}</p>
                )}
              </section>
            );
          })}
        </div>

        <article className="prose-page mt-12">
          <h2>How an input is resolved</h2>
          <ol>
            <li>
              <strong>Parse (offline).</strong> The text is checked against HGVS-style patterns for
              protein (p.) and coding (c.) changes on a gene or transcript, rsIDs and GRCh38
              positions. One- and three-letter amino acids, missing &quot;p.&quot; prefixes and
              ClinVar-style names such as NM_000546.6(TP53):c.524G&gt;A are accepted. Malformed
              input gets a specific message before any request.
            </li>
            <li>
              <strong>Resolve (Ensembl VEP).</strong> The HGVS or rsID is sent to the VEP REST
              endpoint with MANE, canonical, UniProt and VCF options. MutationLens uses the MANE
              Select transcript (or the canonical one when there is no MANE transcript), and the
              Swiss-Prot accession VEP reports for it. An rsID with several alternate alleles
              becomes a choice of alleles; nothing is guessed.
            </li>
            <li>
              <strong>Check numbering.</strong> The reference residue from VEP is compared with
              UniProt&apos;s canonical sequence at the same position. A mismatch (an isoform with
              different numbering) is shown as a warning.
            </li>
            <li>
              <strong>Gather evidence in parallel.</strong> UniProt entry and features; the
              AlphaFold DB prediction record for exactly the canonical accession, then its PDB model
              and its AlphaMissense substitution table (the <code>amAnnotationsUrl</code> field of
              the AlphaFold API); ClinVar records within a few bases of the GRCh38 position, matched
              to this exact allele by SPDI, then cDNA change, then a unique protein change; gnomAD
              v4 by variant ID (then by rsID, which catches indel normalisation differences).
            </li>
          </ol>

          <h2>Fallbacks</h2>
          <ul>
            <li>
              Ensembl unreachable: missense changes, rsIDs and GRCh38 SNVs are resolved through
              MyVariant.info (dbNSFP), using the Swiss-Prot canonical accession and its protein
              position. A banner says so.
            </li>
            <li>
              NCBI E-utilities unreachable: ClinVar is shown as a tally of submission records from
              MyVariant.info, clearly labelled as not being ClinVar&apos;s aggregate classification.
            </li>
            <li>
              gnomAD API unreachable: frequencies from MyVariant.info&apos;s gnomAD copy, labelled
              as such.
            </li>
            <li>
              Anything else unreachable: that card says &quot;Source unavailable&quot;; the rest of
              the page still works.
            </li>
          </ul>

          <h2>Reading the scores</h2>
          <h3>AlphaFold pLDDT</h3>
          <p>
            Per-residue confidence in the predicted local structure (0-100), stored in the
            model&apos;s B-factor column:
          </p>
          <ul className="not-prose list-none space-y-1 pl-0">
            {(Object.keys(PLDDT_LABEL) as (keyof typeof PLDDT_LABEL)[]).map((b) => (
              <li key={b} className="flex items-center gap-2 text-sm">
                <span
                  className="inline-block h-3.5 w-7 rounded"
                  style={{ backgroundColor: PLDDT_COLOR[b] }}
                />
                {PLDDT_LABEL[b]}
              </li>
            ))}
          </ul>
          <h3>AlphaMissense</h3>
          <p>
            A predicted pathogenicity score between 0 and 1 for each possible single amino-acid
            substitution. MutationLens uses the published thresholds: below {AM_THRESHOLDS.benign}{" "}
            likely benign, above {AM_THRESHOLDS.pathogenic} likely pathogenic, ambiguous in between.
            The heat map shows the mean of the 19 substitutions at each residue. These are
            predictions, not evidence that a variant causes disease.
          </p>
          <h3>ClinVar review stars</h3>
          <table className="not-prose my-4 w-full max-w-2xl text-left text-sm">
            <thead>
              <tr className="border-b border-line/40">
                <th scope="col" className="py-1 pr-4">
                  Stars
                </th>
                <th scope="col" className="py-1">
                  Review status
                </th>
              </tr>
            </thead>
            <tbody>
              {STARS.map(([n, s]) => (
                <tr key={n} className="border-b border-line/20">
                  <td className="py-1 pr-4 font-mono">{n}</td>
                  <td className="py-1">{s}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            The classification shown is ClinVar&apos;s aggregate germline classification, always
            written as &quot;ClinVar: &lt;classification&gt;, N★&quot;.
          </p>
          <h3>Nearby ClinVar variants</h3>
          <p>
            Up to {NEARBY_LIMIT} ClinVar records for the gene with a pathogenic or likely pathogenic
            classification, a missense molecular consequence and a single-gene scope are fetched.
            Each protein change is parsed from the MANE transcript title and kept only if its
            reference residue matches UniProt&apos;s sequence at that position, so a different
            isoform&apos;s numbering can&apos;t mark the wrong residue.
          </p>
          <h3>gnomAD</h3>
          <p>
            Allele count over allele number for exomes and genomes in gnomAD v4, and both combined.
            Absence from gnomAD means the variant was not observed in that cohort, not that it is
            harmful.
          </p>

          <h2>The optional AI explanation</h2>
          <p>
            The AI never sees anything except a numbered list of facts already on the page (each
            with its source). The system prompt requires a citation such as [F3] after each claim,
            the domain the change sits in, attribution of every classification, and forbids
            statements that a person has a condition,outside knowledge and medical advice. After the
            answer arrives, a deterministic check flags citations to facts that don&apos;t exist,
            claim-like lines without a citation, and wording that states a condition. Keys stay in
            your browser (AES-GCM with a non-extractable device key).
          </p>

          <h2>3D viewer</h2>
          <p>
            Structures are drawn with{" "}
            <a href="https://3dmol.org" target="_blank" rel="noreferrer">
              3Dmol.js
            </a>{" "}
            (BSD 3-Clause; Rego N, Koes D. Bioinformatics 2015;31:1322-1324), loaded only in the
            browser. The viewer is keyboard operable (arrows, + and −, F, R, Space) with on-screen
            buttons and a text description. Without WebGL, with reduced motion, or with 3D turned
            off in Settings, a static 2D projection of the C-alpha trace is shown instead.
          </p>

          <h2>Limitations</h2>
          <ul>
            <li>
              GRCh38 only. Variants are interpreted on the MANE Select (or canonical) transcript.
            </li>
            <li>
              Single-nucleotide variants and small insertions or deletions only. Structural
              variants, copy-number changes and fusions are not supported.
            </li>
            <li>
              AlphaFold DB has no models for some very long proteins, and AlphaMissense covers
              missense changes only.
            </li>
            <li>
              Intronic and non-coding variants have no protein position, so the structure is shown
              without a marker.
            </li>
            <li>
              Databases update independently; a classification here may lag the live source by a
              short time.
            </li>
          </ul>
          <p className="text-sm text-muted">
            Found a problem?{" "}
            <a href={SITE.newIssueUrl} target="_blank" rel="noreferrer">
              Open an issue
            </a>
            .
          </p>
        </article>
      </div>
    </PageShell>
  );
}
