"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  type Group,
  type InstancedMesh,
  MathUtils,
  type Mesh,
  type MeshBasicMaterial,
  Object3D,
  Quaternion,
  Vector3,
} from "three";

/**
 * "From gene to protein": a glowing DNA double helix unwinds and folds into a four-helix
 * protein bundle, then unfolds back. One bead (the "variant") pulses pink throughout.
 * Decorative only (aria-hidden); the hero copy carries the meaning.
 */

const PER_STRAND = 60;
const TOTAL = PER_STRAND * 2;
const VARIANT_INDEX = 47;
const PERIOD = 12;

type V3 = [number, number, number];

function helixPositions(): V3[] {
  const out: V3[] = [];
  const height = 5;
  for (let s = 0; s < 2; s++) {
    for (let i = 0; i < PER_STRAND; i++) {
      // Chain order runs up strand A and back down strand B, so the folded chain is continuous.
      const k = s === 0 ? i : PER_STRAND - 1 - i;
      const theta = k * 0.42 + s * Math.PI;
      out.push([
        Math.cos(theta) * 0.95,
        -height / 2 + (k * height) / PER_STRAND,
        Math.sin(theta) * 0.95,
      ]);
    }
  }
  return out;
}

/** A compact four-helix bundle with short loops: 4 x 24 helix beads + 3 x 8 loop beads. */
function foldPositions(): V3[] {
  const out: V3[] = [];
  const axes: [number, number][] = [
    [-0.65, -0.55],
    [0.65, -0.55],
    [0.65, 0.6],
    [-0.65, 0.6],
  ];
  const helixLen = 24;
  const rise = 0.13;
  const half = (helixLen * rise) / 2;
  const segments: V3[][] = axes.map(([ax, az], h) => {
    const up = h % 2 === 0;
    return Array.from({ length: helixLen }, (_, i) => {
      const a = (i * 100 * Math.PI) / 180 + h;
      const y = up ? -half + i * rise : half - i * rise;
      return [ax + Math.cos(a) * 0.38, y, az + Math.sin(a) * 0.38] as V3;
    });
  });
  segments.forEach((seg, h) => {
    out.push(...seg);
    const next = segments[h + 1];
    const end = seg[seg.length - 1];
    const start = next?.[0];
    if (!next || !end || !start) return;
    for (let j = 1; j <= 8; j++) {
      const t = j / 9;
      const bulge = Math.sin(t * Math.PI) * 0.55;
      const out3: V3 = [
        MathUtils.lerp(end[0], start[0], t),
        MathUtils.lerp(end[1], start[1], t) + (h % 2 === 0 ? bulge : -bulge),
        MathUtils.lerp(end[2], start[2], t) + Math.sin(t * Math.PI) * 0.35,
      ];
      out.push(out3);
    }
  });
  return out.slice(0, TOTAL);
}

/** 0 = DNA, 1 = folded protein, with holds at both ends. */
function progressAt(t: number): number {
  const p = (t % PERIOD) / PERIOD;
  if (p < 0.2) return 0;
  if (p < 0.42) return MathUtils.smootherstep((p - 0.2) / 0.22, 0, 1);
  if (p < 0.78) return 1;
  return 1 - MathUtils.smootherstep((p - 0.78) / 0.22, 0, 1);
}

const BLUE = new Color("#3b5bff");
const PINK = new Color("#ff4f8b");
const SUN = new Color("#ffc93c");
const WHITE = new Color("#e8edff");
const CHAIN = [
  new Color("#3b5bff"),
  new Color("#13a8c9"),
  new Color("#ffc93c"),
  new Color("#ff4f8b"),
];

