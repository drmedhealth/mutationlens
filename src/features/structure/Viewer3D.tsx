"use client";

import type { AtomSelectionSpec, AtomSpec, GLShape, GLViewer } from "3dmol";
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from "react";

import type { AmProfile } from "@/lib/data/alphamissense";

import { NEARBY_COLOR, VARIANT_COLOR, residueColor, type ColorMode } from "./coloring";

export interface ViewerHandle {
  rotate: (degrees: number, axis: "x" | "y") => void;
  zoom: (factor: number) => void;
  focus: () => void;
  reset: () => void;
}

export interface HoverInfo {
  resi: number;
  resn: string;
  plddt: number;
}

type Selection = AtomSelectionSpec & { resi?: number | number[] | string };

/**
 * 3Dmol.js view of the AlphaFold model. The library is imported on demand in the browser only
 * (it touches `window` at load), so it never runs during the static export. Decorative motion
 * (spin, glow pulse, animated camera moves) is disabled when `animate` is false.
 */
export default function Viewer3D({
  ref,
  pdb,
  pos,
  nearby,
  mode,
  profile,
  showNearby,
  spin,
  animate,
  onHover,
  onReady,
  onError,
}: {
  ref?: Ref<ViewerHandle>;
  pdb: string;
  pos: number | null;
  nearby: readonly number[];
  mode: ColorMode;
  profile: AmProfile | null;
  showNearby: boolean;
  spin: boolean;
  animate: boolean;
  onHover: (info: HoverInfo | null) => void;
  onReady: () => void;
  onError: (message: string) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const viewer = useRef<GLViewer | null>(null);
  const glow = useRef<GLShape | null>(null);
  const ready = useRef(false);
  const latest = useRef({
    mode,
    profile,
    showNearby,
    nearby,
    pos,
    animate,
    onHover,
    onReady,
    onError,
  });
  // Callbacks and style inputs are read through a ref so the model loads once per file.
  useLayoutEffect(() => {
    latest.current = { mode, profile, showNearby, nearby, pos, animate, onHover, onReady, onError };
  });

  const focusSelection = (): Selection | null => {
    const p = latest.current.pos;
    return p ? { resi: `${Math.max(1, p - 14)}-${p + 14}` } : null;
  };

  const applyStyle = () => {
    const v = viewer.current;
    if (!v) return;
    const { mode: m, profile: prof, showNearby: sn, nearby: nb, pos: p } = latest.current;
    v.setStyle(
      {},
      {
        cartoon: {
          colorfunc: (atom: AtomSpec) => residueColor(m, atom.resi ?? 0, atom.b ?? 0, prof),
          thickness: 0.5,
        },
      },
    );
    if (sn && nb.length > 0) {
      const sel: Selection = { resi: nb.filter((r) => r !== p), atom: "CA" };
      v.addStyle(sel, { sphere: { color: NEARBY_COLOR, radius: 1.05 } });
    }
    if (p) {
      const sel: Selection = { resi: p };
      v.addStyle(sel, {
        stick: { color: VARIANT_COLOR, radius: 0.32 },
        sphere: { color: VARIANT_COLOR, scale: 0.35 },
      });
    }
    v.render();
  };

  useImperativeHandle(ref, () => ({
    rotate: (degrees, axis) => {
      viewer.current?.rotate(degrees, axis, latest.current.animate ? 180 : 0);
    },
    zoom: (factor) => {
      viewer.current?.zoom(factor, latest.current.animate ? 180 : 0);
    },
    focus: () => {
      const sel = focusSelection();
      if (sel) viewer.current?.zoomTo(sel, latest.current.animate ? 600 : 0);
    },
    reset: () => {
      viewer.current?.zoomTo({}, latest.current.animate ? 600 : 0);
    },
  }));

  // Create the viewer and load the model.
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    ready.current = false;
    import("3dmol")
      .then((lib) => {
        if (cancelled) return;
        const v = lib.createViewer(el, {
          backgroundColor: "white",
          backgroundAlpha: 0,
          antialias: true,
        });
        viewer.current = v;
        v.addModel(pdb, "pdb");
        applyStyle();
        v.setHoverable(
          {},
          true,
          (atom: AtomSpec) =>
            latest.current.onHover({
              resi: atom.resi ?? 0,
              resn: atom.resn ?? "",
              plddt: atom.b ?? 0,
            }),
          () => latest.current.onHover(null),
        );
        v.setHoverDuration(80);
        v.zoomTo();
        const sel = focusSelection();
        if (sel) v.zoomTo(sel, latest.current.animate ? 1400 : 0);
        v.render();
        observer = new ResizeObserver(() => {
          v.resize();
          v.render();
        });
        observer.observe(el);
        ready.current = true;
        latest.current.onReady();
      })
      .catch(() => {
        if (!cancelled) latest.current.onError("The 3D viewer couldn't start in this browser.");
      });
    return () => {
      cancelled = true;
      observer?.disconnect();
      try {
        viewer.current?.spin(false);
        viewer.current?.clear();
      } catch {
        // the WebGL context may already be gone
      }
      viewer.current = null;
      glow.current = null;
      el.replaceChildren();
    };
    // applyStyle/focusSelection read from `latest`, so the model only reloads when pdb changes.
  }, [pdb]);

  // Restyle on colour or overlay changes.
  useEffect(() => {
    if (ready.current) applyStyle();
  }, [mode, profile, showNearby, nearby, pos]);

  // Spin.
  useEffect(() => {
    const v = viewer.current;
    if (!v) return;
    v.spin(spin && animate ? "y" : false, 0.35);
  }, [spin, animate]);

  // The glowing halo around the changed residue: pulses when motion is allowed.
  useEffect(() => {
    let frame = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = Date.now();
    const draw = () => {
      const v = viewer.current;
      if (!v || !pos) return;
      const ca = v.selectedAtoms({ resi: pos, atom: "CA" } as Selection)[0];
      if (!ca || ca.x === undefined || ca.y === undefined || ca.z === undefined) return;
      const t = (Date.now() - start) / 1000;
      const radius = animate ? 2.6 + Math.sin(t * 3) * 0.6 : 2.8;
      const opacity = animate ? 0.28 + Math.sin(t * 3) * 0.08 : 0.3;
      if (glow.current) v.removeShape(glow.current);
      glow.current = v.addSphere({
        center: { x: ca.x, y: ca.y, z: ca.z },
        radius,
        color: VARIANT_COLOR,
        opacity,
      });
      v.render();
    };
    const begin = () => {
      if (!ready.current) {
        frame = window.setTimeout(begin, 150);
        return;
      }
      draw();
      if (animate) timer = setInterval(draw, 70);
    };
    begin();
    return () => {
      window.clearTimeout(frame);
      if (timer) clearInterval(timer);
      const v = viewer.current;
      if (v && glow.current) {
        v.removeShape(glow.current);
        glow.current = null;
      }
    };
  }, [pos, animate, pdb]);

  return (
    <div ref={host} className="absolute inset-0" aria-hidden="true" data-testid="structure-3d" />
  );
}
