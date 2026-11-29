import { ImageResponse } from "next/og";

import { SITE } from "@/lib/config/site";

export const dynamic = "force-static";
export const alt = SITE.title;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const CHIPS = [
  { label: "AlphaFold 3D", bg: "#3b5bff", fg: "#ffffff" },
  { label: "AlphaMissense", bg: "#ff4f8b", fg: "#0b1437" },
  { label: "ClinVar", bg: "#ffc93c", fg: "#0b1437" },
  { label: "gnomAD", bg: "#ffffff", fg: "#0b1437" },
  { label: "UniProt", bg: "#ffffff", fg: "#0b1437" },
];

export default function OpenGraphImage() {
  const rungs = Array.from({ length: 11 }, (_, i) => i);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        backgroundColor: "#070c22",
        color: "#f0f2ff",
        fontFamily: "sans-serif",
        padding: 72,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flex: 1,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div
            style={{
              width: 72,
              height: 72,
              borderRadius: 20,
              backgroundColor: "#2346d8",
              border: "4px solid #ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 40,
              fontWeight: 800,
            }}
          >
            M
          </div>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 800 }}>
            Mutation<span style={{ color: "#ffc93c" }}>Lens</span>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ fontSize: 66, fontWeight: 800, lineHeight: 1.06, maxWidth: 720 }}>
            See a variant in 3D, with the evidence beside it.
          </div>
          <div style={{ fontSize: 28, color: "#a8b4de" }}>
            Open source · Education &amp; research · No account
          </div>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          {CHIPS.map((c) => (
            <div
              key={c.label}
              style={{
                display: "flex",
                padding: "10px 18px",
                borderRadius: 999,
                backgroundColor: c.bg,
                color: c.fg,
                fontSize: 22,
                fontWeight: 700,
                boxShadow: "4px 4px 0 #000000",
              }}
            >
              {c.label}
            </div>
          ))}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          width: 260,
          gap: 10,
        }}
      >
        {rungs.map((i) => {
          const phase = Math.sin(i * 0.62);
          const w = Math.abs(phase) * 150 + 20;
          return (
            <div
              key={i}
              style={{ display: "flex", justifyContent: "center", alignItems: "center" }}
            >
              <div
                style={{ width: 22, height: 22, borderRadius: 999, backgroundColor: "#3b5bff" }}
              />
              <div
                style={{ width: w, height: 6, backgroundColor: i % 2 ? "#ffc93c" : "#e8edff" }}
              />
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 999,
                  backgroundColor: i === 6 ? "#ffc93c" : "#ff4f8b",
                }}
              />
            </div>
          );
        })}
      </div>
    </div>,
    size,
  );
}
