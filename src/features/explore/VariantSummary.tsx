"use client";

import { motion } from "framer-motion";
import { AlertTriangle, ExternalLink } from "lucide-react";

import type { ResolvedVariant } from "@/lib/data/ensembl";
import type { Evidence } from "@/lib/data/lookup";
import { toThreeLetter } from "@/lib/variant/aminoAcids";

function short(hgvsp: string | null): string | null {
  if (!hgvsp) return null;
  return hgvsp.replace(/([A-Z][a-z]{2})/g, (three) => {
    const map: Record<string, string> = {
      Ala: "A",
      Arg: "R",
      Asn: "N",
      Asp: "D",
      Cys: "C",
      Gln: "Q",
      Glu: "E",
      Gly: "G",
      His: "H",
      Ile: "I",
      Leu: "L",
      Lys: "K",
      Met: "M",
      Phe: "F",
      Pro: "P",
      Ser: "S",
      Thr: "T",
      Trp: "W",
      Tyr: "Y",
      Val: "V",
      Ter: "*",
      Sec: "U",
    };
    return map[three] ?? three;
  });
}

function Link({ href, children }: { href: string; children: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 rounded-full border border-line/40 bg-surface px-3 py-1 text-xs font-bold no-underline hover:border-primary"
    >
      {children}
      <ExternalLink aria-hidden className="size-3" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

export function VariantSummary({
  variant,
  evidence,
  candidates,
  selected,
  onSelect,
}: {
  variant: ResolvedVariant;
  evidence: Evidence;
  candidates: readonly ResolvedVariant[];
  selected: number;
  onSelect: (index: number) => void;
}) {
  const protein = evidence.protein.status === "ok" ? evidence.protein.data : null;
  const headline = short(variant.hgvsp);
  const consequence = variant.consequences.map((c) => c.replaceAll("_", " "));
  return (
    <section
      aria-labelledby="variant-title"
      className="card relative overflow-hidden p-5 sm:p-6"
      data-tour="summary"
    >
      <span aria-hidden className="absolute -top-10 -right-10 size-40 rounded-full bg-sun-soft" />
      <div className="relative">
        <p className="eyebrow">Resolved variant · GRCh38</p>
        <motion.h2
          id="variant-title"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-3 text-3xl break-words sm:text-4xl"
        >
          <span className="text-primary">{variant.gene ?? "Unknown gene"}</span>{" "}
          <span className="font-mono">
            {headline ?? variant.hgvsc ?? variant.variantId ?? variant.input}
          </span>
        </motion.h2>
        {protein && <p className="mt-1 text-muted">{protein.name}</p>}

        <dl className="mt-4 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {variant.hgvsp && (
            <div>
              <dt className="text-xs text-muted">Protein (HGVS)</dt>
              <dd className="font-mono font-semibold">{variant.hgvsp}</dd>
            </div>
          )}
          {variant.hgvsc && (
            <div>
              <dt className="text-xs text-muted">
                cDNA{variant.maneSelect ? ` on ${variant.maneSelect} (MANE Select)` : ""}
              </dt>
              <dd className="font-mono font-semibold">{variant.hgvsc}</dd>
            </div>
          )}
          {variant.variantId && (
            <div>
              <dt className="text-xs text-muted">Genomic (GRCh38)</dt>
              <dd className="font-mono font-semibold">{variant.variantId}</dd>
            </div>
          )}
          {consequence.length > 0 && (
            <div>
              <dt className="text-xs text-muted">Consequence (Ensembl VEP)</dt>
              <dd className="font-semibold capitalize">
                {consequence.join(", ")}
                {variant.impact ? ` · ${variant.impact.toLowerCase()} impact` : ""}
              </dd>
            </div>
          )}
          {variant.proteinStart && (
            <div>
              <dt className="text-xs text-muted">Residue</dt>
              <dd className="font-semibold">
                {toThreeLetter(variant.refAa ?? "") ?? variant.refAa} {variant.proteinStart}
                {variant.exon ? ` · exon ${variant.exon}` : ""}
              </dd>
            </div>
          )}
          {variant.rsIds.length > 0 && (
            <div>
              <dt className="text-xs text-muted">dbSNP</dt>
              <dd className="font-mono font-semibold">{variant.rsIds.slice(0, 3).join(", ")}</dd>
            </div>
          )}
        </dl>

        {candidates.length > 1 && (
          <fieldset className="mt-5">
            <legend className="label">
              This rsID has {candidates.length} alternate alleles. Choose one:
            </legend>
            <div className="flex flex-wrap gap-2">
              {candidates.map((c, i) => (
                <label
                  key={`${c.variantId ?? i}`}
                  className={`chip cursor-pointer font-mono text-[13px] ${i === selected ? "chip-active" : ""}`}
                >
                  <input
                    type="radio"
                    name="allele"
                    className="sr-only"
                    checked={i === selected}
                    onChange={() => onSelect(i)}
                  />
                  {c.variantId ?? `allele ${i + 1}`}
                  {c.hgvsp ? ` · ${short(c.hgvsp)}` : ""}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {evidence.numbering && !evidence.numbering.ok && (
          <p
            className="mt-4 flex gap-2 rounded-xl border border-warn/40 bg-warn-soft p-3 text-sm"
            role="note"
          >
            <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />
            {evidence.numbering.message}
          </p>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {variant.variantId && (
            <Link
              href={`https://www.ensembl.org/Homo_sapiens/Location/View?r=${variant.vcf?.chrom}:${variant.vcf?.pos}`}
            >
              Ensembl
            </Link>
          )}
          {variant.rsIds[0] && (
            <Link href={`https://www.ncbi.nlm.nih.gov/snp/${variant.rsIds[0]}`}>dbSNP</Link>
          )}
          {protein && <Link href={protein.url}>{`UniProt ${protein.accession}`}</Link>}
          {variant.uniprot && (
            <Link href={`https://alphafold.ebi.ac.uk/entry/${variant.uniprot}`}>AlphaFold DB</Link>
          )}
        </div>
      </div>
    </section>
  );
}
