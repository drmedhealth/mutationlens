"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, ArrowRight, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export interface TourStep {
  target: string;
  title: string;
  body: string;
}

export const EXPLORE_TOUR: readonly TourStep[] = [
  {
    target: "search",
    title: "Type any variant",
    body: "Gene + protein or cDNA change (TP53 p.R175H, BRCA1 c.5266dupC), a transcript change, an rsID or a GRCh38 position. Typos get a specific message before anything is fetched.",
  },
  {
    target: "examples",
    title: "Or start from an example",
    body: "Each chip is a well-studied variant that shows a different situation: a missense hotspot, an in-frame deletion, a frameshift, a common variant.",
  },
  {
    target: "summary",
    title: "What it resolved to",
    body: "Ensembl VEP maps your input to GRCh38, the MANE Select transcript and the protein change. The URL updates, so you can share exactly this view.",
  },
  {
    target: "structure",
    title: "The protein in 3D",
    body: "The AlphaFold model with the changed residue glowing pink. Colour by pLDDT confidence or by AlphaMissense. Drag, scroll, or focus it and use the arrow keys.",
  },
  {
    target: "heatmap",
    title: "The whole protein at a glance",
    body: "AlphaMissense mean per residue, UniProt domains and ClinVar pathogenic missense variants. Move the cursor to see every possible substitution nearby.",
  },
  {
    target: "domain",
    title: "Where it sits",
    body: "The UniProt domain or region at this residue, and any sites such as metal-binding residues.",
  },
  {
    target: "evidence",
    title: "What the sources say",
    body: "ClinVar's classification and review stars, gnomAD frequency and the AlphaMissense score, each attributed to its source. A source that is down is labelled, never hidden.",
  },
  {
    target: "ai",
    title: "Optional plain-language summary",
    body: "With your own AI key, a short explanation built only from the listed facts, with a citation for each claim and an automatic check. It never says anyone has a condition.",
  },
];

/**
 * A light, accessible guided tour: a non-modal dialog that walks through `data-tour` targets,
 * highlighting each and scrolling it into view. Escape closes; focus returns to where it was.
 */
export function Tour({
  open,
  onClose,
  steps = EXPLORE_TOUR,
}: {
  open: boolean;
  onClose: () => void;
  steps?: readonly TourStep[];
}) {
  return (
    <AnimatePresence>{open && <TourDialog onClose={onClose} steps={steps} />}</AnimatePresence>
  );
}

function TourDialog({ onClose, steps }: { onClose: () => void; steps: readonly TourStep[] }) {
  const open = true;
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  // Mounted only after a click, so the DOM is there to inspect for steps that exist on the page.
  const [visible] = useState<readonly TourStep[]>(() =>
    steps.filter((s) => document.querySelector(`[data-tour="${s.target}"]`)),
  );
  const [returnTo] = useState<HTMLElement | null>(() =>
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  useEffect(() => () => returnTo?.focus(), [returnTo]);

  const step = visible[index];

  useEffect(() => {
    if (!open || !step) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
    el?.classList.add("tour-target");
    el?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    heading.current?.focus();
    return () => el?.classList.remove("tour-target");
  }, [open, step, reduce]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!step) return null;
  return (
    <motion.div
      role="dialog"
      aria-modal="false"
      aria-labelledby="tour-title"
      aria-describedby="tour-body"
      initial={{ opacity: 0, y: 24, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 24 }}
      transition={{ duration: 0.25 }}
      className="fixed inset-x-3 bottom-3 z-50 rounded-3xl border-2 border-ink bg-surface p-5 shadow-sticker-lg sm:inset-x-auto sm:bottom-5 sm:left-5 sm:w-[380px]"
      data-testid="tour"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-xs font-bold text-pop-ink dark:text-pop">
          Step {index + 1} of {visible.length}
        </p>
        <button
          type="button"
          onClick={onClose}
          className="-mt-1 -mr-1 inline-flex size-8 items-center justify-center rounded-full hover:bg-ink/5"
          aria-label="Close the tour"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
      <h2 id="tour-title" ref={heading} tabIndex={-1} className="mt-1 text-xl outline-none">
        {step.title}
      </h2>
      <p id="tour-body" className="mt-2 text-sm leading-relaxed text-ink/85">
        {step.body}
      </p>
      <div className="mt-3 flex gap-1" aria-hidden="true">
        {visible.map((s, i) => (
          <span
            key={s.target}
            className={`h-1.5 flex-1 rounded-full ${i <= index ? "bg-pop" : "bg-line/40"}`}
          />
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-2">
        <button
          type="button"
          className="btn-ghost btn-sm"
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          disabled={index === 0}
        >
          <ArrowLeft aria-hidden className="size-4" /> Back
        </button>
        {index < visible.length - 1 ? (
          <button
            type="button"
            className="btn-primary btn-sm"
            onClick={() => setIndex((i) => i + 1)}
          >
            Next <ArrowRight aria-hidden className="size-4" />
          </button>
        ) : (
          <button type="button" className="btn-sun btn-sm" onClick={onClose}>
            Done
          </button>
        )}
      </div>
    </motion.div>
  );
}
