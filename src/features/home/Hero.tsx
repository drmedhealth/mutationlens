"use client";

import { motion } from "framer-motion";
import { Atom, BookOpenCheck, KeyRound, Lock } from "lucide-react";

import { EASE } from "@/components/motion/Motion";
import { HeroVisual } from "@/features/hero/HeroVisual";
import { SearchBox } from "@/features/search/SearchBox";

const word = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE } },
};

const LINE_1 = ["See", "a", "variant"];
const LINE_2 = ["with", "the", "evidence"];

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      className="relative overflow-hidden bg-navy-deep text-on-navy"
    >
      <div aria-hidden className="dot-layer absolute inset-0 text-on-navy/[0.08]" />
      <div
        aria-hidden
        className="absolute -top-28 -right-24 size-80 animate-bob-slow rounded-full bg-electric/25 sm:size-[26rem]"
      />
      <div className="container-page relative grid items-center gap-10 pt-12 pb-16 sm:pt-16 lg:grid-cols-[1.1fr_1fr] lg:pb-24">
        <div>
          <motion.p
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2 rounded-full border border-on-navy/20 bg-on-navy/10 px-3 py-1 text-xs font-bold tracking-[0.14em] text-sun uppercase"
          >
            Education &amp; research · Open source · Free
          </motion.p>
          <motion.h1
            id="hero-title"
            initial="hidden"
            animate="show"
            variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.1 } } }}
            className="mt-5 font-display text-[2.6rem] leading-[1.03] font-extrabold tracking-[-0.035em] text-on-navy sm:text-6xl lg:text-[4rem]"
          >
            <span className="sr-only">See a variant in 3D, with the evidence beside it.</span>
            <span aria-hidden="true">
              {LINE_1.map((w) => (
                <motion.span key={w} variants={word} className="mr-[0.22em] inline-block">
                  {w}
                </motion.span>
              ))}
              <motion.span variants={word} className="mr-[0.22em] inline-block">
                <span className="mark-block bg-pop text-navy">in 3D,</span>
              </motion.span>
              <br className="hidden sm:block" />
              {LINE_2.map((w) => (
                <motion.span key={w} variants={word} className="mr-[0.22em] inline-block">
                  {w}
                </motion.span>
              ))}
              <motion.span variants={word} className="inline-block">
                <span className="mark-block bg-sun text-sun-ink">beside it.</span>
              </motion.span>
            </span>
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.45, ease: EASE }}
            className="mt-6 max-w-xl text-lg leading-relaxed text-on-navy/80"
          >
            Type a gene and HGVS change or an rsID. MutationLens shows the AlphaFold structure with
            the residue glowing, an AlphaMissense heat map, and ClinVar, gnomAD and UniProt context,
            each attributed to its source.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.55, ease: EASE }}
            className="mt-8 max-w-xl"
          >
            <SearchBox tone="navy" />
          </motion.div>
          <ul className="mt-8 grid max-w-xl gap-2.5 text-sm text-on-navy/80 sm:grid-cols-2">
            {[
              { icon: Atom, text: "AlphaFold 3D model, keyboard-friendly" },
              { icon: BookOpenCheck, text: "Every classification attributed" },
              { icon: Lock, text: "No account, nothing stored" },
              { icon: KeyRound, text: "Optional AI with your own key" },
            ].map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2.5">
                <Icon aria-hidden className="size-4 shrink-0 text-sun" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.9, delay: 0.15, ease: EASE }}
        >
          <HeroVisual />
        </motion.div>
      </div>
    </section>
  );
}
