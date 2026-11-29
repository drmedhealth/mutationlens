"use client";

import { useReducedMotion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  ExternalLink,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import dynamic from "next/dynamic";
import {
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";

import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Switch";
import { PLDDT_COLOR, PLDDT_LABEL, plddtBand, type PlddtBand } from "@/lib/data/alphafold";
import type { AmProfile } from "@/lib/data/alphamissense";
import type { NearbyVariant } from "@/lib/data/clinvar";
import type { Structure } from "@/lib/data/lookup";
import { toThreeLetter } from "@/lib/variant/aminoAcids";
import { AM_LEGEND } from "@/lib/viz/colors";
import { useSettingsStore } from "@/stores/settingsStore";

import { COLOR_MODE_LABEL, NEARBY_COLOR, VARIANT_COLOR, type ColorMode } from "./coloring";
import { Structure2D } from "./Structure2D";
import type { HoverInfo, ViewerHandle } from "./Viewer3D";

const Viewer3D = dynamic(() => import("./Viewer3D"), { ssr: false });

let webglCache: boolean | null = null;
function hasWebGL(): boolean {
  if (webglCache !== null) return webglCache;
  try {
    const canvas = document.createElement("canvas");
    webglCache = Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    webglCache = false;
  }
  return webglCache;
}
const noop = () => () => {};

const BANDS: readonly PlddtBand[] = ["very_high", "confident", "low", "very_low"];

/** Builds the text alternative for the structure (also used as the 2D view's label). */
export function structureSummary(
  structure: Structure,
  proteinName: string | null,
  pos: number | null,
  nearbyCount: number,
): string {
  const ca = structure.ca;
  const mean = ca.length ? ca.reduce((s, a) => s + a.plddt, 0) / ca.length : 0;
  const atom = pos ? ca.find((a) => a.resi === pos) : undefined;
  const parts = [
    `Predicted AlphaFold model ${structure.entry.entryId}${proteinName ? ` of ${proteinName}` : ""}, ${ca.length} residues, mean pLDDT ${mean.toFixed(1)}.`,
    atom
      ? `Residue ${pos} (${atom.resn}) is highlighted in pink; its pLDDT is ${atom.plddt.toFixed(1)}, ${PLDDT_LABEL[plddtBand(atom.plddt)].toLowerCase()} confidence.`
      : pos
        ? `Residue ${pos} is outside the modelled region.`
        : "",
    nearbyCount > 0
      ? `${nearbyCount} positions with ClinVar pathogenic or likely pathogenic missense variants are marked in yellow.`
      : "",
  ];
  return parts.filter(Boolean).join(" ");
}

export function StructureCard({
  structure,
  pos,
  refAa,
  proteinName,
  profile,
  nearby,
}: {
  structure: Structure;
  pos: number | null;
  refAa: string | null;
  proteinName: string | null;
  profile: AmProfile | null;
  nearby: readonly NearbyVariant[];
}) {
  const id = useId();
  const reduce = useReducedMotion() ?? false;
  const quality = useSettingsStore((s) => s.sceneQuality);
  const webgl = useSyncExternalStore(noop, hasWebGL, () => false);
  const [choice, setChoice] = useState<"3d" | "2d" | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [mode, setMode] = useState<ColorMode>("plddt");
  const [showNearby, setShowNearby] = useState(true);
  const [spinning, setSpinning] = useState(true);
  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [status, setStatus] = useState("");
  const handle = useRef<ViewerHandle>(null);

  const defaultView = webgl && !reduce && quality !== "off" ? "3d" : "2d";
  const view = failed || !webgl ? "2d" : (choice ?? defaultView);
  const animate = !reduce;
  const nearbyPositions = useMemo(() => [...new Set(nearby.map((n) => n.pos))], [nearby]);
  const summary = structureSummary(
    structure,
    proteinName,
    pos,
    showNearby ? nearbyPositions.length : 0,
  );

  const announce = useCallback((text: string) => setStatus(text), []);

  const act = (key: string): boolean => {
    const h = handle.current;
    if (!h) return false;
    switch (key) {
      case "ArrowLeft":
        h.rotate(-15, "y");
        announce("Rotated left");
        return true;
      case "ArrowRight":
        h.rotate(15, "y");
        announce("Rotated right");
        return true;
      case "ArrowUp":
        h.rotate(-15, "x");
        announce("Rotated up");
        return true;
      case "ArrowDown":
        h.rotate(15, "x");
        announce("Rotated down");
        return true;
      case "+":
      case "=":
        h.zoom(1.25);
        announce("Zoomed in");
        return true;
      case "-":
      case "_":
        h.zoom(0.8);
        announce("Zoomed out");
        return true;
      case "f":
      case "F":
        h.focus();
        announce(`Focused on residue ${pos ?? ""}`);
        return true;
      case "r":
      case "R":
      case "0":
        h.reset();
        announce("View reset to the whole protein");
        return true;
      case " ":
        setSpinning((s) => !s);
        announce(spinning ? "Spin paused" : "Spin started");
        return true;
      default:
        return false;
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (view !== "3d") return;
    if (act(event.key)) event.preventDefault();
  };

  const toolbar: { key: string; label: string; icon: typeof ArrowLeft }[] = [
    { key: "ArrowLeft", label: "Rotate left", icon: ArrowLeft },
    { key: "ArrowRight", label: "Rotate right", icon: ArrowRight },
    { key: "ArrowUp", label: "Rotate up", icon: ArrowUp },
    { key: "ArrowDown", label: "Rotate down", icon: ArrowDown },
    { key: "+", label: "Zoom in", icon: ZoomIn },
    { key: "-", label: "Zoom out", icon: ZoomOut },
    { key: "f", label: "Focus the changed residue", icon: Crosshair },
    { key: "r", label: "Show the whole protein", icon: RotateCcw },
  ];

  const hoverBand = hover ? plddtBand(hover.plddt) : null;

  return (
    <section aria-labelledby={`${id}-t`} className="card overflow-hidden" data-tour="structure">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line/20 p-5">
        <div>
          <h2 id={`${id}-t`} className="text-xl">
            3D structure
          </h2>
          <p className="mt-1 text-sm text-muted">
            AlphaFold DB prediction{" "}
            <a
              href={structure.entry.pageUrl}
              target="_blank"
              rel="noreferrer"
              className="font-mono font-semibold"
            >
              {structure.entry.entryId}
              <ExternalLink aria-hidden className="ml-0.5 inline size-3" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            {structure.entry.version ? ` · v${structure.entry.version}` : ""}
          </p>
        </div>
        {webgl && !failed && (
          <Segmented
            label="Structure view"
            size="sm"
            value={view}
            onChange={(v) => setChoice(v)}
            options={[
              { value: "3d", label: "3D" },
              { value: "2d", label: "2D" },
            ]}
          />
        )}
      </div>

      <div className="grid gap-4 p-5 lg:grid-cols-[1fr_240px]">
        <div>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border-2 border-ink/80 bg-sky-soft shadow-sticker-sm dark:bg-navy-deep">
            <div aria-hidden className="dot-layer absolute inset-0 text-primary/15" />
            {view === "3d" ? (
              // A 3D canvas has no native equivalent; role="application" hands arrow keys to it,
              // and every key action is also an on-screen button below.
              // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
              <div
                role="application"
                tabIndex={0}
                aria-roledescription="3D structure viewer"
                aria-label={`3D structure. ${summary}`}
                aria-describedby={`${id}-keys`}
                onKeyDown={onKeyDown}
                className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-4 focus-visible:ring-electric/50 focus-visible:ring-inset"
                data-testid="structure-viewer"
              >
                <Viewer3D
                  ref={handle}
                  pdb={structure.pdb}
                  pos={pos}
                  nearby={showNearby ? nearbyPositions : []}
                  mode={mode}
                  profile={profile}
                  showNearby={showNearby}
                  spin={spinning}
                  animate={animate}
                  onHover={setHover}
                  onReady={() => announce("3D structure loaded")}
                  onError={(message) => setFailed(message)}
                />
              </div>
            ) : (
              <Structure2D
                ca={structure.ca}
                pos={pos}
                nearby={showNearby ? nearbyPositions : []}
                mode={mode}
                profile={profile}
                summary={summary}
              />
            )}
            {hover && view === "3d" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute top-3 left-3 rounded-xl bg-navy px-3 py-2 text-xs text-on-navy shadow-lift"
              >
                <p className="font-mono font-bold">
                  {hover.resn} {hover.resi}
                </p>
                <p>
                  pLDDT {hover.plddt.toFixed(1)}
                  {hoverBand ? ` · ${PLDDT_LABEL[hoverBand].split(" (")[0]}` : ""}
                </p>
              </div>
            )}
          </div>

          {view === "3d" && (
            <div
              className="mt-3 flex flex-wrap items-center gap-1.5"
              role="toolbar"
              aria-label="Structure controls"
            >
              {toolbar.map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  className="inline-flex size-9 items-center justify-center rounded-full border border-line/40 bg-surface text-ink transition hover:-translate-y-px hover:border-primary hover:text-primary"
                  aria-label={label}
                  title={label}
                  onClick={() => act(key)}
                >
                  <Icon aria-hidden className="size-4" />
                </button>
              ))}
              {animate && (
                <button
                  type="button"
                  className="btn-outline ml-1 btn-sm"
                  aria-pressed={spinning}
                  onClick={() => setSpinning((s) => !s)}
                >
                  {spinning ? (
                    <Pause aria-hidden className="size-4" />
                  ) : (
                    <Play aria-hidden className="size-4" />
                  )}
                  {spinning ? "Pause spin" : "Spin"}
                </button>
              )}
            </div>
          )}
          <p id={`${id}-keys`} className="mt-2 text-xs text-muted">
            {view === "3d"
              ? "Drag to rotate, scroll to zoom. Keyboard: focus the viewer, then arrows rotate, + and − zoom, F focuses the changed residue, R resets, Space toggles spin."
              : failed
                ? `${failed} Showing a flat projection instead.`
                : !webgl
                  ? "WebGL isn't available, so this is a flat projection of the model."
                  : "Flat projection of the C-alpha trace. Switch to 3D to rotate the model."}
          </p>
          <p className="sr-only" aria-live="polite">
            {status}
          </p>
        </div>

        <div className="space-y-5">
          <div>
            <p className="label">Colour by</p>
            <div className="grid gap-1.5" role="radiogroup" aria-label="Colour the structure by">
              {(Object.keys(COLOR_MODE_LABEL) as ColorMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  disabled={m === "alphamissense" && !profile}
                  onClick={() => setMode(m)}
                  className={`rounded-xl border px-3 py-2 text-left text-sm font-semibold transition ${
                    mode === m
                      ? "border-primary bg-sky-soft text-ink shadow-ring-blue"
                      : "border-line/35 bg-surface text-muted hover:text-ink"
                  }`}
                >
                  {COLOR_MODE_LABEL[m]}
                </button>
              ))}
            </div>
          </div>

          <div aria-label="Legend" role="group">
            <p className="label">Legend</p>
            <ul className="space-y-1.5 text-xs text-ink">
              <li className="flex items-center gap-2">
                <span
                  className="size-3.5 rounded-full border border-ink"
                  style={{ backgroundColor: VARIANT_COLOR }}
                />
                Changed residue {pos ? `(${toThreeLetter(refAa ?? "") ?? refAa ?? ""}${pos})` : ""}
              </li>
              {showNearby && nearbyPositions.length > 0 && (
                <li className="flex items-center gap-2">
                  <span
                    className="size-3.5 rounded-full border border-ink"
                    style={{ backgroundColor: NEARBY_COLOR }}
                  />
                  ClinVar pathogenic / likely pathogenic missense
                </li>
              )}
              {mode === "plddt" &&
                BANDS.map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <span
                      className="h-3.5 w-6 rounded"
                      style={{ backgroundColor: PLDDT_COLOR[b] }}
                    />
                    {PLDDT_LABEL[b]}
                  </li>
                ))}
              {mode === "alphamissense" && (
                <li>
                  <div className="flex overflow-hidden rounded" aria-hidden="true">
                    {AM_LEGEND.map((s) => (
                      <span
                        key={s.value}
                        className="h-3.5 flex-1"
                        style={{ backgroundColor: s.color }}
                      />
                    ))}
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-muted">
                    <span>0 benign</span>
                    <span>1 pathogenic</span>
                  </div>
                </li>
              )}
            </ul>
          </div>

          <Switch
            id={`${id}-nearby`}
            checked={showNearby}
            onChange={setShowNearby}
            label="Mark ClinVar variants"
            description={`${nearbyPositions.length} positions with pathogenic or likely pathogenic missense variants.`}
          />

          <p className="text-xs leading-relaxed text-muted">{summary}</p>
        </div>
      </div>
    </section>
  );
}
