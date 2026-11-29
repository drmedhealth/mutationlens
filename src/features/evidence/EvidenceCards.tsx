"use client";

import { ExternalLink } from "lucide-react";
import type { ReactNode } from "react";

import { AM_CLASS_LABEL, AM_THRESHOLDS } from "@/lib/data/alphamissense";
import type { ResolvedVariant } from "@/lib/data/ensembl";
import { formatAf, formatAfScientific } from "@/lib/data/gnomad";
import type { Evidence } from "@/lib/data/lookup";
import { domainAt, featuresAt } from "@/lib/data/uniprot";
import { amColor, inkOn } from "@/lib/viz/colors";

import { FallbackNote, SourceCard, Stars } from "./SourceCard";

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-sm font-semibold"
    >
      {children}
      <ExternalLink aria-hidden className="size-3.5" />
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** Colour chip for a ClinVar classification; the words carry the meaning, colour only supports it. */
function classTone(c: string): string {
  if (/conflict/i.test(c)) return "bg-warn-soft text-ink border-warn/40";
  if (/pathogenic/i.test(c) && !/benign/i.test(c))
    return "bg-danger-soft text-ink border-danger/40";
  if (/benign/i.test(c)) return "bg-ok-soft text-ink border-ok/40";
  return "bg-surface-2 text-ink border-line/40";
}

export function ClinVarCard({ state }: { state: Evidence["clinvar"] }) {
  return (
    <SourceCard title="ClinVar" source="clinvar" state={state} tour="evidence" accent="pop">
      {(r, via, note) => (
        <div data-testid="clinvar-result">
          <p className="text-sm text-muted">
            {via === "myvariant"
              ? "ClinVar submissions (tally)"
              : "ClinVar aggregate germline classification"}
          </p>
          <p
            className={`mt-1 inline-flex flex-wrap items-center gap-2 rounded-xl border px-3 py-1.5 font-display text-lg font-extrabold ${classTone(r.classification)}`}
          >
            ClinVar: {r.classification}, {r.stars}★
          </p>
          <div className="mt-2 flex items-center gap-2 text-sm">
            <Stars n={r.stars} />
            <span className="text-muted">{r.reviewStatus || "review status not provided"}</span>
          </div>
          <dl className="mt-3 space-y-1.5 text-sm">
            {r.lastEvaluated && (
              <div className="flex gap-2">
                <dt className="text-muted">Last evaluated</dt>
                <dd className="font-semibold">{r.lastEvaluated}</dd>
              </div>
            )}
            {r.conditions.length > 0 && (
              <div>
                <dt className="text-muted">Conditions named in the record</dt>
                <dd className="mt-0.5">{r.conditions.slice(0, 6).join(" · ")}</dd>
              </div>
            )}
            {r.title && via !== "myvariant" && (
              <div>
                <dt className="sr-only">Record</dt>
                <dd className="font-mono text-xs text-muted">{r.title}</dd>
              </div>
            )}
          </dl>
          <div className="mt-3">
            <Ext href={r.url}>Open {r.accession || "in ClinVar"}</Ext>
          </div>
          <FallbackNote note={note} />
        </div>
      )}
    </SourceCard>
  );
}

