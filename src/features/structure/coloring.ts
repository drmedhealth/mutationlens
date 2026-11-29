import { PLDDT_COLOR, plddtBand } from "@/lib/data/alphafold";
import type { AmProfile } from "@/lib/data/alphamissense";
import { amColor } from "@/lib/viz/colors";

export type ColorMode = "plddt" | "alphamissense" | "plain";

export const COLOR_MODE_LABEL: Readonly<Record<ColorMode, string>> = {
  plddt: "AlphaFold confidence (pLDDT)",
  alphamissense: "AlphaMissense mean",
  plain: "Plain",
};

const PLAIN = "#8fa2e6";

/** One colour per residue, shared by the 3D view and the 2D fallback. */
export function residueColor(
  mode: ColorMode,
  resi: number,
  plddt: number,
  profile: AmProfile | null,
): string {
  if (mode === "plddt") return PLDDT_COLOR[plddtBand(plddt)];
  if (mode === "alphamissense") {
    const mean = profile?.means[resi];
    return mean === undefined || Number.isNaN(mean) ? "#c9cfe3" : amColor(mean);
  }
  return PLAIN;
}

export const VARIANT_COLOR = "#ff4f8b";
export const NEARBY_COLOR = "#ffc93c";
