"use client";

import { Bot, KeyRound, Loader2, ShieldCheck, Sparkles, Square } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Notice } from "@/components/ui/Notice";
import { useIsClient } from "@/hooks/useIsClient";
import { createProvider } from "@/lib/ai";
import { isAbortError, missingKeyError, toErrorInfo, type ErrorInfo } from "@/lib/ai/errors";
import {
  CLOSING_LINE,
  buildFacts,
  cleanModelOutput,
  explainMessages,
  explainSystemPrompt,
  reviewExplanation,
  type Fact,
} from "@/lib/ai/explain";
import { PROVIDER_META } from "@/lib/ai/registry";
import { RESEARCH_NOTICE } from "@/lib/config/site";
import { loadApiKey } from "@/lib/crypto/keyStore";
import type { ResolvedVariant } from "@/lib/data/ensembl";
import type { Evidence } from "@/lib/data/lookup";
import { selectIsProviderReady, useSettingsStore } from "@/stores/settingsStore";

type Status = "idle" | "connecting" | "streaming" | "done" | "error";

/** Settled when nothing is still loading, so the AI sees every fact that will exist. */
function evidenceSettled(e: Evidence): boolean {
  return [e.protein, e.structure, e.alphamissense, e.clinvar, e.gnomad, e.nearby].every(
    (s) => s.status !== "loading" && s.status !== "idle",
  );
}

/** Renders the model's plain text: "## " headings, "- " bullets, and [F3] citations as chips. */
function Rendered({ text, facts }: { text: string; facts: readonly Fact[] }) {
  const known = new Set(facts.map((f) => f.id));
  const inline = (line: string): ReactNode[] =>
    line.split(/(\[F\d+\])/g).map((part, i) => {
      const m = /^\[(F\d+)\]$/.exec(part);
      if (!m) return <Fragment key={i}>{part}</Fragment>;
      const ok = known.has(m[1] ?? "");
      return (
        <a
          key={i}
          href={`#fact-${m[1]}`}
          className={`mx-0.5 rounded-md px-1 py-px font-mono text-[11px] font-bold no-underline ${ok ? "bg-sky-soft text-primary" : "bg-danger-soft text-danger"}`}
          aria-label={`Fact ${m[1]}`}
        >
          {m[1]}
        </a>
      );
    });
  const lines = text.split(/\n/);
  const out: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      out.push(
        <ul key={`ul${out.length}`} className="mb-3 list-disc space-y-1 pl-5">
          {bullets.map((b, i) => (
            <li key={i}>{inline(b)}</li>
          ))}
        </ul>,
      );
      bullets = [];
    }
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (line.startsWith("- ")) {
      bullets.push(line.slice(2));
      continue;
    }
    flush();
    if (!line || line === CLOSING_LINE) continue;
    if (line.startsWith("#")) {
      out.push(
        <h4
          key={`h${out.length}`}
          className="mt-4 mb-1.5 font-display text-base font-extrabold first:mt-0"
        >
          {line.replace(/^#+\s*/, "")}
        </h4>,
      );
    } else {
      out.push(
        <p key={`p${out.length}`} className="mb-2 leading-relaxed">
          {inline(line)}
        </p>,
      );
    }
  }
  flush();
  return <div className="text-[15px] text-ink">{out}</div>;
}

