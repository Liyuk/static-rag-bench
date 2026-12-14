# Changelog

All notable changes to `static-rag-bench` are documented in this file.

## [1.1.0] - 2026-12-14

### Added
- **Full Bilingual Interactive UI (`src/demo/i18n.ts`, `docs/`)**: Added a `中文 / EN` header toggle and `?lang=zh|en` URL query parameter support with complete English and Simplified Chinese translations across all four explorer tabs (`Live Query Playground` / `实时检索对照`, `Ablation Matrix` / `切块与策略消融矩阵`, `CF Budget Simulator` / `Cloudflare 免费额度测算`, `Routing Contracts` / `路由契约验证`), KPI cards, preset selector descriptions, strategy comparison headers, routing badges, budget gauges, charts, and methodology footnotes.
- **3-Step Quick-Adoption Drawer (`docs/index.html`, `docs/app.js`)**: Added a copy-ready bilingual **"Deploy to Astro / VitePress / Docs in 3 Steps"** drawer demonstrating `static-rag-bench ingest`, `static-rag-bench eval` pre-deploy gating, and mounting `adapters/cloudflare-pages/chat.ts`, with direct links to `Liyuk/astro-fourfold` and `https://liyuk.com` FIELD NOTES.
- **Tests & Documentation**: Added `tests/i18n.test.ts` verifying EN/ZH dictionary key parity and `?lang=` resolution; updated `README.md`, `README.zh-CN.md`, `docs/PROJECT_STORY.md`, and bilingual screenshots (`hero.webp`, `hero-zh.webp`).

## [1.0.0] - 2026-12-14

### Added
- **Framework-Agnostic Corpus Ingester & Chunker (`src/corpus/`)**: Parses Astro YAML, Hugo TOML (`+++`) / JSON, Docusaurus, VitePress, and plain Markdown; extracts H1-H6 heading breadcrumbs; strips MDX boilerplate; tokenizes bilingual prose via CJK overlapping bigrams + Porter-light suffix normalization + bilingual stopwords; outputs varint/delta-compressed `chat-index.json`, per-page `/chat-context/*.json`, gzip telemetry, and SHA-256 `vector-sync-manifest.json`.
- **Multi-Strategy Retrievers & Routing Contracts (`src/retrieval/`)**: Okapi BM25 + field boost retriever, pluggable `Embedder` interface (`DeterministicBilingualEmbedder`, `OllamaEmbedder`, `WorkersAIEmbedder`, `OpenAICompatibleEmbedder`, `PrecomputedJsonEmbedder`) with provider/model fingerprint locking, `k=60` Reciprocal Rank Fusion (`hybrid-rrf`), configurable cosine abstention gate, exact `#tag` & short-topic `<= 12`-char bypass, current-page context pinning, and SHA-256 stale-hash / `503` outage fallback.
- **Zero-LLM-Judge Benchmark Harness (`src/bench/`)**: Frozen-corpus grid sweeps (`chunkSize × maxPassagesPerDoc × strategy × abstentionThreshold`), `Hit@1`, `Recall@3/5`, `MRR@5`, `nDCG@5`, deterministic `Passage Evidence Hit@3`, `Out-of-Scope False Retrieval Rate`, `Abstention Precision`, `dev` vs `holdout` provenance warnings, routing contract test suite, and Cloudflare Free-Tier Budget Simulator vs Cloudflare AI Search.
- **Drop-In Cloudflare Pages Adapter (`adapters/cloudflare-pages/chat.ts`)**: Dual-mode `$0` static BM25 and Vectorize + Workers AI hybrid handler with same-origin checks, bounded payload limits, SHA-256 hash verification, and out-of-band source delivery.
- **CLI & Interactive Playground (`bin/static-rag-bench.mjs`, `docs/`)**: `ingest`, `eval`, `compare`, `budget`, `sync-plan`, and `build-demo` commands alongside a static GitHub Pages explorer (`Playground`, `Ablation Matrix`, `Budget Simulator`, `Routing Contracts`).
