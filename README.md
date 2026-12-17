# static-rag-bench

[中文说明](./README.zh-CN.md) · [Live Playground (EN)](https://liyuk.github.io/static-rag-bench/?lang=en) · [在线演示 (中文)](https://liyuk.github.io/static-rag-bench/?lang=zh) · [Competitive Landscape](./docs/COMPETITIVE_LANDSCAPE.md) · [Project Story](./docs/PROJECT_STORY.md)

**Zero-LLM-judge bilingual retrieval, abstention gate, routing contract, and Cloudflare free-tier benchmark for static-site RAG (`v1.2.0`).**

Most static-site search tools (Pagefind, MiniSearch, FlexSearch) stop at lexical lookup, while Python RAG evaluation frameworks (Ragas, DeepEval) require paid judge LLM calls and know nothing about CJK bigrams, gzipped static index size, or Cloudflare Vectorize's 5M-dimension ceiling. `static-rag-bench` answers one practical question offline before you provision a vector database:

> **Does your static site actually benefit from dense/hybrid RRF retrieval over static BM25, at what cosine abstention cutoff, and inside which `$0` Cloudflare free-tier limits?**

![Live Query Playground comparing Static BM25, Dense Cosine, and Hybrid RRF k=60](./docs/screenshots/hero.webp)

*Also available in full Simplified Chinese via the top-bar `中文 / EN` toggle or [`?lang=zh`](https://liyuk.github.io/static-rag-bench/?lang=zh) ([preview](./docs/screenshots/hero-zh.webp)), featuring a **100% browser-local Bring-Your-Own-Markdown workbench** (drop `.md` / `.mdx` / `.txt` files, test `heading` / `fixed` / `sliding` chunking against Cloudflare Pages' `25 MiB` static-asset ceiling, and restore the 32-article sample corpus in one click) plus a copy-ready **Deploy in 3 Steps** drawer linking [Liyuk/astro-fourfold](https://github.com/Liyuk/astro-fourfold) and [liyuk.com FIELD NOTES](https://liyuk.com).*

---

## Key Capabilities

1. **Framework-Agnostic Bilingual Corpus Ingester & Browser-Local Workbench (`src/corpus/`)**
   - Parses **Astro** YAML, **Hugo** TOML (`+++`) / JSON, **Docusaurus**, **VitePress**, plain Markdown (H1 fallback), and `.txt` notes while excluding `draft: true` and `_template*` files in CLI/CI builds.
   - Bilingual tokenizer combining **CJK overlapping bigrams** (zero external dictionary) + **Porter-light suffix normalization** (protecting acronyms like `rag`, `rrf`, `bm25`, `kv`) + EN/ZH query stop-term filtering.
   - Configurable chunking modes (**`heading`**, **`fixed`**, and **`sliding`**) across `300` / `600` / `1200` char windows with optional representative excerpt caps, pure-TS **SHA-256 `content_hash`** per passage, compact varint+delta `chat-index.json`, per-page `/chat-context/*.json`, `vector-sync-manifest.json`, and exact uncompressed + gzipped footprint measurement against Cloudflare Pages' **`25 MiB`** static-asset ceiling.
   - **Zero-Upload Browser BYO-Markdown**: Drop local `.md`, `.mdx`, or `.txt` files directly in the live playground to build a BM25 + 256d Hybrid RRF index locally in memory, inspect Top-3/Top-5 chunks & scores, and switch back with **Restore Sample Corpus**.
2. **Multi-Strategy Retrievers & Routing Contracts (`src/retrieval/`)**
   - **Static Okapi BM25 + Field Boost** (`title × 5`, `keywords × 2.5`, `description × 2`, `passage × 1`, `min(3, |q|)` overlap floor) with exact `#tag` & short-topic `<= 12`-char bypass.
   - **Pluggable Dense Vector Retriever** with `provider/model@dimensions` fingerprint locking (`OllamaEmbedder`, `WorkersAIEmbedder`, `OpenAICompatibleEmbedder`, `PrecomputedJsonEmbedder`, and built-in zero-network `DeterministicBilingualEmbedder`).
   - **Hybrid RRF (`k=60`)** with configurable **cosine abstention gate** (`0.60` default), **current-page context pinning** (full `/chat-context/*.json` instead of blind top-K truncation), and **SHA-256 stale-hash + 503 outage BM25 fallback**.
3. **Zero-LLM-Judge Benchmark Harness & Cloudflare Budget Simulator (`src/bench/`)**
   - Unified frozen-corpus matrix sweeps (`chunkSize × maxPassagesPerDoc × strategy × abstentionThreshold`) tracking `Hit@1`, `Recall@3`, `Recall@5`, `MRR@5`, `nDCG@5`, deterministic **`Passage Evidence Hit@3`** (`evidenceSubstrings` + `relevantHeadingIds`), **`Out-of-Scope False Retrieval Rate`**, and **`Abstention Precision`**.
   - Explicit `dev` vs locked `holdout` provenance tags (automatically warns if a sweep runs on `dev` without `holdout`).
   - **Cloudflare Free-Tier Budget Simulator**: models Workers `100k` req/day, Workers AI `10k` neurons/day, Vectorize `5M` stored dims & `30M` queried dims/mo vs **Cloudflare AI Search** (`1,000` free semantic queries/mo).
4. **Drop-In Cloudflare Pages Edge Adapter (`adapters/cloudflare-pages/chat.ts`)**
   - Dual-mode handler supporting `$0` static-only BM25 and Vectorize + Workers AI hybrid mode with same-origin locks, bounded 8KB requests, SHA-256 match checks, and out-of-band verified `sources` payloads.

---

## Verified Benchmark Snapshot (`Seed = 20261214`)

Frozen corpus: **32 bilingual articles** (16 `zh-CN` + 16 `en`), **48 labeled eval cases** (`20` dev in-scope, `10` holdout in-scope, `8` out-of-scope traps, `5` current-page, `5` tag/short-topic).

| Chunk | Passages | Gzip KB | Strategy | Gate | Hit@1 | Recall@3 | MRR@5 | Evid Hit@3 | OOS False % | Abstain Prec |
| ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 300 | 487 | 217.4 | `bm25` | — | 33/35 (94.3%) | 100.0% | 0.967 | 86.7% | 50.0% | 100.0% |
| 300 | 487 | 217.4 | `dense` | 0.00 | 33/35 (94.3%) | 97.1% | 0.963 | 56.7% | 100.0% | 0.0% |
| 300 | 487 | 217.4 | `dense` | 0.60 | 34/35 (97.1%) | 100.0% | 0.986 | 56.7% | 0.0% | 100.0% |
| 300 | 487 | 217.4 | `hybrid-rrf` | 0.50 | 35/35 (100.0%) | 100.0% | 1.000 | 90.0% | 12.5% | 100.0% |
| **300** | **487** | **217.4** | **`hybrid-rrf`** | **0.60** | **35/35 (100.0%)** | **100.0%** | **1.000** | **90.0%** | **0.0%** | **100.0%** |
| 600 | 271 | 201.4 | `hybrid-rrf` | 0.60 | 34/35 (97.1%) | 97.1% | 0.971 | 86.7% | 0.0% | 88.9% |
| 1200 | 224 | 196.5 | `hybrid-rrf` | 0.60 | 34/35 (97.1%) | 97.1% | 0.971 | 83.3% | 0.0% | 88.9% |

*Routing Contracts:* `current-page` **6/6 PASS** · `tag-browse` **3/3 PASS** · `short-topic` **2/2 PASS** · `hash-drift-fallback` **2/2 PASS**

![Ablation Matrix and Threshold Trade-off Explorer](./docs/screenshots/ablation-matrix.webp)

![Cloudflare Free-Tier Budget Simulator](./docs/screenshots/budget-estimator.webp)

---

## Quick Start (Node >= 24)

```bash
git clone https://github.com/Liyuk/static-rag-bench.git
cd static-rag-bench
npm ci
npm run check       # tsc --noEmit + node --test (21 tests)
npm run build:demo  # Rebuilds docs/lib + docs/data/ JSON payloads
```

### CLI Commands

```bash
# 1. Ingest Markdown/MDX directory & compute gzip KB + SHA-256 sync manifest
node ./bin/static-rag-bench.mjs ingest --corpus ./src/content --out ./dist/rag --chunk-size 600 --overlap 60

# 2. Evaluate a specific configuration on locked holdout cases
node ./bin/static-rag-bench.mjs eval --split holdout --strategy hybrid-rrf --threshold 0.60 --chunk-size 300

# 3. Sweep full frozen-corpus grid (chunkSize × strategy × abstentionThreshold)
node ./bin/static-rag-bench.mjs compare --chunk-sizes 300,600,1200 --thresholds 0.45,0.55,0.60,0.65,0.70

# 4. Simulate Cloudflare Free-Tier headroom vs Cloudflare AI Search
node ./bin/static-rag-bench.mjs budget --passages 487 --dims 1024 --monthly-new 100 --monthly-queries 10000

# 5. Generate incremental Vectorize upsert/delete plan with fingerprint guard
node ./bin/static-rag-bench.mjs sync-plan --corpus ./src/content --previous ./dist/rag/vector-sync-manifest.json
```

---

## Who Should NOT Use This

- **Pure keyword search on static HTML**: Use **Pagefind** or **MiniSearch** directly.
- **Turnkey managed RAG under 1,000 queries/month on R2**: Use **Cloudflare AI Search**.
- **Enterprise Slack/Zendesk/RBAC connectors or SOC 2 ticketing**: Use **Kapa.ai**, **Inkeep**, or **Intercom Fin**.
- **Paid LLM-as-a-judge answer faithfulness or agent tracing**: Use **Ragas**, **DeepEval**, **TruLens**, or **Promptfoo**.

---

## License

MIT © 2026 [Liyuk](https://github.com/Liyuk)