export function GnomadCard({ state }: { state: Evidence["gnomad"] }) {
  return (
    <SourceCard title="Population frequency (gnomAD)" source="gnomad" state={state} accent="sun">
      {(f, _via, note) => {
        const hom = (f.exome?.homozygotes ?? 0) + (f.genome?.homozygotes ?? 0);
        return (
          <div data-testid="gnomad-result">
            <p className="font-display text-3xl font-extrabold text-ink">
              {formatAf(f.combinedAf)}
            </p>
            <p className="text-sm text-muted">
              allele frequency, exomes and genomes combined ({formatAfScientific(f.combinedAf)})
            </p>
            <table className="mt-3 w-full text-left text-sm">
              <caption className="sr-only">Allele counts by cohort</caption>
              <thead>
                <tr className="text-xs text-muted">
                  <th scope="col" className="font-semibold">
                    Cohort
                  </th>
                  <th scope="col" className="font-semibold">
                    Alleles
                  </th>
                  <th scope="col" className="font-semibold">
                    Frequency
                  </th>
                </tr>
              </thead>
              <tbody className="font-mono text-[13px]">
                {(["exome", "genome"] as const).map((k) => {
                  const c = f[k];
                  return (
                    <tr key={k}>
                      <th scope="row" className="py-0.5 font-sans font-semibold capitalize">
                        {k}s
                      </th>
                      <td>
                        {c
                          ? `${c.ac.toLocaleString("en-US")} / ${c.an.toLocaleString("en-US")}`
                          : "n/a"}
                      </td>
                      <td>{c ? formatAfScientific(c.af) : "n/a"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {f.via === "gnomad" && (
              <p className="mt-2 text-sm">Homozygotes: {hom.toLocaleString("en-US")}</p>
            )}
            {f.url && (
              <div className="mt-3">
                <Ext href={f.url}>Open in gnomAD</Ext>
              </div>
            )}
            <FallbackNote note={note} />
          </div>
        );
      }}
    </SourceCard>
  );
}

export function AlphaMissenseCard({
  state,
  variant,
}: {
  state: Evidence["alphamissense"];
  variant: ResolvedVariant;
}) {
  return (
    <SourceCard
      title="AlphaMissense prediction"
      source="alphamissense"
      state={state}
      accent="primary"
    >
      {({ lookup, profile }) => {
        const pos = variant.proteinStart;
        const mean = pos ? profile.means[pos] : undefined;
        if (!lookup) {
          return (
            <div className="space-y-2 text-sm">
              <p>
                AlphaMissense scores single amino-acid substitutions, so there is no score for this
                change type
                {variant.consequences[0]
                  ? ` (${variant.consequences[0].replaceAll("_", " ")})`
                  : ""}
                .
              </p>
              {mean !== undefined && !Number.isNaN(mean) && (
                <p>
                  Mean over all 19 substitutions at residue {pos}:{" "}
                  <strong>{mean.toFixed(2)}</strong>, which describes how sensitive this position is
                  predicted to be.
                </p>
              )}
            </div>
          );
        }
        const colour = amColor(lookup.score);
        return (
          <div data-testid="am-result">
            <div className="flex items-center gap-3">
              <span
                className="rounded-2xl border-2 border-ink px-3 py-1.5 font-mono text-2xl font-bold shadow-sticker-sm"
                style={{ backgroundColor: colour, color: inkOn(colour) }}
              >
                {lookup.score.toFixed(3)}
              </span>
              <div>
                <p className="font-display font-extrabold">
                  AlphaMissense: {AM_CLASS_LABEL[lookup.amClass]}
                </p>
                <p className="text-xs text-muted">
                  thresholds {AM_THRESHOLDS.benign} / {AM_THRESHOLDS.pathogenic}
                </p>
              </div>
            </div>
            <ul className="mt-3 space-y-1 text-sm">
              <li>
                Rank {lookup.rank} of {lookup.of} possible substitutions at this residue (1 =
                highest score).
              </li>
              {lookup.positionMean !== null && (
                <li>Position mean: {lookup.positionMean.toFixed(2)}</li>
              )}
            </ul>
            <p className="mt-3 text-xs text-muted">
              A computational prediction. Google DeepMind states AlphaMissense is not validated for
              clinical use.
            </p>
          </div>
        );
      }}
    </SourceCard>
  );
}

export function FeaturesCard({ state, pos }: { state: Evidence["protein"]; pos: number | null }) {
  return (
    <SourceCard
      title="Where it sits (UniProt)"
      source="uniprot"
      state={state}
      accent="ok"
      tour="domain"
    >
      {(info) => {
        const domain = pos ? domainAt(info, pos) : null;
        const all = pos ? featuresAt(info, pos) : [];
        return (
          <div data-testid="uniprot-result">
            <p className="text-sm text-muted">
              {info.name} ·{" "}
              <a href={info.url} target="_blank" rel="noreferrer" className="font-mono">
                {info.accession}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
            {pos ? (
              <p className="mt-2 font-display text-lg font-extrabold">
                {domain ? (
                  <>
                    Residue {pos} is in <span className="squiggle">{domain.description}</span>
                    <span className="ml-1 font-sans text-sm font-semibold text-muted">
                      ({domain.type}, {domain.start}-{domain.end})
                    </span>
                  </>
                ) : (
                  <>UniProt annotates no domain at residue {pos}</>
                )}
              </p>
            ) : (
              <p className="mt-2 text-sm">
                This change has no protein position (for example, it is intronic or non-coding).
              </p>
            )}
            {all.length > 0 && (
              <ul className="mt-3 space-y-1 text-sm">
                {all.slice(0, 8).map((f) => (
                  <li key={`${f.type}${f.start}${f.end}${f.description}`} className="flex gap-2">
                    <span className="shrink-0 rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-bold text-muted">
                      {f.type}
                    </span>
                    <span>
                      {f.description}{" "}
                      <span className="font-mono text-xs text-muted">
                        {f.start === f.end ? f.start : `${f.start}-${f.end}`}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {info.function && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-primary">
                  Protein function (UniProt)
                </summary>
                <p className="mt-2 leading-relaxed text-ink/85">
                  {info.function.replace(/\s*\(PubMed:[^)]*\)/g, "")}
                </p>
              </details>
            )}
          </div>
        );
      }}
    </SourceCard>
  );
}
