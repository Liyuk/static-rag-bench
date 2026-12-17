# Changelog

All notable changes to `static-rag-bench` are documented in this file.

## [1.3.0] - 2026-12-17

### Changed & Added
- **Real Published Bilingual Human Corpus (`fixtures/real-corpus/`, `src/bench/real-corpus.ts`)**: Replaced synthetic RAG-jargon filler as the primary demo dataset with **26 real published (`draft: false`) bilingual human essays (52 documents: 26 `zh-CN` + 26 `en`)** from `liyuk.com` covering everyday life (gifting pitfalls, makeup & skin observation, West Coast daily life, Tokyo wandering, reading archives), career & team building (promotion/interview checklists, building teams from scratch, referrals, decision documents), and practical engineering (anonymous static-blog comments, VLESS + Reality proxies, AI gateways, blog RAG, caching locality, tracing, multi-domain config, referral fraud control, SEO-to-GEO, comment architecture, AI 60-to-80). `fixtures/` stays strictly excluded from `npm pack` via `package.json` `"files"`.
- **Plain-Human Queries & UX Overhaul (`docs/index.html`, `docs/app.js`, `docs/styles.css`, `src/demo/i18n.ts`)**:
  - Replaced cryptic ML terminology with plain-human explanations across all 4 tabs (`1. Live Search Demo` / `1. 真人搜索对比`, `2. Chunk & Recall Matrix` / `2. 切块与召回对比`, `3. $0 Budget Calculator` / `3. 免费额度测算`, `4. Safety & Routing Rules` / `4. 防误答规则`).
  - Set the default loaded query to relatable gifting pitfalls (`送礼物怎么避免踩雷？不知道对方色号和尺码怎么办？` / `How do I avoid gifting mistakes when I don't know their size or shade?`) and added **6 clickable bilingual human example query chips** right above the search bar (`🎁 Gifting pitfalls`, `💬 Blog comments`, `🚀 Career & promotion`, `🛠️ VLESS + Reality`, `🌧️ Out-of-scope`, `💊 Short query`) that auto-switch between ZH and EN.
  - Added a crystal-clear **Abstention Shield Banner** (`🛡️ 站内文章没有答案 → 主动拒答，拦截 AI 瞎编`) in Vector & Hybrid columns alongside a false-alarm callout in Keyword Search when naive BM25 gets tricked by shared words.
  - Redesigned result cards to show clickable `https://liyuk.com<path>` article links, section headings, and keyword-highlighted paragraph excerpts first, keeping technical paths and `sha256` hashes subtle at the bottom.
- **Retriever & Tokenizer Refinements (`src/retrieval/bm25.ts`, `src/retrieval/hybrid.ts`, `src/retrieval/router.ts`, `src/retrieval/embedders.ts`, `src/corpus/tokenizer.ts`)**:
  - Fixed BM25 best-passage selection so a shorter 2-term passage no longer disqualifies a document that contains a qualifying 3-term passage.
  - Added automatic `minMatchingTerms=2` fallback for concise `<=12`-char short-topic bypasses in `retrieveWithContracts`, improved RRF tie-breaking by `vectorScore` then `bm25Score`, filtered English contraction fragments (`don`, `doesn`, etc.) in query stopwords, and expanded `DeterministicBilingualEmbedder` to 128 orthogonal concept dimensions covering all 26 real essay domains.
- **Verification**: All `24/24` unit, CLI, i18n, and real-corpus tests pass; verified end-to-end in Playwright Chromium with 0 console/page errors; updated `hero`, `hero-zh`, `ablation-matrix`, and `budget-estimator` PNG/WebP screenshots.

## [1.2.0] - 2026-12-17

### Added
- **100% Browser-Local BYO-Markdown Workbench (`src/corpus/local-ingest.ts`, `docs/`)**: Added a zero-upload drag-and-drop / multi-file `.md`, `.mdx`, and `.txt` dropzone in the live playground. Dropping or selecting local files immediately runs in-browser frontmatter parsing, chunking (`heading`, `fixed`, or `sliding` modes), Varint BM25 + 256d Hybrid RRF indexing, exact uncompressed & gzipped (`CompressionStream` with fallback estimator) index size telemetry against Cloudflare Pages' `25 MiB` static-asset ceiling, Top-3/Top-5 live query inspection, and a one-click **Restore Sample Corpus / 恢复示例语料** control.
- **Windowed Chunking Modes (`src/corpus/chunker.ts`, `src/corpus/index-builder.ts`)**: Extended `chunkDocument` and `buildCorpusArtifacts` with `chunkMode: 'heading' | 'fixed' | 'sliding'` while preserving deterministic `heading`-mode outputs for existing frozen-corpus benchmarks.
- **Technical Lab Notebook Visual Identity (`docs/index.html`, `docs/styles.css`, `src/demo/i18n.ts`)**: Applied `#F6F8FB` lab-notebook paper, `#1D4ED8` precision cobalt, `#047857` verified emerald, a calibrated graph-paper grid header, and monospaced benchmark metric strips; removed `Seed` / `演示种子` header/footer clutter while maintaining strict EN/ZH bilingual parity.
- **Open-Source Packaging & Documentation**: Added npm `"files"` allowlist to `package.json` (excluding `docs/`, screenshots, and dev artifacts from `npm pack`), `CONTRIBUTING.md`, `SECURITY.md`, `.github/ISSUE_TEMPLATE/{bug-report.yml,framework-adapter.yml,config.yml}`, expanded `docs/PROJECT_STORY.md` (`9,052` chars), and unit tests in `tests/local-ingest.test.ts` (`21/21` passing).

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
