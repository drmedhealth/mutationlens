import type { CaAtom } from "@/lib/data/alphafold";

/**
 * Projects a C-alpha trace onto its two main axes (PCA by power iteration) for the 2D
 * fallback view. Deterministic and dependency-free.
 */

type Vec3 = [number, number, number];

function mulMat(m: number[][], v: Vec3): Vec3 {
  return [0, 1, 2].map(
    (i) => (m[i]?.[0] ?? 0) * v[0] + (m[i]?.[1] ?? 0) * v[1] + (m[i]?.[2] ?? 0) * v[2],
  ) as Vec3;
}

function normalize(v: Vec3): Vec3 {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function powerIteration(m: number[][], start: Vec3, deflate: Vec3 | null): Vec3 {
  let v = normalize(start);
  for (let i = 0; i < 60; i++) {
    let next = mulMat(m, v);
    if (deflate) {
      const d = dot(next, deflate);
      next = [next[0] - d * deflate[0], next[1] - d * deflate[1], next[2] - d * deflate[2]];
    }
    v = normalize(next);
  }
  return v;
}

export interface Projected {
  resi: number;
  x: number;
  y: number;
  plddt: number;
}

/** Returns points scaled into a width x height box with padding. */
export function projectTrace(
  ca: readonly CaAtom[],
  width: number,
  height: number,
  pad = 24,
): Projected[] {
  if (ca.length === 0) return [];
  const n = ca.length;
  const mean: Vec3 = [0, 0, 0];
  for (const a of ca) {
    mean[0] += a.x / n;
    mean[1] += a.y / n;
    mean[2] += a.z / n;
  }
  const cov = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  for (const a of ca) {
    const d: Vec3 = [a.x - mean[0], a.y - mean[1], a.z - mean[2]];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        const row = cov[i];
        if (row) row[j] = (row[j] ?? 0) + ((d[i] ?? 0) * (d[j] ?? 0)) / n;
      }
    }
  }
  const e1 = powerIteration(cov, [1, 0.3, 0.1], null);
  const e2 = powerIteration(cov, [0.2, 1, 0.4], e1);
  const raw = ca.map((a) => {
    const d: Vec3 = [a.x - mean[0], a.y - mean[1], a.z - mean[2]];
    return { resi: a.resi, u: dot(d, e1), v: dot(d, e2), plddt: a.plddt };
  });
  const us = raw.map((p) => p.u);
  const vs = raw.map((p) => p.v);
  const minU = Math.min(...us);
  const maxU = Math.max(...us);
  const minV = Math.min(...vs);
  const maxV = Math.max(...vs);
  const scale = Math.min(
    (width - 2 * pad) / (maxU - minU || 1),
    (height - 2 * pad) / (maxV - minV || 1),
  );
  const offX = (width - (maxU - minU) * scale) / 2;
  const offY = (height - (maxV - minV) * scale) / 2;
  return raw.map((p) => ({
    resi: p.resi,
    x: offX + (p.u - minU) * scale,
    y: offY + (p.v - minV) * scale,
    plddt: p.plddt,
  }));
}
