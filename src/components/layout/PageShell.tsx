import type { ReactNode } from "react";

import { Footer } from "./Footer";
import { Header } from "./Header";

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="no-print sr-only z-50 rounded-full bg-sun px-4 py-2 font-bold text-sun-ink focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Header />
      <main id="main" tabIndex={-1} className="outline-none">
        {children}
      </main>
      <Footer />
    </>
  );
}

/** Standard header block for content pages (methods, privacy, terms, support). */
export function PageHeader({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow?: string;
  title: ReactNode;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden border-b border-line/20 bg-surface">
      <div aria-hidden className="dot-layer absolute inset-0 text-line/30" />
      <div aria-hidden className="absolute -top-24 -right-24 size-72 rounded-full bg-sky-soft" />
      <div
        aria-hidden
        className="absolute right-[14%] bottom-6 hidden h-3 w-28 rounded-full bg-sun-soft md:block"
      />
      <div className="container-page relative py-14 sm:py-20">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1 className="mt-4 max-w-3xl text-4xl text-balance sm:text-5xl">{title}</h1>
        {lead && <p className="section-sub">{lead}</p>}
        {children}
      </div>
    </section>
  );
}
