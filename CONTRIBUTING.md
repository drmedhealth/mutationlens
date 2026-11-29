# Contributing to MutationLens

Thanks for helping make variant context easier to see and teach. Please read
[AGENTS.md](AGENTS.md) first: it lists the product rules (attribution, no statements that anyone has a condition, no storage,
per-source degradation, courtesy to public APIs, accessibility).

## Getting started

```bash
npm install
npm run dev        # http://localhost:3401
```

Before opening a pull request, all of these must pass:

```bash
npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e
```

`npm run test:e2e` serves the static export in `out/`, so run `npm run build` first. Playwright
needs Chromium once: `npx playwright install chromium`.

## Good first contributions

- **Parser coverage.** New input styles go in `src/lib/variant/parse.ts` with a test row in
  `parse.test.ts` (both the success and the friendly error).
- **Teaching examples.** `src/lib/variant/examples.ts`: well-studied public variants only, with a
  one-line reason that makes no clinical claim.
- **Source fallbacks.** If an API changes shape, record a fresh fixture in
  `src/lib/data/fixtures/` (trim it to what the normaliser reads) and update the normaliser test.
- **Accessibility.** Keyboard and screen-reader improvements to the viewer and protein map.

## Guidelines

- TypeScript strict, no `any`, no `!` outside tests, comments that explain why.
- Unit tests use recorded fixtures, never the live network. Never call an AI provider in tests;
  mock fetch or use Playwright route interception.
- UI must work in light and dark themes, at 390 px wide, by keyboard, and with reduced motion.
- Solid colours from the theme tokens only.
- Attribute every classification to its source. Never add wording that classifies a variant or
  implies a person has a condition.
- No API keys or secrets anywhere, including screenshots.
- Use [Conventional Commits](https://www.conventionalcommits.org/) for commit messages.

## Reporting bugs

Open an issue with the exact input you typed and what you expected. Variant notation is public
reference data; never include anything about a person. For security issues, see
[SECURITY.md](SECURITY.md).
