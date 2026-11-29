"use client";

import { useMemo } from "react";

import type { CaAtom } from "@/lib/data/alphafold";
import type { AmProfile } from "@/lib/data/alphamissense";

import { NEARBY_COLOR, VARIANT_COLOR, residueColor, type ColorMode } from "./coloring";
import { projectTrace } from "./geometry";

const W = 640;
const H = 440;

/**
 * Flat fallback for the 3D model (no WebGL, reduced motion, or 3D switched off): the C-alpha
 * trace projected onto its two widest axes, coloured like the 3D view, with the variant and
 * nearby ClinVar positions marked. Static, so it never moves.
 */
export function Structure2D({
  ca,
  pos,
  nearby,
  mode,
  profile,
  summary,
}: {
  ca: readonly CaAtom[];
  pos: number | null;
  nearby: readonly number[];
  mode: ColorMode;
  profile: AmProfile | null;
  summary: string;
}) {
  const points = useMemo(() => projectTrace(ca, W, H), [ca]);
  const near = useMemo(() => new Set(nearby), [nearby]);
  const variantPoint = points.find((p) => p.resi === pos);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Flat projection of the predicted structure. ${summary}`}
      className="h-full w-full"
      data-testid="structure-2d"
    >
      {points.slice(1).map((p, i) => {
        const prev = points[i];
        if (!prev || p.resi !== prev.resi + 1) return null;
        return (
          <line
            key={p.resi}
            x1={prev.x}
            y1={prev.y}
            x2={p.x}
            y2={p.y}
            stroke={residueColor(mode, p.resi, p.plddt, profile)}
            strokeWidth={4}
            strokeLinecap="round"
          />
        );
      })}
      {points
        .filter((p) => near.has(p.resi) && p.resi !== pos)
        .map((p) => (
          <circle
            key={`n${p.resi}`}
            cx={p.x}
            cy={p.y}
            r={5.5}
            fill={NEARBY_COLOR}
            stroke="#0e1844"
            strokeWidth={1.5}
          />
        ))}
      {variantPoint && (
        <g>
          <circle
            cx={variantPoint.x}
            cy={variantPoint.y}
            r={18}
            fill={VARIANT_COLOR}
            opacity={0.25}
          />
          <circle
            cx={variantPoint.x}
            cy={variantPoint.y}
            r={9}
            fill={VARIANT_COLOR}
            stroke="#0e1844"
            strokeWidth={2.5}
          />
        </g>
      )}
    </svg>
  );
}
