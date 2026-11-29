"use client";

import { motion } from "framer-motion";
import { Compass, Link2, RefreshCw } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Notice } from "@/components/ui/Notice";
import { ExplainPanel } from "@/features/ai/ExplainPanel";
import {
  AlphaMissenseCard,
  ClinVarCard,
  FeaturesCard,
  GnomadCard,
} from "@/features/evidence/EvidenceCards";
import { SearchBox } from "@/features/search/SearchBox";
import { StructureCard } from "@/features/structure/StructureCard";
import { Tour } from "@/features/tour/Tour";
import { ProteinTrack } from "@/features/track/ProteinTrack";
import { RESEARCH_NOTICE } from "@/lib/config/site";
import { useSettingsStore } from "@/stores/settingsStore";

import { SourcesStatus } from "./SourcesStatus";
import { useLookup } from "./useLookup";
import { VariantSummary } from "./VariantSummary";

function Resolving({ label }: { label: string }) {
  return (
    <div
      className="card flex flex-col items-center gap-4 p-10 text-center"
      role="status"
      data-testid="resolving"
    >
      <svg viewBox="0 0 80 40" className="h-12 w-24" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <motion.circle
            key={i}
            cx={6 + i * 7.5}
            r={3}
            fill={i % 3 === 0 ? "rgb(var(--c-pop))" : "rgb(var(--c-primary))"}
            animate={{ cy: [10, 30, 10] }}
            transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.1, ease: "easeInOut" }}
          />
        ))}
      </svg>
      <p className="font-display text-lg font-bold">Resolving {label}…</p>
      <p className="max-w-md text-sm text-muted">
        Ensembl VEP is mapping your input to GRCh38 and the MANE Select transcript. Structure and
        evidence load next.
      </p>
    </div>
  );
}

function Intro() {
  return (
    <div className="grid gap-4 md:grid-cols-3">
      {[
        {
          t: "3D structure",
          d: "The AlphaFold model of the canonical protein, with the changed residue glowing and pLDDT confidence colouring.",
        },
        {
          t: "AlphaMissense heat map",
          d: "Predicted pathogenicity for every possible substitution, the per-residue mean and the exact score for your change.",
        },
        {
          t: "Attributed evidence",
          d: "ClinVar classification and stars, gnomAD frequency, UniProt domains, and nearby pathogenic variants, each with its source.",
        },
      ].map((c, i) => (
        <motion.div
          key={c.t}
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 * i }}
          className="card p-5"
        >
          <h2 className="text-lg">{c.t}</h2>
          <p className="mt-2 text-sm text-muted">{c.d}</p>
        </motion.div>
      ))}
    </div>
  );
}

