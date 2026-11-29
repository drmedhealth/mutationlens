"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Dna, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

import { EXAMPLES, exploreHref } from "@/lib/variant/examples";
import {
  MAX_INPUT_LENGTH,
  parseVariantInput,
  variantQueryValue,
  type ParseError,
} from "@/lib/variant/parse";
import { cn } from "@/lib/utils/cn";

/**
 * The variant input. Parsing happens instantly in the browser, so a malformed entry gets a
 * specific message before any network request; a valid one navigates to a shareable URL.
 */
export function SearchBox({
  initial = "",
  tone = "light",
  autoFocusInput = false,
  onSubmitted,
}: {
  initial?: string;
  tone?: "light" | "navy";
  autoFocusInput?: boolean;
  onSubmitted?: (query: string) => void;
}) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<ParseError | null>(null);
  const navy = tone === "navy";

  const go = (raw: string) => {
    const result = parseVariantInput(raw);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    const query = variantQueryValue(result.variant);
    setValue(query);
    onSubmitted?.(query);
    router.push(exploreHref(query));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    go(value);
  };

  return (
    <div data-tour="search">
      <form onSubmit={onSubmit} role="search" aria-label="Explore a variant" noValidate>
        <label htmlFor={`${id}-q`} className={cn("label", navy && "text-on-navy")}>
          Variant
        </label>
        <div
          className={cn(
            "flex flex-col gap-2 rounded-[1.6rem] border-2 p-2 sm:flex-row sm:items-center",
            navy ? "border-on-navy/25 bg-on-navy/10" : "border-ink bg-surface shadow-sticker",
            error && "border-danger",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 pl-2">
            <Dna
              aria-hidden
              className={cn("size-5 shrink-0", navy ? "text-sun" : "text-primary")}
            />
            <input
              id={`${id}-q`}
              name="v"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the explorer's main control
              autoFocus={autoFocusInput}
              maxLength={MAX_INPUT_LENGTH + 20}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder="TP53 p.R175H, BRCA1 c.5266dupC, rs28934578"
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-help${error ? ` ${id}-err` : ""}`}
              className={cn(
                "w-full min-w-0 bg-transparent py-2.5 font-mono text-[15px] outline-none placeholder:font-sans",
                navy
                  ? "text-on-navy placeholder:text-on-navy/55"
                  : "text-ink placeholder:text-muted/80",
              )}
            />
          </div>
          <button type="submit" className={cn(navy ? "btn-sun" : "btn-primary", "shrink-0")}>
            Explore <ArrowRight aria-hidden className="size-4" />
          </button>
        </div>
        <p
          id={`${id}-help`}
          className={cn("mt-2 text-sm", navy ? "text-on-navy/70" : "text-muted")}
        >
          Gene + protein or cDNA change, a transcript change, an rsID, or a GRCh38 position.
        </p>
        <AnimatePresence initial={false}>
          {error && (
            <motion.div
              id={`${id}-err`}
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className={cn(
                "mt-3 rounded-2xl border border-danger/40 bg-danger-soft p-4 text-sm text-ink",
              )}
              data-testid="parse-error"
            >
              <p className="font-display font-bold">{error.message}</p>
              <p className="mt-1 text-ink/80">{error.hint}</p>
            </motion.div>
          )}
        </AnimatePresence>
      </form>

      <div className="mt-5" data-tour="examples">
        <p
          className={cn(
            "flex items-center gap-1.5 text-xs font-bold tracking-[0.12em] uppercase",
            navy ? "text-sun" : "text-muted",
          )}
        >
          <Sparkles aria-hidden className="size-3.5" /> Try an example
        </p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex, i) => (
            <motion.li
              key={ex.query}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.04 * i, duration: 0.35 }}
            >
              <button
                type="button"
                onClick={() => {
                  setValue(ex.query);
                  go(ex.query);
                }}
                title={ex.why}
                className={cn(
                  "chip font-mono text-[13px] hover:-translate-y-0.5 hover:shadow-sticker-sm",
                  navy
                    ? "border-on-navy/25 bg-on-navy/10 text-on-navy hover:border-sun"
                    : "hover:border-primary",
                )}
              >
                {ex.label}
                <span className="sr-only">: {ex.why}</span>
              </button>
            </motion.li>
          ))}
        </ul>
      </div>
    </div>
  );
}
