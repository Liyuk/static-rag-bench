# static-rag-bench

[中文说明](./README.zh-CN.md) · [Live Playground (EN)](https://liyuk.github.io/static-rag-bench/?lang=en) · [在线演示 (中文)](https://liyuk.github.io/static-rag-bench/?lang=zh) · [Competitive Landscape](./docs/COMPETITIVE_LANDSCAPE.md) · [Project Story](./docs/PROJECT_STORY.md)

**Compare Keyword Search (BM25), Vector Search, and Hybrid + Abstention Cutoff on real bilingual blog posts at `$0/month` hosting (`v1.3.0`).**

Most static-site search tools (Pagefind, MiniSearch, FlexSearch) stop at keyword matching, while Python RAG evaluation frameworks (Ragas, DeepEval) require paid judge LLM calls and ignore CJK bigrams, gzipped index budgets, and Cloudflare Vectorize's 5M-dimension ceiling. `static-rag-bench` lets you test and measure everything offline before provisioning a vector database:

> **Does your blog actually benefit from Vector or Hybrid Search over `$0` static Keyword Search, what refusal cutoff stops AI hallucinations on off-topic questions, and will your traffic stay inside Cloudflare's `$0` free tier?**

![Live Search Demo comparing Keyword Search, Vector Search, and Hybrid + Abstention Cutoff on real blog posts](./docs/screenshots/hero.webp)

*Available in English and Simplified Chinese via the top-bar `中文 / EN` toggle or [`?lang=zh`](https://liyuk.github.io/static-rag-bench/?lang=zh) ([preview](./docs/screenshots/hero-zh.webp)). Built on **26 real published bilingual essays (52 posts)** from [liyuk.com](https://liyuk.com), with **6 one-click everyday & tech example queries** (gifting pitfalls, anonymous blog comments, career checklists, VLESS + Reality, out-of-scope refusal shield, and short makeup queries), plus a **100% browser-local Bring-Your-Own-Markdown workbench**.*

---

## Key Capabilities

1. **Real Bilingual Corpus + Browser-Local BYO-Markdown Workbench (`src/corpus/`, `fixtures/real-corpus/`)**
   - Parses **Astro** YAML, **Hugo** TOML (`+++`) / JSON, **Docusaurus**, **VitePress**, plain Markdown, and `.txt` notes while excluding `draft: true` and `_template*` files in CLI/CI builds.
   - Bilingual tokenizer combining **CJK overlapping bigrams** (zero external dictionary) + **Porter-light suffix normalization** (protecting acronyms like `rag`, `rrf`, `bm25`, `kv`, and filtering contraction noise) + EN/ZH query stop-term filtering.
   - Supports **`heading`**, **`fixed`**, and **`sliding`** chunking across `300` / `600` / `1200` char windows, pure-TS **SHA-256 `content_hash`** per passage, compact varint+delta `chat-index.json`, per-page `/chat-context/*.json`, `vector-sync-manifest.json`, and exact gzipped size checks against Cloudflare Pages' **`25 MiB`** static-asset limit.
   - **Zero-Upload Browser BYO-Markdown**: Drop local `.md`, `.mdx`, or `.txt` files directly into the live demo to build a BM25 + 256d Hybrid RRF index locally in memory and compare Top-3/Top-5 results with one-click restore.
2. **Multi-Strategy Retrievers & Safety Guardrails (`src/retrieval/`)**
   - **Keyword Search (Static Okapi BM25 + Field Boost)** (`title × 5`, `keywords × 2.5`, `description × 2`, `passage × 1`, `min(3, |q|)` overlap floor) with exact `#tag` & short-topic `<= 12`-char shortcut.
   - **Pluggable Vector Search** with `provider/model@dimensions` fingerprint locking (`OllamaEmbedder`, `WorkersAIEmbedder`, `OpenAICompatibleEmbedder`, `PrecomputedJsonEmbedder`, and zero-network `DeterministicBilingualEmbedder`).
   - **Hybrid + Abstention Cutoff (`RRF k=60`)** with configurable **refusal threshold** (`0.60` default, rendering a clear Abstention Shield when out-of-scope), **current-page context pinning** (full `/chat-context/*.json`), and **SHA-256 stale-hash + 503 outage BM25 fallback**.
3. **Zero-LLM-Judge Benchmark Matrix & Cloudflare `$0` Budget Calculator (`src/bench/`)**
   - Frozen-corpus grid sweeps (`chunkSize × maxPassagesPerDoc × strategy × abstentionThreshold`) tracking `Hit@1`, `Recall@3`, `Recall@5`, `MRR@5`, `nDCG@5`, deterministic **`Passage Evidence Hit@3`** (`evidenceSubstrings` + `relevantHeadingIds`), **`Off-Topic Leak %`**, and **`Safe Refusal %`**.
   - **Cloudflare Free-Tier Calculator**: models Workers `100k` req/day, Workers AI `10k` neurons/day, Vectorize `5M` stored dims & `30M` queried dims/mo vs **Cloudflare AI Search** (`1,000` free semantic queries/mo).
4. **Drop-In Cloudflare Pages Edge Adapter (`adapters/cloudflare-pages/chat.ts`)**
   - Dual-mode handler supporting `$0` static-only BM25 and Vectorize + Workers AI hybrid mode with same-origin locks, bounded 8KB requests, SHA-256 match checks, and out-of-band verified `sources` payloads.

---

## Real-Corpus Benchmark Snapshot (`Seed = 20261217`)

Frozen corpus: **26 real published bilingual essays (52 posts: 26 `zh-CN` + 26 `en`)**, **48 real reader eval cases** (`20` dev in-scope, `10` holdout in-scope, `8` out-of-scope traps, `5` current-page, `5` tag/short-topic).

| Chunk | Chunks | Gzip KB | Method | Cutoff | Top-1 Hit | Recall@3 | MRR@5 | Right Paragraph@3 | Off-Topic Leak % | Safe Refusal % |
| ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 300 | 4,224 | 1,215.6 | `bm25` | — | 34/35 (97.1%) | 97.1% | 0.971 | 100.0% | 37.5% | 83.3% |
| 300 | 4,224 | 1,215.6 | `dense` | 0.45 | 35/35 (100.0%) | 100.0% | 1.000 | 46.7% | 12.5% | 100.0% |
| 300 | 4,224 | 1,215.6 | `dense` | 0.60 | 35/35 (100.0%) | 100.0% | 1.000 | 46.7% | 0.0% | 100.0% |
| 300 | 4,224 | 1,215.6 | `hybrid-rrf` | 0.55 | 35/35 (100.0%) | 100.0% | 1.000 | 100.0% | 12.5% | 100.0% |
| **300** | **4,224** | **1,215.6** | **`hybrid-rrf`** | **0.60** | **35/35 (100.0%)** | **100.0%** | **1.000** | **100.0%** | **0.0%** | **100.0%** |
| 600 | 1,904 | 1,052.6 | `hybrid-rrf` | 0.60 | 33/35 (94.3%) | 97.1% | 0.957 | 96.7% | 0.0% | 88.9% |
| 1200 | 1,095 | 979.4 | `hybrid-rrf` | 0.60 | 33/35 (94.3%) | 97.1% | 0.957 | 93.3% | 0.0% | 88.9% |

*Routing Contracts:* `current-page` **6/6 PASS** · `tag-browse` **3/3 PASS** · `short-topic` **2/2 PASS** · `hash-drift-fallback` **2/2 PASS**

![Chunk & Recall Matrix Explorer](./docs/screenshots/ablation-matrix.webp)

![Cloudflare $0 Budget Calculator](./docs/screenshots/budget-estimator.webp)

---

## Quick Start (Node >= 24)

```bash
git clone https://github.com/Liyuk/static-rag-bench.git
cd static-rag-bench
npm ci
npm run check       # tsc --noEmit + node --test (24 tests)
npm run build:demo  # Rebuilds docs/lib + docs/data/ real-corpus JSON payloads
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
node ./bin/static-rag-bench.mjs budget --passages 4224 --dims 1024 --monthly-new 100 --monthly-queries 10000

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
