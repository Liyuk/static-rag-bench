# Contributing to `static-rag-bench`

Thank you for helping improve `static-rag-bench`! This project prioritizes **reproducibility**, **zero runtime dependencies**, and **bilingual (EN / zh-CN) parity**.

## Development Setup

`static-rag-bench` targets Node.js `>= 24.0.0` with native TypeScript stripping:

```bash
git clone https://github.com/Liyuk/static-rag-bench.git
cd static-rag-bench
npm ci
npm run check       # Runs tsc --noEmit and node --test tests/*.test.ts
npm run build:demo  # Rebuilds docs/lib ESM and docs/data JSON payloads
```

## Engineering Invariants

1. **Zero Runtime Dependencies**: Keep `"dependencies"` empty in `package.json`. Browser-targeted modules in `tsconfig.demo.json` (`src/types.ts`, `src/corpus/sha256.ts`, `frontmatter.ts`, `tokenizer.ts`, `chunker.ts`, `index-builder.ts`, `local-ingest.ts`, `src/retrieval/*`, `src/bench/budget.ts`, `metrics.ts`, `src/demo/i18n.ts`) must never import `node:*` modules.
2. **TypeScript Constraints**: Maintain `erasableSyntaxOnly: true`, `verbatimModuleSyntax: true`, and explicit `.ts` relative extensions across `src/`, `adapters/`, and `tests/`.
3. **Bilingual UI Parity**: Every key added to `UI_COPY.en` in `src/demo/i18n.ts` must have a matching Simplified Chinese translation in `UI_COPY.zh`. `tests/i18n.test.ts` enforces strict key parity.
4. **Epistemic Discipline**: Keep `in-scope`, `out-of-scope`, `current-page`, and `tag-browse` metrics separated rather than blending them into one headline score. Never tune abstention thresholds on `dev` without running `holdout` verification.
5. **Reproducible Demo Builds**: Never hand-edit `docs/lib/` or `docs/data/`. Modify `src/` and run `npm run build:demo` so artifacts stay deterministic (`SYNTHETIC_SEED = 20261214`).

## Adding Framework Adapters or Frontmatter Parsers

- Frontmatter detection and URL derivation live in `src/corpus/frontmatter.ts`.
- Edge runtime adapters live under `adapters/` (for example, `adapters/cloudflare-pages/chat.ts`).
- Include unit tests covering frontmatter parsing, draft exclusion (`draft: true` and `_template*`), and adapter origin/hash verification.
- If you are requesting support for a new static-site generator or edge host, use the **Framework Adapter Request** issue template.

## Pull Request Checklist

- [ ] `npm run typecheck` passes cleanly
- [ ] `npm test` passes cleanly (with new unit tests for your change)
- [ ] `npm run build:demo` succeeds cleanly if any `tsconfig.demo.json` or demo file changed
- [ ] Both `README.md` / `README.zh-CN.md` or EN/ZH UI copy stay in sync when user-facing behavior changes
