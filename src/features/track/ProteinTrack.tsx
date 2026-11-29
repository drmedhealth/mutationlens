"use client";

import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from "react";

import { AM_CLASS_LABEL, amClassOf, type AmProfile } from "@/lib/data/alphamissense";
import type { NearbyVariant } from "@/lib/data/clinvar";
import { domainAt, trackFeatures, type ProteinFeature, type ProteinInfo } from "@/lib/data/uniprot";
import { MATRIX_ORDER, aminoAcidName, toThreeLetter } from "@/lib/variant/aminoAcids";
import { AM_LEGEND, amColor, inkOn } from "@/lib/viz/colors";

const W = 1000;
const PAD = 8;
const HEAT_Y = 22;
const HEAT_H = 34;
const DOMAIN_Y = 66;
const DOMAIN_H = 22;
const LOLLI_BASE = 140;
const H = 150;

const DOMAIN_FILLS = ["#2346d8", "#ff4f8b", "#ffc93c", "#0b7a44", "#7c4dff", "#13a8c9"];

function xOf(pos: number, length: number): number {
  return PAD + ((pos - 0.5) / length) * (W - 2 * PAD);
}

/**
 * The 1D map of the whole protein: AlphaMissense mean per residue (heat strip), UniProt
 * domains, ClinVar pathogenic missense variants (lollipops) and the variant itself. It is a
 * keyboard slider: arrows move a cursor residue by residue, and the cursor drives the
 * substitution matrix below.
 */
