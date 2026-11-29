# Security Policy

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Use GitHub's
[private vulnerability reporting](https://docs.github.com/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)
on this repository ("Security" tab → "Report a vulnerability"). We aim to acknowledge reports
within 72 hours.

Never include real API keys in a report.

## Supported versions

Only the latest release on `main` receives security fixes.

## Architecture

MutationLens is a **static site with no backend**. There is no MutationLens server that could
receive, log or proxy lookups or keys. The browser calls public data APIs and, only when asked,
the AI provider the user chose.

| Data                        | Where it lives                                                         |
| --------------------------- | ---------------------------------------------------------------------- |
| Variant lookups and results | Memory of the current tab only (session fetch cache). Never persisted. |
| Shareable link              | The variant notation in the URL query (`?v=`). Public reference data.  |
| Preferences                 | localStorage (`mutationlens.settings.v1`): provider, model, 3D, tour.  |
| API keys                    | Encrypted, see below.                                                  |

## How API keys are handled (BYOK)

| Step          | What happens                                                                                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Device key    | On first save, Web Crypto generates a random **AES-GCM 256-bit** key, created **non-extractable** and stored as a `CryptoKey` in IndexedDB. Scripts can encrypt/decrypt with it but never read its bytes. |
| Saving a key  | Encrypted with a fresh random 96-bit IV; only `{iv, ct}` is written to localStorage (`mutationlens.apiKeys.v1`).                                                                                          |
| Using a key   | Decrypted in memory for one request and sent **directly from the browser** to the selected provider. Never put in React state or logs.                                                                    |
| Removing keys | "Remove all keys" deletes the ciphertext **and the device key**, so old ciphertext can never be decrypted.                                                                                                |

### What this protects against, and what it does not

- Keys and lookups are never sent to MutationLens infrastructure (there is none).
- Copying localStorage alone does not reveal keys.
- The Content Security Policy limits `connect-src` to this origin, the data APIs, the AI providers
  and localhost Ollama, reducing what an injected script could reach.
- AlphaFold file URLs from the API are only followed on `alphafold.ebi.ac.uk` over HTTPS.
- Malicious code running **in the MutationLens origin** (a compromised dependency, or a browser
  extension with page access) could use the device key exactly as the app does. Encryption at
  rest is defence in depth, not a sandbox. Prefer provider keys with spending limits.

## What the AI receives

Only the numbered list of public facts shown on the page (variant notation, gene, protein,
database values). Database text inside the facts is treated as data in the prompt.

## Content Security Policy

```
default-src 'self';
script-src 'self' 'unsafe-inline';
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob:;
font-src 'self';
connect-src 'self' https://rest.ensembl.org https://rest.uniprot.org https://alphafold.ebi.ac.uk
  https://eutils.ncbi.nlm.nih.gov https://gnomad.broadinstitute.org https://myvariant.info
  https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com
  https://openrouter.ai http://localhost:11434 http://127.0.0.1:11434;
worker-src 'self' blob:;
object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'
```

`'unsafe-inline'` for scripts is required by Next.js static export inline bootstrapping. The
policy is set by the host (`render.yaml`); a unit test checks the data origins against
`src/lib/data/sources.ts`.
