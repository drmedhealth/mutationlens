import { Heart, Star } from "lucide-react";
import Link from "next/link";

import { LogoMark } from "@/components/brand/Logo";
import { RESEARCH_NOTICE, SITE } from "@/lib/config/site";

import { GithubMark } from "./GithubMark";

const external = { target: "_blank", rel: "noreferrer" } as const;

export function Footer() {
  return (
    <footer className="no-print relative mt-24 overflow-hidden bg-navy-deep text-on-navy">
      <div aria-hidden className="dot-layer absolute inset-0 text-on-navy/[0.07]" />
      <div className="container-page relative grid gap-10 py-14 md:grid-cols-[1.4fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <LogoMark className="size-10" />
            <span className="font-display text-xl font-extrabold">
              Mutation<span className="text-sun">Lens</span>
            </span>
          </div>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-on-navy/75">
            A 3D variant explorer for clinicians, genetic counsellors, students and researchers.
            Public data is fetched straight from Ensembl, UniProt, AlphaFold DB, ClinVar and gnomAD;
            AI requests go only to the provider you choose, with your own key.
          </p>
          <p className="mt-4 max-w-md rounded-2xl border border-on-navy/15 px-4 py-3 text-sm text-on-navy/85">
            {RESEARCH_NOTICE}
          </p>
        </div>

        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
            <li>
              <a
                href={SITE.repoUrl}
                {...external}
                className="inline-flex items-center gap-2 text-on-navy/85 no-underline hover:text-sun"
              >
                <GithubMark /> GitHub
              </a>
            </li>
            <li>
              <a
                href={SITE.repoUrl}
                {...external}
                className="inline-flex items-center gap-2 text-on-navy/85 no-underline hover:text-sun"
              >
                <Star aria-hidden className="size-4" /> Star on GitHub
              </a>
            </li>
            <li>
              <a
                href={SITE.newIssueUrl}
                {...external}
                className="text-on-navy/85 no-underline hover:text-sun"
              >
                Report an issue
              </a>
            </li>
            <li>
              <Link href="/privacy" className="text-on-navy/85 no-underline hover:text-sun">
                Privacy
              </Link>
            </li>
            <li>
              <Link href="/terms" className="text-on-navy/85 no-underline hover:text-sun">
                Terms
              </Link>
            </li>
            <li>
              <Link
                href="/support"
                className="inline-flex items-center gap-2 text-on-navy/85 no-underline hover:text-sun"
              >
                <Heart aria-hidden className="size-4" /> Support
              </Link>
            </li>
            <li>
              <Link href="/methods" className="text-on-navy/85 no-underline hover:text-sun">
                Methods & data sources
              </Link>
            </li>
            <li>
              <Link href="/explore" className="text-on-navy/85 no-underline hover:text-sun">
                Explore a variant
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="relative border-t border-on-navy/10">
        <p className="container-page py-5 text-sm text-on-navy/70">
          Developed by <span className="font-semibold text-on-navy">{SITE.developer}</span> · Open
          source · MIT
        </p>
      </div>
    </footer>
  );
}
