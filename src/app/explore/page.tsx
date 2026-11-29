import type { Metadata } from "next";
import { Suspense } from "react";

import { PageShell } from "@/components/layout/PageShell";
import { Explorer } from "@/features/explore/Explorer";

export const metadata: Metadata = {
  title: "Explore a variant",
  description:
    "Enter a gene and HGVS change or an rsID to see the AlphaFold structure with the residue highlighted, an AlphaMissense heat map, and attributed ClinVar, gnomAD and UniProt evidence.",
  alternates: { canonical: "/explore" },
};

function Fallback() {
  return (
    <div className="container-page py-16" aria-busy="true">
      <div className="skeleton h-10 w-2/3" />
      <div className="skeleton mt-4 h-14 w-full rounded-3xl" />
    </div>
  );
}

export default function ExplorePage() {
  return (
    <PageShell>
      {/* The variant lives in the query string (?v=), read in the browser; the static HTML is a shell. */}
      <Suspense fallback={<Fallback />}>
        <Explorer />
      </Suspense>
    </PageShell>
  );
}