export function ProteinTrack({
  protein,
  profile,
  nearby,
  pos,
  refAa,
  altAa,
}: {
  protein: ProteinInfo;
  profile: AmProfile | null;
  nearby: readonly NearbyVariant[];
  pos: number | null;
  refAa: string | null;
  altAa: string | null;
}) {
  const id = useId();
  const length = protein.length;
  const [cursor, setCursor] = useState(pos ?? 1);
  const features = useMemo(() => trackFeatures(protein), [protein]);
  const lanes = useMemo(() => layoutLanes(features), [features]);
  const byPos = useMemo(() => {
    const m = new Map<number, NearbyVariant[]>();
    for (const v of nearby) m.set(v.pos, [...(m.get(v.pos) ?? []), v]);
    return m;
  }, [nearby]);
  const maxCount = Math.max(1, ...[...byPos.values()].map((v) => v.length));

  const move = (next: number) => setCursor(Math.min(length, Math.max(1, Math.round(next))));

  const onKey = (event: KeyboardEvent) => {
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -10,
      PageUp: 10,
    };
    if (event.key in step) move(cursor + (step[event.key] ?? 0));
    else if (event.key === "Home") move(1);
    else if (event.key === "End") move(length);
    else if ((event.key === "v" || event.key === "V") && pos) move(pos);
    else return;
    event.preventDefault();
  };

  const onPointer = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * W;
    move(((x - PAD) / (W - 2 * PAD)) * length + 0.5);
  };

  const mean = profile?.means[cursor];
  const meanValid = mean !== undefined && !Number.isNaN(mean);
  const cursorDomain = domainAt(protein, cursor);
  const cursorClinvar = byPos.get(cursor) ?? [];
  const residue = protein.sequence[cursor - 1] ?? "?";
  const valueText = [
    `Residue ${cursor}, ${aminoAcidName(residue)}`,
    meanValid
      ? `AlphaMissense mean ${mean.toFixed(2)}, ${AM_CLASS_LABEL[amClassOf(mean)].toLowerCase()}`
      : "no AlphaMissense data",
    cursorDomain ? `in ${cursorDomain.description}` : "no annotated domain",
    cursorClinvar.length
      ? `ClinVar: ${cursorClinvar.map((v) => `p.${v.ref}${v.pos}${v.alt}`).join(", ")}`
      : "",
    cursor === pos ? "this is the changed residue" : "",
  ]
    .filter(Boolean)
    .join("; ");

  // One rect per residue would be thousands of nodes for big proteins; bin to at most 500.
  const bins = useMemo(() => {
    if (!profile) return [];
    const n = Math.min(500, length);
    const size = length / n;
    return Array.from({ length: n }, (_, i) => {
      const start = Math.floor(i * size) + 1;
      const end = Math.max(start, Math.floor((i + 1) * size));
      let sum = 0;
      let k = 0;
      for (let p = start; p <= end; p++) {
        const v = profile.means[p];
        if (v !== undefined && !Number.isNaN(v)) {
          sum += v;
          k++;
        }
      }
      return { start, end, value: k ? sum / k : Number.NaN };
    });
  }, [profile, length]);

  return (
    <section aria-labelledby={`${id}-t`} className="card p-5" data-tour="heatmap">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`${id}-t`} className="text-xl">
            AlphaMissense heat map and protein map
          </h2>
          <p className="mt-1 text-sm text-muted">
            {protein.name} · {length} residues · mean predicted pathogenicity per residue, UniProt
            domains and ClinVar pathogenic missense variants.
          </p>
        </div>
        {profile && (
          <div className="w-56" aria-hidden="true">
            <div className="flex overflow-hidden rounded-md border border-ink/60">
              {AM_LEGEND.map((s) => (
                <span key={s.value} className="h-3 flex-1" style={{ backgroundColor: s.color }} />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-muted">
              <span>0 likely benign</span>
              <span>1 likely pathogenic</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-4">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full touch-none rounded-xl focus-visible:ring-4 focus-visible:ring-electric/40"
          role="slider"
          tabIndex={0}
          aria-label="Position along the protein"
          aria-valuemin={1}
          aria-valuemax={length}
          aria-valuenow={cursor}
          aria-valuetext={valueText}
          aria-describedby={`${id}-help`}
          onKeyDown={onKey}
          onPointerDown={onPointer}
          onPointerMove={(e) => e.buttons === 1 && onPointer(e)}
          data-testid="protein-track"
        >
          {/* ruler */}
          {ticks(length).map((t) => (
            <g key={t}>
              <line
                x1={xOf(t, length)}
                x2={xOf(t, length)}
                y1={12}
                y2={18}
                stroke="rgb(var(--c-muted))"
                strokeWidth={1}
              />
              <text
                x={xOf(t, length)}
                y={9}
                fontSize={10}
                textAnchor="middle"
                fill="rgb(var(--c-muted))"
              >
                {t}
              </text>
            </g>
          ))}
          {/* heat strip */}
          <rect
            x={PAD}
            y={HEAT_Y}
            width={W - 2 * PAD}
            height={HEAT_H}
            rx={4}
            fill="rgb(var(--c-surface-2))"
          />
          {bins.map((b) => (
            <rect
              key={b.start}
              x={xOf(b.start, length) - (W - 2 * PAD) / length / 2}
              y={HEAT_Y}
              width={((b.end - b.start + 1) / length) * (W - 2 * PAD) + 0.4}
              height={HEAT_H}
              fill={amColor(b.value)}
            />
          ))}
          {!profile && (
            <text
              x={W / 2}
              y={HEAT_Y + 22}
              fontSize={12}
              textAnchor="middle"
              fill="rgb(var(--c-muted))"
            >
              AlphaMissense data unavailable
            </text>
          )}
          {/* domains */}
          {lanes.map(({ feature, lane, colour }) => {
            const x1 = xOf(feature.start, length) - (W - 2 * PAD) / length / 2;
            const x2 = xOf(feature.end, length) + (W - 2 * PAD) / length / 2;
            const y = DOMAIN_Y + lane * (DOMAIN_H + 3);
            const label = feature.description;
            const fits = x2 - x1 > label.length * 5.6 + 8;
            return (
              <g key={`${feature.type}-${feature.start}-${feature.end}-${label}`}>
                <rect
                  x={x1}
                  y={y}
                  width={Math.max(2, x2 - x1)}
                  height={DOMAIN_H}
                  rx={6}
                  fill={colour}
                  stroke="#0e1844"
                  strokeWidth={1}
                />
                {fits && (
                  <text
                    x={(x1 + x2) / 2}
                    y={y + 15}
                    fontSize={10.5}
                    fontWeight={700}
                    textAnchor="middle"
                    fill={inkOn(colour)}
                  >
                    {label}
                  </text>
                )}
              </g>
            );
          })}
          {/* ClinVar lollipops */}
          <line
            x1={PAD}
            x2={W - PAD}
            y1={LOLLI_BASE}
            y2={LOLLI_BASE}
            stroke="rgb(var(--c-line))"
            strokeWidth={1}
          />
          {[...byPos.entries()].map(([p, list]) => {
            const x = xOf(p, length);
            const top = LOLLI_BASE - 8 - (list.length / maxCount) * 22;
            return (
              <g key={p}>
                <line x1={x} x2={x} y1={LOLLI_BASE} y2={top} stroke="#c8102e" strokeWidth={1} />
                <circle cx={x} cy={top} r={2.6} fill="#ffc93c" stroke="#0e1844" strokeWidth={0.8} />
              </g>
            );
          })}
          {/* the variant */}
          {pos && (
            <g>
              <line
                x1={xOf(pos, length)}
                x2={xOf(pos, length)}
                y1={HEAT_Y - 4}
                y2={LOLLI_BASE}
                stroke="#ff4f8b"
                strokeWidth={3}
              />
              <circle
                cx={xOf(pos, length)}
                cy={HEAT_Y - 4}
                r={5}
                fill="#ff4f8b"
                stroke="#0e1844"
                strokeWidth={1.2}
              />
            </g>
          )}
          {/* cursor */}
          <line
            x1={xOf(cursor, length)}
            x2={xOf(cursor, length)}
            y1={HEAT_Y - 2}
            y2={H - 2}
            stroke="rgb(var(--c-ink))"
            strokeWidth={1.5}
            strokeDasharray="3 3"
          />
        </svg>
        <p id={`${id}-help`} className="mt-2 text-xs text-muted">
          Click or drag along the map, or focus it and use the arrow keys (Page Up/Down jumps 10, V
          returns to the variant). Yellow lollipops are ClinVar pathogenic or likely pathogenic
          missense variants; taller means more at that residue.
        </p>
      </div>

      <div
        className="mt-4 grid gap-4 rounded-2xl border border-line/25 bg-surface-2 p-4 sm:grid-cols-[auto_1fr]"
        aria-live="polite"
      >
        <div className="font-mono">
          <p className="text-3xl font-bold text-ink">
            {toThreeLetter(residue) ?? residue}
            {cursor}
          </p>
          <p className="text-xs text-muted">{aminoAcidName(residue)}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">AlphaMissense mean</dt>
            <dd className="font-semibold">
              {meanValid ? `${mean.toFixed(2)} · ${AM_CLASS_LABEL[amClassOf(mean)]}` : "n/a"}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">UniProt</dt>
            <dd className="font-semibold">{cursorDomain?.description ?? "No domain annotated"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">ClinVar P/LP missense here</dt>
            <dd className="font-semibold">
              {cursorClinvar.length
                ? cursorClinvar.map((v) => `p.${v.ref}${v.pos}${v.alt}`).join(", ")
                : "None listed"}
            </dd>
          </div>
        </dl>
      </div>

      {profile && (
        <SubstitutionMatrix
          profile={profile}
          center={cursor}
          length={length}
          pos={pos}
          refAa={refAa}
          altAa={altAa}
        />
      )}
    </section>
  );
}

function ticks(length: number): number[] {
  const raw = length / 8;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out = [1];
  for (let t = step; t < length; t += step) out.push(t);
  out.push(length);
  return out.filter((t, i, a) => i === 0 || t - (a[i - 1] ?? 0) >= step * 0.4);
}

function layoutLanes(
  features: readonly ProteinFeature[],
): { feature: ProteinFeature; lane: number; colour: string }[] {
  const sorted = [...features].sort((a, b) => b.end - b.start - (a.end - a.start));
  const lanes: ProteinFeature[][] = [[], []];
  const out: { feature: ProteinFeature; lane: number; colour: string }[] = [];
  sorted.forEach((f, i) => {
    const lane = lanes.findIndex((l) => l.every((g) => g.end < f.start || g.start > f.end));
    if (lane === -1) return; // more than two overlapping layers: skip the smallest
    lanes[lane]?.push(f);
    out.push({ feature: f, lane, colour: DOMAIN_FILLS[i % DOMAIN_FILLS.length] ?? "#2346d8" });
  });
  return out;
}

const WINDOW = 25;

function SubstitutionMatrix({
  profile,
  center,
  length,
  pos,
  refAa,
  altAa,
}: {
  profile: AmProfile;
  center: number;
  length: number;
  pos: number | null;
  refAa: string | null;
  altAa: string | null;
}) {
  const start = Math.max(1, Math.min(center - Math.floor(WINDOW / 2), length - WINDOW + 1));
  const cols = Array.from({ length: Math.min(WINDOW, length) }, (_, i) => start + i);
  const cell = 22;
  const left = 26;
  const top = 34;
  const row = profile.scores.get(center);
  return (
    <div className="mt-5">
      <h3 className="text-base">Every possible substitution near residue {center}</h3>
      <p className="mt-1 text-xs text-muted">
        Rows are the 20 amino acids, columns are residues {cols[0]}-{cols[cols.length - 1]}. Black
        dots mark the reference residue; the pink box is the change you entered.
      </p>
      <div className="mt-2 overflow-x-auto">
        <svg
          viewBox={`0 0 ${left + cols.length * cell + 4} ${top + MATRIX_ORDER.length * cell + 4}`}
          className="h-auto w-full max-w-[640px] min-w-[460px]"
          aria-hidden="true"
          data-testid="substitution-matrix"
        >
          {cols.map((c, i) => (
            <text
              key={c}
              x={left + i * cell + cell / 2}
              y={top - 8}
              fontSize={9}
              textAnchor="middle"
              fill={c === center ? "rgb(var(--c-ink))" : "rgb(var(--c-muted))"}
              fontWeight={c === center ? 800 : 500}
              transform={`rotate(-45 ${left + i * cell + cell / 2} ${top - 8})`}
            >
              {(profile.refs[c] ?? "") + c}
            </text>
          ))}
          {MATRIX_ORDER.map((aa, r) => (
            <text
              key={aa}
              x={left - 8}
              y={top + r * cell + 15}
              fontSize={11}
              fontWeight={700}
              textAnchor="end"
              fill="rgb(var(--c-ink))"
            >
              {aa}
            </text>
          ))}
          {cols.map((c, i) =>
            MATRIX_ORDER.map((aa, r) => {
              const score = profile.scores.get(c)?.get(aa);
              const isRef = profile.refs[c] === aa;
              const x = left + i * cell;
              const y = top + r * cell;
              return (
                <g key={`${c}${aa}`}>
                  <rect
                    x={x + 0.5}
                    y={y + 0.5}
                    width={cell - 1}
                    height={cell - 1}
                    fill={
                      isRef
                        ? "rgb(var(--c-surface))"
                        : score === undefined
                          ? "rgb(var(--c-surface-2))"
                          : amColor(score)
                    }
                  />
                  {isRef && <circle cx={x + cell / 2} cy={y + cell / 2} r={3} fill="#0e1844" />}
                </g>
              );
            }),
          )}
          {cols.includes(center) && (
            <rect
              x={left + cols.indexOf(center) * cell}
              y={top - 1}
              width={cell}
              height={MATRIX_ORDER.length * cell + 2}
              fill="none"
              stroke="rgb(var(--c-ink))"
              strokeWidth={1.5}
            />
          )}
          {pos && altAa && cols.includes(pos) && MATRIX_ORDER.includes(altAa) && (
            <rect
              x={left + cols.indexOf(pos) * cell - 1}
              y={top + MATRIX_ORDER.indexOf(altAa) * cell - 1}
              width={cell + 2}
              height={cell + 2}
              fill="none"
              stroke="#ff4f8b"
              strokeWidth={3}
              rx={3}
            />
          )}
        </svg>
      </div>
      {row && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-primary">
            Scores at residue {center} as a list
            {pos === center && refAa ? ` (reference ${refAa})` : ""}
          </summary>
          <ul className="mt-2 grid grid-cols-2 gap-x-6 gap-y-0.5 font-mono text-xs sm:grid-cols-4">
            {[...row.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([aa, score]) => (
                <li key={aa}>
                  {profile.refs[center]}
                  {center}
                  {aa}: {score.toFixed(3)}
                </li>
              ))}
          </ul>
        </details>
      )}
    </div>
  );
}
