"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Gauge, ShieldCheck, Sparkles } from "lucide-react";
import dynamic from "next/dynamic";
import { useSyncExternalStore, type ReactNode } from "react";

import { EASE } from "@/components/motion/Motion";
import { useSettingsStore } from "@/stores/settingsStore";

/** 2D stand-in (no WebGL, 3D off, reduced motion, or while three.js loads): a flat helix. */
export function StaticHelix() {
  const rows = Array.from({ length: 13 }, (_, i) => i);
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" aria-hidden="true">
      <g transform="rotate(-18 200 200)">
        {rows.map((i) => {
          const y = 70 + i * 21;
          const phase = Math.sin(i * 0.62);
          const x1 = 200 - 78 * phase;
          const x2 = 200 + 78 * phase;
          return (
            <g key={i}>
              <line
                x1={x1}
                y1={y}
                x2={x2}
                y2={y}
                stroke={i % 2 ? "rgb(var(--c-sun))" : "rgb(var(--c-on-navy))"}
                strokeWidth="5"
                strokeLinecap="round"
                opacity="0.85"
              />
              <circle cx={x1} cy={y} r="9" fill="rgb(var(--c-electric))" />
              <circle
                cx={x2}
                cy={y}
                r="9"
                fill={i === 7 ? "rgb(var(--c-sun))" : "rgb(var(--c-pop))"}
              />
            </g>
          );
        })}
        <circle
          cx={200 + 78 * Math.sin(7 * 0.62)}
          cy={70 + 7 * 21}
          r="20"
          fill="rgb(var(--c-sun) / 0.3)"
        />
      </g>
    </svg>
  );
}

// three.js stays out of the first-load bundle; the static helix shows until it arrives.
const HelixScene = dynamic(() => import("./HelixScene"), {
  ssr: false,
  loading: () => <StaticHelix />,
});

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

function Float({
  className,
  delay,
  children,
}: {
  className: string;
  delay: number;
  children: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.8, delay, ease: EASE }}
      className={`absolute ${className}`}
    >
      <div className="animate-bob">{children}</div>
    </motion.div>
  );
}

export function HeroVisual() {
  const reduce = useReducedMotion();
  const quality = useSettingsStore((s) => s.sceneQuality);
  const webgl = useSyncExternalStore(noop, hasWebGL, () => false);
  const use3d = webgl && quality !== "off" && !reduce;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px]" aria-hidden="true">
      <div className="absolute inset-[6%] rounded-full bg-primary" />
      <div className="absolute inset-0 animate-spin-slow rounded-full border-2 border-dashed border-on-navy/20" />
      <div className="absolute right-[4%] bottom-[8%] size-16 rotate-12 rounded-2xl bg-sun shadow-sticker sm:size-20" />
      <div className="absolute top-[10%] left-[2%] size-10 -rotate-12 rounded-xl bg-pop shadow-sticker sm:size-12" />
      <div className="absolute inset-0" data-testid="hero-visual">
        {use3d ? <HelixScene animate /> : <StaticHelix />}
      </div>

      <Float className="top-[4%] -right-1 sm:right-0" delay={0.5}>
        <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-surface px-3 py-2 text-ink shadow-sticker-sm">
          <span className="font-mono text-[13px] font-bold">
            TP53 <span className="text-pop-ink dark:text-pop">p.R175H</span>
          </span>
        </div>
      </Float>
      <Float className="bottom-[16%] -left-1 sm:-left-4" delay={0.7}>
        <div className="max-w-[220px] rounded-2xl bg-navy px-3 py-2.5 text-on-navy shadow-lift ring-1 ring-on-navy/20">
          <p className="flex items-center gap-1.5 font-mono text-[12px] font-bold text-sun">
            <ShieldCheck className="size-3.5" /> ClinVar: Pathogenic, 3★
          </p>
          <p className="text-[12px] leading-snug text-on-navy/85">
            attributed, never re-classified
          </p>
        </div>
      </Float>
      <Float className="right-[2%] bottom-[34%] hidden sm:block" delay={0.9}>
        <div className="flex items-center gap-2 rounded-full bg-sun px-3 py-1.5 text-[12px] font-bold text-sun-ink shadow-lift">
          <Gauge className="size-4" /> AlphaMissense 0.986
        </div>
      </Float>
      <Float className="top-[32%] -left-2 hidden md:block" delay={1.05}>
        <div className="flex items-center gap-2 rounded-full bg-pop px-3 py-1.5 text-[12px] font-bold text-navy shadow-lift">
          <Sparkles className="size-4" /> DNA-binding domain
        </div>
      </Float>
    </div>
  );
}
