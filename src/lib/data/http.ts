import type { SourceId } from "./sources";

/**
 * Every data request goes through here. Three courtesies to the public APIs we use:
 * 1. An in-memory cache for the session (no storage), so revisiting a variant costs nothing.
 * 2. A per-host minimum interval between requests (NCBI asks for at most 3 per second without
 *    an API key; Ensembl allows 15).
 * 3. One retry after a 429/503, honouring Retry-After.
 * Failures become a SourceError tagged with the source, so the UI can mark just that card as
 * "source unavailable" and keep everything else.
 */

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export type SourceErrorKind = "network" | "http" | "not_found" | "invalid" | "aborted";

export class SourceError extends Error {
  readonly source: SourceId;
  readonly kind: SourceErrorKind;
  readonly status: number | null;

  constructor(
    source: SourceId,
    kind: SourceErrorKind,
    message: string,
    status: number | null = null,
  ) {
    super(message);
    this.name = "SourceError";
    this.source = source;
    this.kind = kind;
    this.status = status;
  }
}

/** Minimum gap between requests to one host, in milliseconds. */
const HOST_INTERVAL_MS: Readonly<Record<string, number>> = {
  "eutils.ncbi.nlm.nih.gov": 370,
  "rest.ensembl.org": 80,
};
const DEFAULT_INTERVAL_MS = 60;
const TIMEOUT_MS = 25_000;

const nextSlot = new Map<string, number>();
const cache = new Map<string, Promise<unknown>>();

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (ms <= 0) return resolve();
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true },
    );
  });
}

/** Reserves the next free slot for a host and waits for it. */
async function throttle(url: string, signal?: AbortSignal): Promise<void> {
  const host = new URL(url).host;
  const interval = HOST_INTERVAL_MS[host] ?? DEFAULT_INTERVAL_MS;
  const now = Date.now();
  const slot = Math.max(now, nextSlot.get(host) ?? 0);
  nextSlot.set(host, slot + interval);
  await sleep(slot - now, signal);
}

function retryAfterMs(response: Response): number {
  const header = response.headers.get("retry-after");
  const seconds = header ? Number(header) : NaN;
  return Number.isFinite(seconds) ? Math.min(seconds * 1000, 5000) : 1200;
}

export interface RequestOptions {
  source: SourceId;
  method?: "GET" | "POST";
  body?: unknown;
  /** "json" (default) or "text" (CSV, PDB). */
  as?: "json" | "text";
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
  /** 404 resolves to null instead of throwing. */
  allowNotFound?: boolean;
}

function isAbort(error: unknown): boolean {
  return (
    error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")
  );
}

async function perform<T>(url: string, options: RequestOptions): Promise<T | null> {
  const fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
  const init: RequestInit = {
    method: options.method ?? (options.body === undefined ? "GET" : "POST"),
    headers:
      options.body === undefined
        ? { Accept: "application/json, text/plain, */*" }
        : { "Content-Type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    // No cookies or referrer details are needed by any of these public APIs.
    credentials: "omit",
    referrerPolicy: "no-referrer",
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    await throttle(url, options.signal);
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    let response: Response;
    try {
      response = await fetchImpl(url, { ...init, signal });
    } catch (error) {
      if (options.signal?.aborted) throw new SourceError(options.source, "aborted", "Cancelled.");
      if (isAbort(error)) {
        throw new SourceError(options.source, "network", "The request timed out.");
      }
      throw new SourceError(options.source, "network", "Couldn't reach the service.");
    }
    if ((response.status === 429 || response.status === 503) && attempt === 0) {
      await sleep(retryAfterMs(response), options.signal);
      continue;
    }
    if (response.status === 404 && options.allowNotFound) return null;
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw new SourceError(
        options.source,
        response.status === 404 ? "not_found" : "http",
        extractMessage(text) ?? `The service answered ${response.status}.`,
        response.status,
      );
    }
    try {
      return (options.as === "text" ? await response.text() : await response.json()) as T;
    } catch {
      throw new SourceError(
        options.source,
        "invalid",
        "The service sent a response we couldn't read.",
      );
    }
  }
  throw new SourceError(options.source, "http", "The service is busy. Try again shortly.", 429);
}

/** Pulls a readable message out of common JSON error bodies. */
export function extractMessage(body: string): string | null {
  try {
    const json = JSON.parse(body) as unknown;
    if (json && typeof json === "object") {
      const record = json as Record<string, unknown>;
      if (typeof record.error === "string") return record.error;
      if (Array.isArray(record.errors)) {
        const first = record.errors[0] as { message?: unknown } | undefined;
        if (typeof first?.message === "string") return first.message;
      }
      if (typeof record.message === "string") return record.message;
    }
  } catch {
    // not JSON
  }
  return null;
}

/** Lets one caller stop waiting without cancelling the shared request others may need. */
function withSignal<T>(
  promise: Promise<T>,
  source: SourceId,
  signal: AbortSignal | undefined,
): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new SourceError(source, "aborted", "Cancelled."));
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new SourceError(source, "aborted", "Cancelled."));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

/**
 * Cached request. Identical requests (same URL and body) share one in-flight promise and its
 * result for the rest of the session. Failed requests are evicted so a retry really retries.
 * The shared request is never tied to one caller's AbortSignal: a component that unmounts (or
 * React re-running an effect) stops waiting, but the next caller still gets the answer.
 */
export function fetchData<T>(url: string, options: RequestOptions): Promise<T | null> {
  const key = `${options.method ?? "GET"} ${url} ${options.body === undefined ? "" : JSON.stringify(options.body)}`;
  let shared = cache.get(key) as Promise<T | null> | undefined;
  if (!shared) {
    const created = perform<T>(url, { ...options, signal: undefined });
    cache.set(key, created);
    created.catch(() => cache.delete(key));
    shared = created;
  }
  return withSignal(shared, options.source, options.signal);
}

/** Test helper: forget cached responses and rate-limit slots. */
export function resetDataCache(): void {
  cache.clear();
  nextSlot.clear();
}
