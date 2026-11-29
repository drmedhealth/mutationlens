"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Heart, Menu, Star, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { Logo } from "@/components/brand/Logo";
import { SITE } from "@/lib/config/site";
import { cn } from "@/lib/utils/cn";

import { GithubMark } from "./GithubMark";
import { ThemeToggle } from "./ThemeToggle";

const NAV = [
  { href: "/explore", label: "Explore" },
  { href: "/methods", label: "Methods & sources" },
  { href: "/settings", label: "AI settings" },
] as const;

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Header() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the mobile menu on navigation and on Escape.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-line/20 bg-canvas/95 backdrop-blur-sm">
      <div className="container-page flex h-16 items-center gap-3">
        <Link
          href="/"
          className="mr-auto rounded-xl no-underline lg:mr-6"
          aria-label={`${SITE.name} home`}
          onClick={() => setOpen(false)}
        >
          <Logo />
        </Link>

        <nav aria-label="Main" className="mr-auto hidden lg:block">
          <ul className="flex items-center gap-1">
            {NAV.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative rounded-full px-3.5 py-2 text-[14.5px] font-semibold no-underline transition-colors",
                      active ? "text-ink" : "text-muted hover:text-ink",
                    )}
                  >
                    {item.label}
                    {active && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-x-3 -bottom-0.5 h-[3px] rounded-full bg-sun"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <Link href="/support" className="btn-pop hidden btn-sm shadow-sticker-sm sm:inline-flex">
            <Heart aria-hidden className="size-4" />
            Support
          </Link>
          <a
            href={SITE.repoUrl}
            target="_blank"
            rel="noreferrer"
            className="btn-outline hidden btn-sm md:inline-flex"
          >
            <GithubMark />
            <Star aria-hidden className="size-3.5 fill-sun text-sun" />
            Star on GitHub
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <ThemeToggle />
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full border border-line/35 bg-surface lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X aria-hidden className="size-5" /> : <Menu aria-hidden className="size-5" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-nav"
            aria-label="Mobile"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="border-t border-line/20 bg-surface lg:hidden"
          >
            <ul className="container-page grid gap-1 py-3">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(pathname, item.href) ? "page" : undefined}
                    className="block rounded-2xl px-4 py-3 font-display font-bold text-ink no-underline hover:bg-sky-soft aria-[current=page]:bg-sky-soft aria-[current=page]:text-primary"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
              <li className="mt-2 flex flex-wrap gap-2 px-1">
                <Link href="/support" onClick={() => setOpen(false)} className="btn-pop btn-sm">
                  <Heart aria-hidden className="size-4" /> Support
                </Link>
                <a
                  href={SITE.repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-outline btn-sm"
                >
                  <GithubMark /> Star on GitHub
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </li>
            </ul>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
