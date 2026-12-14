# Repository Contract (`static-rag-bench`)

This repository provides a zero-runtime-dependency TypeScript / Node 24 benchmark suite, corpus ingester, Cloudflare Pages adapter, and interactive static explorer (`docs/`) for static-site RAG retrieval.

## Engineering Invariants

- **Runtime & TypeScript**: Target Node `>= 24.0.0` native TypeScript stripping (`erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`, explicit `.ts` relative extensions in `src/` and `tests/`). Keep `dependencies` empty in `package.json`.
- **Browser Compatibility Boundary**: Pure modules included in `tsconfig.demo.json` (`src/types.ts`, `src/corpus/sha256.ts`, `frontmatter.ts`, `tokenizer.ts`, `chunker.ts`, `src/retrieval/*`, `src/bench/budget.ts`, `metrics.ts`) must never import `node:*` APIs so `tsc -p tsconfig.demo.json` emits clean ESM into `docs/lib/` for GitHub Pages.
- **Reproducible Seed & Frozen Corpus**: Synthetic demo artifacts (`docs/data/demo-bundle.json`) are deterministically derived from `SYNTHETIC_SEED = 20261214` (`32` bilingual articles, `48` labeled eval cases). Always regenerate via `npm run build:demo` rather than hand-editing `docs/data/` or `docs/lib/`.
- **Embedder Fingerprint & Hash Safety**: Every vector sync manifest must carry `providerModelFingerprint` (`provider/model@dimensions`), and dense matches must verify `contentHash` (SHA-256) before passing to generation.
- **Epistemic Discipline**: Never fold `out-of-scope`, `current-page`, or `tag-browse` into a single blended headline score. Always warn when sweeps run on `dev` without `holdout`.

## Verification Gates

Run before committing or cutting a release:

```bash
npm run typecheck
npm test
npm run build:demo
```
