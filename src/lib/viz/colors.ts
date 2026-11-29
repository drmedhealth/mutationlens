/**
 * Colour scales for scores. Solid colours only (no CSS blends): each value maps to one hex
 * colour, interpolated between fixed stops so the heat map, the 3D colouring and the legend
 * always agree.
 */

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

function interpolate(stops: readonly [number, string][], value: number): string {
  const v = Math.min(1, Math.max(0, value));
  for (let i = 1; i < stops.length; i++) {
    const [x1, c1] = stops[i] ?? [1, "#000000"];
    const [x0, c0] = stops[i - 1] ?? [0, "#000000"];
    if (v <= x1) {
      const t = x1 === x0 ? 0 : (v - x0) / (x1 - x0);
      const a = hexToRgb(c0);
      const b = hexToRgb(c1);
      return rgbToHex([
        a[0] + (b[0] - a[0]) * t,
        a[1] + (b[1] - a[1]) * t,
        a[2] + (b[2] - a[2]) * t,
      ]);
    }
  }
  return stops[stops.length - 1]?.[1] ?? "#000000";
}

/**
 * AlphaMissense scale anchored on the published thresholds: blue below 0.34 (likely benign),
 * pale through the ambiguous band, red above 0.564 (likely pathogenic). Matches the
 * convention of AlphaFold DB's AlphaMissense view.
 */
const AM_STOPS: readonly [number, string][] = [
  [0, "#2c4fd4"],
  [0.34, "#9db0f2"],
  [0.45, "#e9e6f0"],
  [0.564, "#f4a3b3"],
  [1, "#c8102e"],
];

export function amColor(score: number): string {
  return Number.isFinite(score) ? interpolate(AM_STOPS, score) : "#a8b2d4";
}

/** Swatches for a discrete legend. */
export const AM_LEGEND = [0, 0.2, 0.34, 0.45, 0.564, 0.75, 1].map((v) => ({
  value: v,
  color: amColor(v),
}));

/** Readable text colour on a given swatch. */
export function inkOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return lum > 0.6 ? "#0e1844" : "#ffffff";
}
