/**
 * Every external dataset MutationLens reads, with attribution and licence. The /methods page,
 * the per-card "source" footers and the README are all generated from or checked against this
 * list. Keep `connect` in sync with the CSP connect-src in render.yaml (a unit test checks it).
 */

export type SourceId =
  "ensembl" | "uniprot" | "alphafold" | "alphamissense" | "clinvar" | "gnomad" | "myvariant";

export interface SourceMeta {
  id: SourceId;
  label: string;
  /** What we use it for, in one line. */
  role: string;
  homepage: string;
  /** Origins the browser connects to. */
  connect: readonly string[];
  licence: string;
  licenceUrl: string;
  citation: string;
  /** Extra terms or caveats from the provider worth repeating. */
  note?: string;
}

export const SOURCES: Readonly<Record<SourceId, SourceMeta>> = {
  ensembl: {
    id: "ensembl",
    label: "Ensembl VEP",
    role: "Maps your input to GRCh38, the MANE Select transcript, the protein change and the UniProt entry.",
    homepage: "https://rest.ensembl.org",
    connect: ["https://rest.ensembl.org"],
    licence: "Ensembl data: no restrictions on use; REST code Apache 2.0",
    licenceUrl: "https://www.ensembl.org/info/about/legal/disclaimer.html",
    citation:
      "McLaren W, et al. The Ensembl Variant Effect Predictor. Genome Biol. 2016;17:122. Yates AD, et al. Ensembl REST API. Bioinformatics. 2015;31:143-145.",
  },
  uniprot: {
    id: "uniprot",
    label: "UniProtKB",
    role: "Protein name, sequence, length, function, and domains and sites at the changed position.",
    homepage: "https://www.uniprot.org",
    connect: ["https://rest.uniprot.org"],
    licence: "CC BY 4.0",
    licenceUrl: "https://www.uniprot.org/help/license",
    citation:
      "The UniProt Consortium. UniProt: the Universal Protein Knowledgebase in 2025. Nucleic Acids Res. 2025;53:D609-D617.",
  },
  alphafold: {
    id: "alphafold",
    label: "AlphaFold Protein Structure Database",
    role: "Predicted 3D model of the canonical UniProt protein and its per-residue confidence (pLDDT).",
    homepage: "https://alphafold.ebi.ac.uk",
    connect: ["https://alphafold.ebi.ac.uk"],
    licence: "CC BY 4.0, subject to the EMBL-EBI Terms of Use",
    licenceUrl: "https://alphafold.ebi.ac.uk/assets/License-Disclaimer.pdf",
    citation:
      "Jumper J, et al. Highly accurate protein structure prediction with AlphaFold. Nature. 2021;596:583-589. Varadi M, et al. AlphaFold Protein Structure Database in 2024. Nucleic Acids Res. 2024;52:D368-D375.",
    note: "Structures are computational predictions, not experimental structures. Low-pLDDT regions are often disordered and should not be read as real shape.",
  },
  alphamissense: {
    id: "alphamissense",
    label: "AlphaMissense (via AlphaFold DB)",
    role: "Predicted pathogenicity score for every possible single amino-acid substitution.",
    homepage: "https://github.com/google-deepmind/alphamissense",
    connect: ["https://alphafold.ebi.ac.uk"],
    licence: "Predictions CC BY 4.0 (non-commercial restriction lifted 13 March 2024)",
    licenceUrl: "https://github.com/google-deepmind/alphamissense",
    citation:
      "Cheng J, et al. Accurate proteome-wide missense variant effect prediction with AlphaMissense. Science. 2023;381:eadg7492.",
    note: "Google DeepMind: AlphaMissense has not been validated for, and is not approved for, any clinical use.",
  },
  clinvar: {
    id: "clinvar",
    label: "ClinVar (NCBI E-utilities)",
    role: "Germline classification and review status for this variant, and nearby pathogenic missense variants.",
    homepage: "https://www.ncbi.nlm.nih.gov/clinvar/",
    connect: ["https://eutils.ncbi.nlm.nih.gov"],
    licence: "Public domain (US government work); NCBI asks that ClinVar be cited",
    licenceUrl: "https://www.ncbi.nlm.nih.gov/home/about/policies/",
    citation:
      "Landrum MJ, et al. ClinVar: improvements to accessing data. Nucleic Acids Res. 2020;48:D835-D844.",
    note: "Classifications are submitted by laboratories and expert panels; MutationLens reports them as published and never re-classifies.",
  },
  gnomad: {
    id: "gnomad",
    label: "gnomAD v4 (GraphQL API)",
    role: "Population allele frequency from exomes and genomes.",
    homepage: "https://gnomad.broadinstitute.org",
    connect: ["https://gnomad.broadinstitute.org"],
    licence: "CC0 1.0 (public domain dedication)",
    licenceUrl: "https://gnomad.broadinstitute.org/policies",
    citation:
      "Chen S, et al. A genomic mutational constraint map using variation in 76,156 human genomes. Nature. 2024;625:92-100.",
  },
  myvariant: {
    id: "myvariant",
    label: "MyVariant.info",
    role: "Fallback for ClinVar and gnomAD when their own APIs are unavailable, and for resolving simple missense changes when Ensembl is down.",
    homepage: "https://myvariant.info",
    connect: ["https://myvariant.info"],
    licence:
      "Free API; each aggregated source keeps its own licence (ClinVar public domain, gnomAD CC0, dbNSFP academic terms)",
    licenceUrl: "https://docs.myvariant.info/en/latest/doc/data.html",
    citation:
      "Lelong S, et al. BioThings SDK: a toolkit for building high-performance data APIs in biomedical research. Bioinformatics. 2022;38:2077-2079.",
  },
};

export const SOURCE_ORDER: readonly SourceId[] = [
  "ensembl",
  "uniprot",
  "alphafold",
  "alphamissense",
  "clinvar",
  "gnomad",
  "myvariant",
];

/** All data origins the browser connects to (deduplicated). */
export function dataOrigins(): string[] {
  return [...new Set(SOURCE_ORDER.flatMap((id) => SOURCES[id].connect))];
}
