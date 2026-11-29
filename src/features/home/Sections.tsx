import {
  ArrowRight,
  Box,
  Database,
  Dna,
  FlaskConical,
  GraduationCap,
  KeyRound,
  Microscope,
  ScanSearch,
  Users,
} from "lucide-react";
import Link from "next/link";

import { Magnetic, Reveal, Stagger, StaggerItem } from "@/components/motion/Motion";
import { RESEARCH_NOTICE } from "@/lib/config/site";
import { SOURCES, SOURCE_ORDER } from "@/lib/data/sources";
import { exploreHref } from "@/lib/variant/examples";

const STEPS = [
  {
    icon: ScanSearch,
    title: "Parse",
    text: "Your input is checked in the browser first, so a typo gets a specific message, not an error page.",
  },
  {
    icon: Dna,
    title: "Resolve",
    text: "Ensembl VEP maps it to GRCh38, the MANE Select transcript, the protein change and UniProt.",
  },
  {
    icon: Box,
    title: "Visualise",
    text: "The AlphaFold model loads with the residue glowing; AlphaMissense paints the whole protein.",
  },
  {
    icon: Database,
    title: "Attribute",
    text: "ClinVar, gnomAD and UniProt facts appear with their source, licence and a link back.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="container-page py-20">
      <Reveal>
        <span className="eyebrow">How it works</span>
        <h2 id="how-title" className="section-title mt-4">
          Four steps, all <span className="squiggle">in your browser</span>
        </h2>
        <p className="section-sub">
          There is no MutationLens server. Your browser asks each public database directly, keeps
          answers in memory for this tab, and forgets them when you close it.
        </p>
      </Reveal>
      <Stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <StaggerItem key={title} className="card card-hover relative p-6">
            <span className="absolute top-4 right-5 font-mono text-4xl font-bold text-line/50">
              {i + 1}
            </span>
            <span className="inline-flex size-12 items-center justify-center rounded-2xl border-2 border-ink bg-sun text-sun-ink shadow-sticker-sm">
              <Icon aria-hidden className="size-6" />
            </span>
            <h3 className="mt-4 text-xl">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

export function SourcesBand() {
  return (
    <section
      aria-labelledby="sources-band"
      className="relative overflow-hidden bg-primary text-primary-ink"
    >
      <div aria-hidden className="dot-layer absolute inset-0 text-primary-ink/10" />
      <div className="container-page relative py-16">
        <Reveal>
          <h2 id="sources-band" className="text-3xl text-primary-ink sm:text-4xl">
            Built on open, citable data
          </h2>
          <p className="mt-3 max-w-2xl text-primary-ink/85">
            Every number on a result page links back to its source. If a source is down, its card
            says so and the rest still works.
          </p>
        </Reveal>
        <Stagger className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SOURCE_ORDER.map((id) => (
            <StaggerItem
              key={id}
              className="rounded-2xl border-2 border-ink bg-surface p-4 text-ink shadow-sticker"
            >
              <p className="font-display font-extrabold">{SOURCES[id].label}</p>
              <p className="mt-1 text-xs text-muted">{SOURCES[id].licence}</p>
            </StaggerItem>
          ))}
        </Stagger>
        <Link href="/methods" className="btn-sun mt-8 shadow-sticker">
          Methods, licences and citations <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
    </section>
  );
}

const AUDIENCE = [
  {
    icon: Microscope,
    title: "Clinicians",
    text: "See where a reported change sits before a genetics conversation, with the sources attributed.",
  },
  {
    icon: Users,
    title: "Genetic counsellors",
    text: "Show a family the shape of the protein and what each database says, in plain view.",
  },
  {
    icon: GraduationCap,
    title: "Students",
    text: "Learn HGVS, domains, pLDDT and AlphaMissense on real, well-studied variants.",
  },
  {
    icon: FlaskConical,
    title: "Researchers",
    text: "Quick structural context and nearby pathogenic variants for any human missense change.",
  },
];

export function ForWhom() {
  return (
    <section aria-labelledby="who-title" className="container-page py-20">
      <Reveal>
        <span className="eyebrow">Who it is for</span>
        <h2 id="who-title" className="section-title mt-4">
          For learning and research, <span className="squiggle">not reporting</span>
        </h2>
        <p className="section-sub">{RESEARCH_NOTICE}</p>
      </Reveal>
      <Stagger className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {AUDIENCE.map(({ icon: Icon, title, text }) => (
          <StaggerItem key={title} className="card card-hover p-6">
            <Icon aria-hidden className="size-7 text-pop" />
            <h3 className="mt-3 text-lg">{title}</h3>
            <p className="mt-2 text-sm text-muted">{text}</p>
          </StaggerItem>
        ))}
      </Stagger>
    </section>
  );
}

const FAQ = [
  {
    q: "Does MutationLens classify variants?",
    a: 'No. It shows what ClinVar, gnomAD, UniProt, AlphaFold DB and AlphaMissense report, each attributed (for example "ClinVar: Pathogenic, 3★"). It never re-classifies a variant. Confirm any finding with a certified clinical lab.',
  },
  {
    q: "Is anything stored or sent to a MutationLens server?",
    a: "There is no MutationLens server. Your browser calls the public databases directly. Results stay in memory for the tab. The variant goes in the page address so you can share it; a variant is public reference data, not personal data. Never type a person's name or details into the search box.",
  },
  {
    q: "What does the AI add, and is it required?",
    a: "Nothing on the page needs AI. If you add your own key, the AI writes a short plain-language explanation from the listed facts only, cites a fact for every claim, and an automatic check flags uncited claims or wording outside the rules.",
  },
  {
    q: "Which inputs work?",
    a: "Gene + protein change (TP53 p.R175H), gene or transcript + cDNA change (BRCA1 c.5266dupC, NM_000546.6:c.524G>A), rsIDs, and GRCh38 positions (17-7675088-C-T). Exon-level deletions, copy-number changes and fusions are not supported.",
  },
  {
    q: "Why might the 3D model look disordered?",
    a: "AlphaFold predicts structure with varying confidence. Regions with low pLDDT (orange and yellow) are often flexible or disordered in reality and should not be read as a real shape.",
  },
];

export function Faq() {
  return (
    <section aria-labelledby="faq-title" className="container-page py-16">
      <h2 id="faq-title" className="section-title">
        Questions
      </h2>
      <div className="mt-8 grid gap-3">
        {FAQ.map((item) => (
          <details key={item.q} className="card group p-5 open:shadow-lift">
            <summary className="cursor-pointer list-none font-display text-lg font-bold marker:hidden">
              <span className="mr-2 inline-block text-pop transition-transform group-open:rotate-45">
                +
              </span>
              {item.q}
            </summary>
            <p className="mt-3 leading-relaxed text-ink/85">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="container-page pb-8">
      <div className="relative overflow-hidden rounded-[2rem] border-2 border-ink bg-sun p-8 text-sun-ink shadow-sticker-lg sm:p-12">
        <div aria-hidden className="dot-layer absolute inset-0 text-sun-ink/10" />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div>
            <h2 className="text-3xl text-sun-ink sm:text-4xl">Start with a classic</h2>
            <p className="mt-2 max-w-lg text-sun-ink/85">
              TP53 p.R175H sits in the DNA-binding domain next to a zinc-binding site. See it in 3D.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Magnetic>
              <Link
                href={exploreHref("TP53 p.R175H")}
                className="btn-primary btn-lg shadow-sticker"
              >
                Explore TP53 p.R175H <ArrowRight aria-hidden className="size-5" />
              </Link>
            </Magnetic>
            <Link href="/settings" className="btn-outline btn-lg">
              <KeyRound aria-hidden className="size-5" /> Add an AI key
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
