import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader, PageShell } from "@/components/layout/PageShell";
import { RESEARCH_NOTICE, SITE } from "@/lib/config/site";

export const metadata: Metadata = {
  title: "Terms",
  description:
    "Terms of use for MutationLens, an open-source 3D variant explorer for education and research.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Terms" title="Terms of use" lead={RESEARCH_NOTICE} />
      <div className="container-page py-14">
        <article className="prose-page">
          <h2>What MutationLens does</h2>
          <p>
            {SITE.name} displays public reference data about a genetic variant (structure
            predictions, population frequencies, database classifications and protein annotations)
            for education and research. It is not a medical device, it does not produce clinical
            reports, and it does not classify variants or evaluate any person.
          </p>

          <h2>Your responsibilities</h2>
          <ul>
            <li>
              Do not use MutationLens output as the basis of a clinical decision. Classifications
              shown are those published by their sources (for example ClinVar) and are attributed to
              them. Confirm any finding with a certified clinical laboratory.
            </li>
            <li>
              AlphaFold structures and AlphaMissense scores are computational predictions. Google
              DeepMind states that AlphaMissense has not been validated for, and is not approved
              for, clinical use.
            </li>
            <li>
              Only enter variant notation. Never enter a person&apos;s name, date of birth, record
              number or any other personal information; the search box is not designed for it and
              the variant appears in the page address.
            </li>
            <li>
              The optional AI explanation can be wrong even when it cites its facts. Read it against
              the cards on the page. Your use of an AI provider is governed by your agreement with
              that provider, including any API costs.
            </li>
            <li>
              Each dataset keeps its own licence and terms (see <Link href="/methods">Methods</Link>
              ). You are responsible for complying with them when you reuse data you see here.
            </li>
          </ul>

          <h2>Open source licence</h2>
          <p>
            The software is released under the MIT License and provided “as is”, without warranty of
            any kind. In no event shall the authors be liable for any claim, damages or other
            liability arising from its use. See the{" "}
            <a href={`${SITE.repoUrl}/blob/main/LICENSE`} target="_blank" rel="noreferrer">
              LICENSE
            </a>{" "}
            file.
          </p>

          <h2>Changes</h2>
          <p>
            These terms may change as the project evolves. Changes are recorded in the repository.
          </p>
          <p className="text-sm text-muted">Last updated 28 November 2026.</p>
        </article>
      </div>
    </PageShell>
  );
}
