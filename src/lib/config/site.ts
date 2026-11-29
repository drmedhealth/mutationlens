/**
 * Brand and URLs live here and only here, so the project can be renamed or moved to a new
 * domain by editing one file (plus `render.yaml` and the README).
 */
export const BRAND = {
  name: "MutationLens",
  /** Short tagline used in titles and the hero. */
  tagline: "See a variant in 3D, with the evidence beside it",
  developer: "Dr. Nilesh Panchal",
} as const;

export const REPO_URL = "https://github.com/drmedhealth/mutationlens";
/** Production domain. Override with NEXT_PUBLIC_SITE_URL. */
export const DEFAULT_SITE_URL = "https://mutationlens.com";

const LOCAL_HOST = /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i;

/**
 * Public site URL for canonical links, OpenGraph, sitemap and robots. `NEXT_PUBLIC_SITE_URL`
 * overrides the default, except that a production build never points metadata at localhost.
 */
export function resolveSiteUrl(envUrl: string | undefined, nodeEnv: string | undefined): string {
  const candidate = envUrl?.trim();
  if (!candidate) return DEFAULT_SITE_URL;
  if (nodeEnv === "production" && LOCAL_HOST.test(candidate)) return DEFAULT_SITE_URL;
  return candidate.replace(/\/+$/, "");
}

export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL, process.env.NODE_ENV);

export const SITE = {
  name: BRAND.name,
  title: `${BRAND.name}: 3D variant explorer for education and research`,
  description:
    "Open-source 3D variant explorer. Enter a gene and HGVS change or an rsID to see the AlphaFold structure with the residue glowing, an AlphaMissense heat map, ClinVar, gnomAD and UniProt context, and an optional bring-your-own-key AI explanation. For education and research.",
  url: SITE_URL,
  repoUrl: REPO_URL,
  issuesUrl: `${REPO_URL}/issues`,
  newIssueUrl: `${REPO_URL}/issues/new/choose`,
  developer: BRAND.developer,
} as const;

/** The one-line notice shown wherever results or AI output appear. */
export const RESEARCH_NOTICE =
  "For education and research, not a clinical report. Classifications are attributed to their sources; confirm any finding with a certified clinical lab.";
