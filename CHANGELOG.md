# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [0.1.0] - 2026-11-28

### Added

- Forgiving offline input parser: gene + protein or cDNA HGVS (one- or three-letter amino acids),
  transcript HGVS (RefSeq, Ensembl, ClinVar style), rsIDs and GRCh38 positions, with specific
  messages for unsupported or malformed input.
- Variant resolution with Ensembl VEP (MANE Select, UniProt, VCF), multi-allelic rsID allele
  picker, and a MyVariant.info (dbNSFP) fallback for missense, rsID and SNV input.
- AlphaFold DB 3D structure in 3Dmol.js with a glowing changed residue, pLDDT / AlphaMissense /
  plain colouring, ClinVar markers, keyboard controls, text description and a 2D fallback.
- AlphaMissense heat map (per-residue mean), UniProt domain track, ClinVar pathogenic missense
  lollipops and a substitution matrix, all on a keyboard-operable protein map.
- Attributed evidence cards: ClinVar classification and review stars, gnomAD v4 frequency,
  UniProt domain and features at the position, exact AlphaMissense score and rank.
- Per-source status, labelled fallbacks (MyVariant.info for ClinVar and gnomAD), session cache and
  polite per-host rate limiting.
- Optional BYOK AI explanation (Anthropic default, OpenAI, Gemini, OpenRouter, Ollama) built only
  from numbered facts, with mandatory citations and an automatic citation and wording check.
- Guided tour, example chips, shareable URLs, R3F hero (DNA helix folding into a protein bundle),
  light and dark themes, methods, privacy, terms, settings and support pages.
- Unit tests on recorded fixtures, Playwright smoke tests with every API mocked, CI and a Render
  blueprint.
