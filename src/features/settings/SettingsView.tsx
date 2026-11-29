"use client";

import {
  CheckCircle2,
  ExternalLink,
  KeyRound,
  Loader2,
  PlugZap,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Notice } from "@/components/ui/Notice";
import { Segmented } from "@/components/ui/Segmented";
import { useIsClient } from "@/hooks/useIsClient";
import { createProvider } from "@/lib/ai";
import { toErrorInfo, type ErrorInfo } from "@/lib/ai/errors";
import { PROVIDER_IDS, type ProviderId } from "@/lib/ai/ids";
import { PROVIDER_META } from "@/lib/ai/registry";
import { isSecureStorageAvailable, loadApiKey } from "@/lib/crypto/keyStore";
import { cn } from "@/lib/utils/cn";
import { useSettingsStore } from "@/stores/settingsStore";

const CUSTOM = "__custom__";

function ProviderSection() {
  const active = useSettingsStore((s) => s.activeProvider);
  const setActive = useSettingsStore((s) => s.setActiveProvider);
  const config = useSettingsStore((s) => s.providers[s.activeProvider]);
  const update = useSettingsStore((s) => s.updateProviderConfig);
  const storedKeys = useSettingsStore((s) => s.storedKeys);
  const storeKey = useSettingsStore((s) => s.storeKey);
  const forgetKey = useSettingsStore((s) => s.forgetKey);
  const meta = PROVIDER_META[active];

  const [keyInput, setKeyInput] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<
    { ok: true } | { ok: false; error: ErrorInfo } | null
  >(null);
  const known = meta.modelOptions.some((m) => m.id === config.model);
  const [customModel, setCustomModel] = useState(!known);

  const hasKey = Boolean(storedKeys[active]);
  // Assume available while prerendering so server and first client render match.
  const isClient = useIsClient();
  const secure = !isClient || isSecureStorageAvailable();

  const test = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const apiKey = meta.requiresKey ? await loadApiKey(active) : null;
      const provider = await createProvider({
        id: active,
        apiKey,
        model: config.model,
        baseUrl: config.baseUrl,
      });
      await provider.testConnection(AbortSignal.timeout(20_000));
      setTestResult({ ok: true });
    } catch (error) {
      setTestResult({ ok: false, error: toErrorInfo(error) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <section aria-labelledby="provider-title" className="card p-6">
      <h2 id="provider-title" className="flex items-center gap-2 text-2xl">
        <KeyRound aria-hidden className="size-6 text-primary" /> AI provider
      </h2>
      <p className="mt-2 text-muted">
        Used only for the optional plain-language explanation. Only public variant facts are sent,
        straight from this browser to the provider. Nothing passes through a MutationLens server.
      </p>

      <fieldset className="mt-6">
        <legend className="label">Provider</legend>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PROVIDER_IDS.map((id) => {
            const m = PROVIDER_META[id];
            const checked = id === active;
            return (
              <label
                key={id}
                className={cn(
                  "relative flex cursor-pointer flex-col rounded-2xl border p-4 transition",
                  checked
                    ? "border-primary bg-sky-soft shadow-ring-blue"
                    : "border-line/35 bg-surface hover:border-primary/40",
                )}
              >
                <input
                  type="radio"
                  name="provider"
                  value={id}
                  checked={checked}
                  onChange={() => {
                    setActive(id as ProviderId);
                    setTestResult(null);
                    setKeyInput("");
                    setCustomModel(
                      !PROVIDER_META[id].modelOptions.some(
                        (o) => o.id === useSettingsStore.getState().providers[id].model,
                      ),
                    );
                  }}
                  className="sr-only"
                />
                <span className="flex items-center justify-between gap-2 font-display font-bold">
                  {m.label}
                  {storedKeys[id] && (
                    <CheckCircle2 aria-label="key saved" className="size-4 text-ok" />
                  )}
                  {!m.requiresKey && (
                    <span className="rounded-full bg-ok-soft px-2 py-0.5 text-[11px] whitespace-nowrap text-ok">
                      no key
                    </span>
                  )}
                </span>
                <span className="mt-1 text-xs text-muted">{m.note}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="model" className="label">
            Model
          </label>
          <select
            id="model"
            className="input"
            value={customModel ? CUSTOM : config.model}
            onChange={(e) => {
              if (e.target.value === CUSTOM) setCustomModel(true);
              else {
                setCustomModel(false);
                update(active, { model: e.target.value });
              }
            }}
          >
            {meta.modelOptions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.id} · {m.note}
              </option>
            ))}
            <option value={CUSTOM}>Custom model…</option>
          </select>
          {customModel && (
            <input
              aria-label="Custom model ID"
              className="input mt-2 font-mono text-sm"
              value={config.model}
              onChange={(e) => update(active, { model: e.target.value })}
              placeholder={meta.defaultModel}
            />
          )}
        </div>
        {active === "ollama" && (
          <div>
            <label htmlFor="base-url" className="label">
              Ollama URL
            </label>
            <input
              id="base-url"
              className="input font-mono text-sm"
              value={config.baseUrl ?? ""}
              onChange={(e) => update(active, { baseUrl: e.target.value })}
              placeholder="http://localhost:11434"
            />
            <p className="mt-1.5 text-xs text-muted">
              Start Ollama with <code className="font-mono">OLLAMA_ORIGINS</code> set to this site’s
              address so the browser may call it.
            </p>
          </div>
        )}
      </div>

      {meta.requiresKey && (
        <div className="mt-6">
          <label htmlFor="api-key" className="label">
            {meta.label} API key{" "}
            {hasKey && <span className="ml-1 text-ok">· saved, encrypted</span>}
          </label>
          <form
            className="flex flex-col gap-2 sm:flex-row"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!keyInput.trim()) return;
              try {
                await storeKey(active, keyInput);
                setKeyInput("");
                setTestResult(null);
                toast.success("Key encrypted and saved on this device");
              } catch {
                toast.error("Could not save the key in this browser.");
              }
            }}
          >
            <input
              id="api-key"
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="input font-mono text-sm"
              placeholder={hasKey ? "•••••••••• (enter a new key to replace)" : meta.keyPlaceholder}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              disabled={!secure}
            />
            <button type="submit" className="btn-primary shrink-0" disabled={!keyInput.trim()}>
              Save key
            </button>
          </form>
          {meta.keyUrl && (
            <a
              href={meta.keyUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 text-sm font-semibold"
            >
              Get a {meta.label} key <ExternalLink aria-hidden className="size-3.5" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )}
          {!secure && (
            <Notice tone="warn" className="mt-3" title="Secure storage is unavailable">
              This browser blocks IndexedDB or Web Crypto (private mode can do this), so keys can’t
              be saved.
            </Notice>
          )}
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-outline"
          onClick={() => void test()}
          disabled={testing || (meta.requiresKey && !hasKey)}
        >
          {testing ? (
            <Loader2 aria-hidden className="size-4 animate-spin" />
          ) : (
            <PlugZap aria-hidden className="size-4" />
          )}
          Test connection
        </button>
        {hasKey && (
          <button
            type="button"
            className="btn-ghost"
            onClick={async () => {
              await forgetKey(active);
              setTestResult(null);
              toast.success(`${meta.label} key removed`);
            }}
          >
            <Trash2 aria-hidden className="size-4" /> Remove key
          </button>
        )}
      </div>
      <div aria-live="polite" className="mt-3">
        {testResult?.ok && (
          <Notice tone="ok" title="Connected">
            {meta.label} accepted the request for <span className="font-mono">{config.model}</span>.
          </Notice>
        )}
        {testResult && !testResult.ok && (
          <Notice tone="danger" title={testResult.error.message}>
            {testResult.error.hint}
          </Notice>
        )}
      </div>
    </section>
  );
}

export function SettingsView() {
  const quality = useSettingsStore((s) => s.sceneQuality);
  const setQuality = useSettingsStore((s) => s.setSceneQuality);
  const setTourSeen = useSettingsStore((s) => s.setTourSeen);
  const clearAllKeys = useSettingsStore((s) => s.clearAllKeys);

  return (
    <div className="container-page grid gap-6 py-12 lg:grid-cols-[1.5fr_1fr]">
      <ProviderSection />
      <div className="space-y-6">
        <section aria-labelledby="prefs-title" className="card space-y-6 p-6">
          <h2 id="prefs-title" className="text-2xl">
            Preferences
          </h2>
          <div>
            <p className="label">3D graphics (hero and structure viewer)</p>
            <Segmented
              label="3D graphics"
              size="sm"
              value={quality}
              onChange={setQuality}
              options={[
                { value: "auto", label: "On" },
                { value: "off", label: "Off (2D)" },
              ]}
            />
            <p className="mt-1.5 text-xs text-muted">
              With 3D off, structures open as a flat 2D projection (you can still switch to 3D per
              page). Animation is always off when your system asks for reduced motion.
            </p>
          </div>
          <div>
            <p className="label">Guided tour</p>
            <button
              type="button"
              className="btn-outline btn-sm"
              onClick={() => {
                setTourSeen(false);
                toast.success("The tour will be offered again on your next lookup.");
              }}
            >
              Offer the tour again
            </button>
          </div>
        </section>

        <section aria-labelledby="danger-title" className="card space-y-3 border-danger/30 p-6">
          <h2 id="danger-title" className="flex items-center gap-2 text-2xl">
            <ShieldCheck aria-hidden className="size-6 text-danger" /> Keys
          </h2>
          <p className="text-sm text-muted">
            Keys are encrypted with AES-GCM using a device key that this browser cannot export.
            Clearing destroys that device key, so old ciphertext can never be decrypted.
          </p>
          <button
            type="button"
            className="btn-outline btn-sm"
            onClick={async () => {
              if (!window.confirm("Remove every saved API key from this device?")) return;
              await clearAllKeys();
              toast.success("All keys removed");
            }}
          >
            <Trash2 aria-hidden className="size-4" /> Remove all keys
          </button>
        </section>
      </div>
    </div>
  );
}