export function Explorer() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = params.get("v") ?? "";
  const allele = params.get("allele");
  const view = useLookup(query, allele);
  const tourSeen = useSettingsStore((s) => s.tourSeen);
  const setTourSeen = useSettingsStore((s) => s.setTourSeen);
  const [tourOpen, setTourOpenState] = useState(false);
  const setTourOpen = (open: boolean) => {
    // The tour and the toast that offers it share a corner; never show both.
    if (open) toast.dismiss();
    setTourOpenState(open);
  };

  const { parse, phase, resolution, variant, evidence } = view;
  const label = parse?.ok ? parse.variant.label : query;

  // Offer the tour once, the first time a result appears.
  useEffect(() => {
    if (phase !== "ready" || tourSeen) return;
    const t = window.setTimeout(() => {
      toast("New here? Take a 60-second tour of the page.", {
        action: { label: "Start tour", onClick: () => setTourOpenState(true) },
        duration: 9000,
      });
      setTourSeen(true);
    }, 1800);
    return () => window.clearTimeout(t);
  }, [phase, tourSeen, setTourSeen]);

  const selectAllele = (index: number) => {
    view.select(index);
    const id = resolution?.ok ? resolution.candidates[index]?.variantId : null;
    const next = new URLSearchParams(params.toString());
    if (id) next.set("allele", id);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copied. It contains only the variant, which is public reference data.");
    } catch {
      toast.error("Couldn't copy. Copy the address bar instead.");
    }
  };

  const protein = evidence.protein.status === "ok" ? evidence.protein.data : null;
  const profile =
    evidence.alphamissense.status === "ok" ? evidence.alphamissense.data.profile : null;
  const nearby = evidence.nearby.status === "ok" ? evidence.nearby.data.variants : [];

  return (
    <>
      <section className="relative overflow-hidden border-b border-line/20 bg-navy-deep text-on-navy">
        <div aria-hidden className="dot-layer absolute inset-0 text-on-navy/[0.08]" />
        <div
          aria-hidden
          className="absolute -top-20 -right-16 size-64 animate-bob-slow rounded-full bg-electric/25"
        />
        <div className="container-page relative py-10 sm:py-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold tracking-[0.14em] text-sun uppercase">
                Variant explorer
              </p>
              <h1 className="mt-2 text-3xl text-on-navy sm:text-4xl">
                What does this change touch?
              </h1>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-on-navy btn-sm"
                onClick={() => setTourOpen(true)}
                data-testid="start-tour"
              >
                <Compass aria-hidden className="size-4" /> Guided tour
              </button>
              {phase === "ready" && (
                <button
                  type="button"
                  className="btn-sun btn-sm"
                  onClick={() => void share()}
                  data-tour="share"
                >
                  <Link2 aria-hidden className="size-4" /> Copy share link
                </button>
              )}
            </div>
          </div>
          <div className="mt-6 max-w-3xl">
            <SearchBox key={query} initial={query} tone="navy" autoFocusInput={!query} />
          </div>
        </div>
      </section>

      <div className="container-page space-y-6 py-8">
        {!query && <Intro />}

        {parse && !parse.ok && (
          <Notice tone="warn" title={parse.error.message} role="alert">
            {parse.error.hint}
          </Notice>
        )}

        {phase === "resolving" && <Resolving label={label} />}

        {phase === "failed" && resolution && !resolution.ok && (
          <div className="space-y-3" data-testid="resolve-error">
            <Notice
              tone={resolution.outage ? "warn" : "danger"}
              title={resolution.message}
              role="alert"
            >
              {resolution.hint}
            </Notice>
            {resolution.outage && (
              <button type="button" className="btn-outline" onClick={view.retry}>
                <RefreshCw aria-hidden className="size-4" /> Try again
              </button>
            )}
          </div>
        )}

        {phase === "ready" && resolution?.ok && variant && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
            key={variant.variantId ?? variant.input}
          >
            {resolution.note && (
              <Notice tone="info" title="Fallback in use">
                {resolution.note}
              </Notice>
            )}
            <VariantSummary
              variant={variant}
              evidence={evidence}
              candidates={resolution.candidates}
              selected={view.selected}
              onSelect={selectAllele}
            />
            <p
              className="rounded-2xl border-2 border-ink bg-sun-soft px-4 py-3 text-sm font-semibold text-ink shadow-sticker-sm"
              role="note"
            >
              {RESEARCH_NOTICE}
            </p>

            {evidence.structure.status === "ok" ? (
              <StructureCard
                structure={evidence.structure.data}
                pos={variant.proteinStart}
                refAa={variant.refAa}
                proteinName={protein?.name ?? null}
                profile={profile}
                nearby={nearby}
              />
            ) : (
              <section className="card p-5" aria-label="3D structure" data-tour="structure">
                <h2 className="text-xl">3D structure</h2>
                {evidence.structure.status === "loading" || evidence.structure.status === "idle" ? (
                  <div
                    className="skeleton mt-4 aspect-[4/3] w-full rounded-2xl"
                    aria-hidden="true"
                  />
                ) : (
                  <p className="mt-3 text-sm">
                    {evidence.structure.status === "error"
                      ? `Source unavailable: AlphaFold DB. ${evidence.structure.message}`
                      : evidence.structure.message}
                  </p>
                )}
              </section>
            )}

            {protein ? (
              <ProteinTrack
                key={`track-${variant.variantId ?? variant.input}`}
                protein={protein}
                profile={profile}
                nearby={nearby}
                pos={variant.proteinStart}
                refAa={variant.refAa}
                altAa={variant.altAa}
              />
            ) : null}

            <div className="grid gap-6 md:grid-cols-2">
              <FeaturesCard state={evidence.protein} pos={variant.proteinStart} />
              <ClinVarCard state={evidence.clinvar} />
              <GnomadCard state={evidence.gnomad} />
              <AlphaMissenseCard state={evidence.alphamissense} variant={variant} />
            </div>

            <ExplainPanel
              key={`ai-${variant.variantId ?? variant.input}`}
              variant={variant}
              evidence={evidence}
              label={label}
            />

            <SourcesStatus evidence={evidence} via={resolution.via} onRetry={view.retry} />
          </motion.div>
        )}
      </div>

      <Tour open={tourOpen} onClose={() => setTourOpen(false)} />
    </>
  );
}