export function ExplainPanel({
  variant,
  evidence,
  label,
}: {
  variant: ResolvedVariant;
  evidence: Evidence;
  label: string;
}) {
  const isClient = useIsClient();
  const ready = useSettingsStore(selectIsProviderReady);
  const providerId = useSettingsStore((s) => s.activeProvider);
  const model = useSettingsStore((s) => s.providers[s.activeProvider].model);
  const [status, setStatus] = useState<Status>("idle");
  const [text, setText] = useState("");
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [usedFacts, setUsedFacts] = useState<Fact[]>([]);
  const controller = useRef<AbortController | null>(null);

  const settled = evidenceSettled(evidence);
  const facts = useMemo(() => buildFacts(variant, evidence), [variant, evidence]);
  const shownFacts = status === "idle" ? facts : usedFacts;
  const review = useMemo(
    () => (status === "done" ? reviewExplanation(text, usedFacts) : null),
    [status, text, usedFacts],
  );

  // The parent keys this panel by variant, so a new variant starts from a clean slate.
  useEffect(() => () => controller.current?.abort(), []);

  const run = async () => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    const snapshot = facts;
    setUsedFacts(snapshot);
    setStatus("connecting");
    setText("");
    setError(null);
    let acc = "";
    let frame = 0;
    try {
      const settings = useSettingsStore.getState();
      const id = settings.activeProvider;
      const meta = PROVIDER_META[id];
      const apiKey = meta.requiresKey ? await loadApiKey(id) : null;
      if (meta.requiresKey && !apiKey) throw missingKeyError(id);
      const provider = await createProvider({
        id,
        apiKey,
        model: settings.providers[id].model,
        baseUrl: settings.providers[id].baseUrl,
      });
      for await (const delta of provider.streamText({
        system: explainSystemPrompt(),
        messages: explainMessages(label, snapshot),
        signal: abort.signal,
      })) {
        acc += delta;
        if (!frame) {
          frame = requestAnimationFrame(() => {
            frame = 0;
            setStatus("streaming");
            setText(acc);
          });
        }
      }
      if (frame) cancelAnimationFrame(frame);
      const cleaned = cleanModelOutput(acc);
      if (!cleaned) throw new Error("The model returned an empty response. Try again.");
      setText(cleaned);
      setStatus("done");
    } catch (err) {
      if (frame) cancelAnimationFrame(frame);
      if (isAbortError(err) || abort.signal.aborted) {
        setStatus("idle");
        setText("");
      } else {
        setError(toErrorInfo(err));
        setStatus("error");
      }
    } finally {
      if (controller.current === abort) controller.current = null;
    }
  };

  const busy = status === "connecting" || status === "streaming";

  return (
    <section
      aria-labelledby="ai-title"
      className="card relative overflow-hidden p-5 sm:p-6"
      data-tour="ai"
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5 bg-pop" />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="ai-title" className="flex items-center gap-2 text-xl">
            <Bot aria-hidden className="size-5 text-pop" /> Plain-language explanation (optional AI)
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Your own AI key writes a short explanation from the {facts.length} facts below, and
            nothing else. Every sentence must cite a fact. Only these public facts are sent,
            straight from your browser to {PROVIDER_META[providerId].label}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {busy ? (
            <button
              type="button"
              className="btn-outline"
              onClick={() => controller.current?.abort()}
            >
              <Square aria-hidden className="size-4" /> Stop
            </button>
          ) : isClient && ready ? (
            <button
              type="button"
              className="btn-pop shadow-sticker-sm"
              onClick={() => void run()}
              disabled={!settled}
              data-testid="run-explain"
            >
              <Sparkles aria-hidden className="size-4" />
              {status === "done"
                ? "Explain again"
                : settled
                  ? "Explain with AI"
                  : "Waiting for sources…"}
            </button>
          ) : (
            <Link href="/settings" className="btn-outline">
              <KeyRound aria-hidden className="size-4" /> Add an AI key
            </Link>
          )}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <div>
          <div aria-live="polite" className="sr-only">
            {status === "connecting"
              ? "Contacting the AI provider"
              : status === "done"
                ? "Explanation ready"
                : ""}
          </div>
          {status === "idle" && (
            <div className="rounded-2xl border-2 border-dashed border-line/50 p-5 text-sm text-muted">
              {isClient && ready ? (
                <p>
                  Ready with <span className="font-mono">{model}</span>. The explanation will say
                  which domain the change sits in and what each source reports, with citations.
                </p>
              ) : (
                <p>
                  Everything on this page works without AI. To add an explanation, save a key for
                  Anthropic, OpenAI, Gemini or OpenRouter, or use a local Ollama, in{" "}
                  <Link href="/settings">AI settings</Link>. Keys are encrypted on this device.
                </p>
              )}
            </div>
          )}
          {status === "connecting" && (
            <div className="space-y-2 rounded-2xl border border-line/25 p-5" aria-hidden="true">
              <div className="skeleton h-5 w-2/5" />
              <div className="skeleton h-4 w-full" />
              <div className="skeleton h-4 w-11/12" />
              <div className="skeleton h-4 w-3/4" />
            </div>
          )}
          {(status === "streaming" || status === "done") && (
            <div
              className="rounded-2xl border border-primary/25 bg-surface p-5"
              data-testid="ai-output"
            >
              <Rendered text={text} facts={usedFacts} />
              {status === "streaming" && (
                <Loader2 aria-hidden className="size-4 animate-spin text-pop" />
              )}
            </div>
          )}
          {status === "error" && error && (
            <Notice tone="danger" title={error.message} role="alert">
              {error.hint}
            </Notice>
          )}
          {review && (
            <div className="mt-3 space-y-2" data-testid="ai-review">
              {review.unknownIds.length === 0 &&
              review.uncitedLines === 0 &&
              review.bannedPhrases.length === 0 ? (
                <Notice tone="ok" title="Citation check passed">
                  Every claim cites one of the supplied facts, and no wording that states a
                  condition was found.
                </Notice>
              ) : (
                <Notice tone="warn" title="Check this explanation carefully">
                  {review.unknownIds.length > 0 && (
                    <p>Cites facts that don&apos;t exist: {review.unknownIds.join(", ")}.</p>
                  )}
                  {review.uncitedLines > 0 && (
                    <p>{review.uncitedLines} line(s) make claims without a citation.</p>
                  )}
                  {review.bannedPhrases.length > 0 && (
                    <p>Uses wording outside the rules: {review.bannedPhrases.join(", ")}.</p>
                  )}
                </Notice>
              )}
            </div>
          )}
          {(status === "streaming" || status === "done") && (
            <p className="mt-3 flex items-start gap-2 rounded-xl bg-sun-soft px-3 py-2 text-sm font-semibold text-ink">
              <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" /> {RESEARCH_NOTICE}
            </p>
          )}
        </div>

        <div>
          <h3 className="text-base">What the AI is given</h3>
          <ol className="mt-2 space-y-2 text-[13px]" data-testid="ai-facts">
            {shownFacts.map((f) => (
              <li
                key={f.id}
                id={`fact-${f.id}`}
                className="scroll-mt-28 rounded-xl border border-line/25 bg-surface-2 p-2.5"
              >
                <span className="mr-1.5 rounded-md bg-sky-soft px-1 font-mono text-[11px] font-bold text-primary">
                  {f.id}
                </span>
                <span className="font-semibold">{f.source}.</span> {f.text}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