function Molecule({ animate }: { animate: boolean }) {
  const dna = useMemo(() => helixPositions(), []);
  const fold = useMemo(() => foldPositions(), []);
  const beads = useRef<InstancedMesh>(null);
  const bonds = useRef<InstancedMesh>(null);
  const rungs = useRef<InstancedMesh>(null);
  const halo = useRef<Mesh>(null);
  const group = useRef<Group>(null);
  const tmp = useMemo(() => new Object3D(), []);
  const colour = useMemo(() => new Color(), []);
  const positions = useMemo(() => dna.map(() => new Vector3()), [dna]);
  const helper = useMemo(
    () => ({ up: new Vector3(0, 1, 0), dir: new Vector3(), q: new Quaternion() }),
    [],
  );

  const beadColours = useMemo(
    () =>
      dna.map((_, i) => {
        const dnaColour = i < PER_STRAND ? BLUE : PINK;
        const seg = Math.min(CHAIN.length - 1, Math.floor((i / TOTAL) * CHAIN.length));
        return { dna: dnaColour, protein: CHAIN[seg] ?? BLUE };
      }),
    [dna],
  );

  const place = (k: number, t: number) => {
    for (let i = 0; i < TOTAL; i++) {
      // A travelling wave: beads near the start fold first.
      const local = MathUtils.clamp(k * 1.6 - (i / TOTAL) * 0.6, 0, 1);
      const a = dna[i] ?? [0, 0, 0];
      const b = fold[i] ?? [0, 0, 0];
      const wobble = animate ? Math.sin(t * 1.3 + i * 0.35) * 0.03 : 0;
      positions[i]?.set(
        MathUtils.lerp(a[0], b[0], local) + wobble,
        MathUtils.lerp(a[1], b[1], local),
        MathUtils.lerp(a[2], b[2], local) - wobble,
      );
    }
    const beadMesh = beads.current;
    if (beadMesh) {
      for (let i = 0; i < TOTAL; i++) {
        const p = positions[i];
        if (!p) continue;
        const isVariant = i === VARIANT_INDEX;
        const s = isVariant ? 0.17 + (animate ? Math.sin(t * 4) * 0.025 : 0) : 0.105;
        tmp.position.copy(p);
        tmp.scale.setScalar(s);
        tmp.rotation.set(0, 0, 0);
        tmp.updateMatrix();
        beadMesh.setMatrixAt(i, tmp.matrix);
        const c = beadColours[i];
        if (c) beadMesh.setColorAt(i, isVariant ? PINK : colour.copy(c.dna).lerp(c.protein, k));
      }
      beadMesh.instanceMatrix.needsUpdate = true;
      if (beadMesh.instanceColor) beadMesh.instanceColor.needsUpdate = true;
    }
    // Backbone bonds between consecutive beads (skipping the strand turn in the DNA state).
    const bondMesh = bonds.current;
    if (bondMesh) {
      for (let i = 0; i < TOTAL - 1; i++) {
        const p = positions[i];
        const q = positions[i + 1];
        if (!p || !q) continue;
        const crossing = i === PER_STRAND - 1;
        const len = p.distanceTo(q);
        helper.dir.subVectors(q, p).normalize();
        helper.q.setFromUnitVectors(helper.up, helper.dir);
        tmp.position.copy(p).add(q).multiplyScalar(0.5);
        tmp.quaternion.copy(helper.q);
        const visible = crossing ? k : 1;
        tmp.scale.set(0.045 * visible + 0.0001, len, 0.045 * visible + 0.0001);
        tmp.updateMatrix();
        bondMesh.setMatrixAt(i, tmp.matrix);
        const c = beadColours[i];
        if (c) bondMesh.setColorAt(i, colour.copy(c.dna).lerp(c.protein, k));
      }
      bondMesh.instanceMatrix.needsUpdate = true;
      if (bondMesh.instanceColor) bondMesh.instanceColor.needsUpdate = true;
      tmp.quaternion.identity();
    }
    // Base-pair rungs fade out as the helix unwinds.
    const rungMesh = rungs.current;
    if (rungMesh) {
      for (let i = 0; i < PER_STRAND; i++) {
        const p = positions[i];
        const q = positions[TOTAL - 1 - i];
        if (!p || !q) continue;
        const fade = Math.max(0, 1 - k * 2.2);
        const len = p.distanceTo(q);
        helper.dir.subVectors(q, p).normalize();
        helper.q.setFromUnitVectors(helper.up, helper.dir);
        tmp.position.copy(p).add(q).multiplyScalar(0.5);
        tmp.quaternion.copy(helper.q);
        tmp.scale.set(0.035 * fade + 0.0001, len * (0.2 + 0.8 * fade), 0.035 * fade + 0.0001);
        tmp.updateMatrix();
        rungMesh.setMatrixAt(i, tmp.matrix);
        rungMesh.setColorAt(i, i % 2 === 0 ? SUN : WHITE);
      }
      rungMesh.instanceMatrix.needsUpdate = true;
      if (rungMesh.instanceColor) rungMesh.instanceColor.needsUpdate = true;
      tmp.quaternion.identity();
    }
    const v = positions[VARIANT_INDEX];
    if (halo.current && v) {
      halo.current.position.copy(v);
      const pulse = animate ? 1 + Math.sin(t * 4) * 0.22 : 1.1;
      halo.current.scale.setScalar(0.42 * pulse);
      (halo.current.material as MeshBasicMaterial).opacity = animate
        ? 0.32 + Math.sin(t * 4) * 0.1
        : 0.35;
    }
  };

  // Draw a still frame before the first animation tick (and the only frame without motion).
  useLayoutEffect(() => {
    place(animate ? 0 : 0.55, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate]);

  useFrame(({ clock, pointer }) => {
    if (!animate) return;
    const t = clock.getElapsedTime();
    place(progressAt(t), t);
    if (group.current) {
      group.current.rotation.y = t * 0.25 + pointer.x * 0.35;
      group.current.rotation.x = MathUtils.lerp(
        group.current.rotation.x,
        -pointer.y * 0.2 + 0.1,
        0.05,
      );
    }
  });

  return (
    <group ref={group} rotation={[0.1, animate ? 0 : 0.6, 0.18]}>
      <instancedMesh ref={beads} args={[undefined, undefined, TOTAL]}>
        <sphereGeometry args={[1, 20, 20]} />
        <meshStandardMaterial
          roughness={0.3}
          metalness={0.15}
          emissive="#1b2a7a"
          emissiveIntensity={0.35}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh ref={bonds} args={[undefined, undefined, TOTAL - 1]}>
        <cylinderGeometry args={[1, 1, 1, 10]} />
        <meshStandardMaterial
          roughness={0.4}
          emissive="#1b2a7a"
          emissiveIntensity={0.25}
          toneMapped={false}
        />
      </instancedMesh>
      <instancedMesh ref={rungs} args={[undefined, undefined, PER_STRAND]}>
        <cylinderGeometry args={[1, 1, 1, 8]} />
        <meshStandardMaterial
          roughness={0.5}
          emissive="#5a4a10"
          emissiveIntensity={0.3}
          toneMapped={false}
        />
      </instancedMesh>
      <mesh ref={halo}>
        <sphereGeometry args={[1, 24, 24]} />
        <meshBasicMaterial
          color="#ff4f8b"
          transparent
          opacity={0.3}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export default function HelixScene({ animate }: { animate: boolean }) {
  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, 1.75]}
      frameloop={animate ? "always" : "demand"}
      camera={{ position: [0, 0, 7.4], fov: 42 }}
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
    >
      <ambientLight intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={1.7} />
      <directionalLight position={[-4, -2, 3]} intensity={0.6} color="#ff9fc2" />
      <pointLight position={[0, 0, 2.5]} intensity={6} distance={6} color="#ffc93c" />
      <Molecule animate={animate} />
    </Canvas>
  );
}
