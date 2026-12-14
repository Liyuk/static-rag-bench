# Competitive Landscape: `static-rag-bench`

> Adapted from pre-build competitive verification conducted on **2026-12-14** against live GitHub repository metadata and published commercial pricing.

---

## 1. Core Thesis & Non-Goals

Static sites and technical blogs sit awkwardly between pure lexical search and managed enterprise AI SaaS:

1. **Search and an AI assistant solve different reader intents.** Static full-text search (such as Pagefind) serves readers who already know keywords and want `#heading` section jumps. A site RAG assistant serves readers who describe a situation without knowing the author's terminology and need multi-article synthesis with verified source links.
2. **Retrieval failures cannot be fixed at the generation layer.** Handing wrong or topically adjacent passages to a fluent LLM only creates more convincing hallucinations. Retrieval ranking, out-of-scope abstention, and passage evidence coverage must be measured offline before adding generation complexity.
3. **A `$0` hosting constraint tests feasibility, not effectiveness.** Choosing static keyword search over vector or hybrid retrieval without benchmarking both on the exact same frozen corpus and question set mistakes cost discipline for empirical proof.
4. **Heavy indexing offline; deterministic routing and safety online.** Precomputing clean Markdown, varint-compressed inverted postings, per-page `/chat-context/*.json` files, and SHA-256 passage hashes at build time enables tiny `$0` edge deployments—while online routing enforces current-page pinning, tag/short-topic bypasses, stale-hash verification, and automatic BM25 outage fallback.

### Explicit Non-Goals

- **Not a general chatbot or web-search wrapper**: Must abstain when published site evidence is absent rather than answering from parametric model knowledge.
- **Not an enterprise connector suite**: No Slack, Zendesk, Confluence OAuth ingestion, document-level RBAC/ACL filtering, or SOC 2 ticketing workflows.
- **Not a replacement for Pagefind**: Pagefind stays superior for instant keyword lookup and client-side WASM `#heading` sub-results.
- **Not a generic academic embedding leaderboard or LLM-judge pipeline**: Does not chase MTEB/BEIR cross-domain scores or require paid judge LLM calls per grid sweep.

---

## 2. Competitor Comparison Matrix (Verified 2026-12-14)

| Name & URL | License / Pricing | Verified Traction (2026-12) | Core Positioning | Deployment Friction | Privacy / Boundary | AI Integration | Real Strengths | Real Limitations |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Pagefind**<br>https://github.com/Pagefind/pagefind | **MIT** (`$0`) | **5,621 stars** · Rust · active | Low-bandwidth static full-text WASM search | Zero-server CLI post-build step | 100% in-browser; zero external API calls | None natively (pure lexical) | Tiny client bandwidth, `#heading` sub-results, CJK via `Intl.Segmenter`, scales to 10k+ pages | Lexical-only (`no vectors`, `no RRF`), single-pass build, zero RAG abstention benchmarking |
| **Orama**<br>https://github.com/oramasearch/orama | **Apache-2.0** · Cloud `$0.0015`/vCPU-min | **10,636 stars** · TypeScript · active | Embedded JS/TS search & RAG runtime | In-memory JS index (`oramacore` server AGPL-3.0) | Self-hostable in browser/edge or Cloud | BM25, vector, hybrid + Answer Engine (`v3+`) | Native JS/TS runtime across browser, Node, and edge with unified search APIs | Engine/SDK, not a benchmark harness; in-memory vectors balloon RAM; no Cloudflare quota modeling |
| **Algolia DocSearch + Ask AI**<br>https://github.com/algolia/docsearch | **MIT** UI + Commercial SaaS (`$0.50–$1.75`/1k) | **4,398 stars** · TypeScript · active | Hosted instant search + Ask AI / Agent Studio | Hosted crawler + Assistant ID + BYO LLM | Crawled & stored on Algolia servers | Native Ask AI & Agent Studio RAG | Polished UI, fast hosted instant search, free tier for eligible open-source docs | Commercial query metering, black-box weights, vendor lock-in, no local lexical-vs-vector sweeps |
| **Cloudflare AI Search** *(fka AutoRAG)*<br>https://developers.cloudflare.com/ai-search/ | Managed Service (`1k` free semantic/mo; `$0.75`/1k after `2026-11-01`) | GA `2026-10-01` (first-party Cloudflare) | Turnkey managed RAG pipeline on Cloudflare edge | Point at R2 / crawl zone in dashboard | Managed R2 + Vectorize pipeline | Built-in hybrid search, OCR, reranking, MCP | Eliminates custom sync scripts and mutation polling; native edge Workers binding | Only **1,000 free semantic queries/mo** (vs `~28k+` on raw Vectorize), opaque chunking/gates, no offline eval |
| **Ragas**<br>https://github.com/vibrantlabsai/ragas | **Apache-2.0** (Python library) | **16,604 stars** · Python · active | Component-level RAG & agent metrics | Python package (`pip install ragas`) | Local execution sending prompts to judge LLMs | LLM-as-a-judge for Faithfulness & Context Recall | Industry-standard metric separation between retrieval and generation errors | Python stack mismatch for JS/Astro static sites; requires paid judge LLM calls; no CJK/gzip/edge budget checks |
| **Promptfoo**<br>https://github.com/promptfoo/promptfoo | **MIT** (OSS CLI free; Enterprise custom) | **28,354 stars** · TypeScript · active | Declarative CLI/CI eval & red-teaming | Node/TS CLI + YAML matrices | Local-first; calls configured API targets | Evaluates RAG HTTP endpoints & LLM assertions | Native TS/CI regression diffs, prompt matrices, security probes | Black-box API runner: does not build static indexes, sweep chunk sizes, or model Vectorize quotas |
| **Kapa.ai**<br>https://www.kapa.ai/ | Commercial SaaS (14-day trial; quote-only) | Commercial docs AI leader (no OSS core) | Hosted "Ask AI" API & support deflection | SaaS connector ingestion + widget/MCP | Ingested into Kapa multi-tenant cloud | Managed semantic chunking & grounded citations | Multi-source connectors (docs, GitHub, Discord, tickets) and analytics | Quote-gated enterprise pricing unusable for `$0` static sites; closed retrieval tuning |
| **Intercom Fin**<br>https://fin.ai/ | Commercial SaaS (`$0.99`/outcome, `$49`/mo min) | Enterprise support agent (Salesforce `2026-09`) | Autonomous customer service resolution agent | Helpdesk widget & Zendesk/Salesforce sync | Hosted in Intercom/Salesforce cloud | Agentic RAG + procedural support workflows | High ticket deflection and omnichannel SLAs | Per-outcome `$0.99` billing and helpdesk abstraction incompatible with `$0` static blogs |

### Extended Ecosystem Notes (Verified 2026-12-14)

- **Client Lexical Libraries**: `nextapps-de/flexsearch` (`13,824★`, Apache-2.0) and `lucaong/minisearch` (`6,231★`, MIT) excel at pure in-memory keyword matching with zero vector/RRF/eval primitives.
- **Source-Available Docs Agents**: `inkeep/agents` (`1,512★`, Elastic License 2.0) targets heavy Docker/Postgres/Doltgres deployments; `run-llama/LlamaIndexTS` (`3,080★`) is archived as of 2026, leaving TypeScript RAG evaluation underserved.
- **Academic Benchmarks**: `embeddings-benchmark/mteb` (`3,538★`) and `beir-cellar/beir` (`2,342★`) measure generic cross-domain retrieval rather than site-specific pre-deploy chunking, abstention, and edge quotas.

---

## 3. Whitespace & Implemented Differentiators

Across 16+ verified tools, the market splits cleanly between zero-server lexical search engines and Python/SaaS RAG tooling. `static-rag-bench` occupies the unaddressed gap in the middle:

> **Offline, reproducible, `$0`-LLM-judge TypeScript & Web benchmarking to test whether a bilingual static site benefits from dense/hybrid RRF retrieval over static BM25, at what cosine abstention cutoff, and within which Cloudflare free-tier limits.**

All five concrete engineering differentiators built into `static-rag-bench`:

1. **Passage-Level Evidence & Dev/Holdout Provenance**: Fixtures extend article URLs with deterministic `evidenceSubstrings`, `relevantHeadingIds`, `split: "dev" | "holdout"`, and `sourceType`, computing `Passage Evidence Hit@3` with zero LLM judge calls and warning automatically when sweeps run without a locked holdout set.
2. **Unified Frozen-Corpus Matrix Runner + Cost Envelope**: Freezes one corpus snapshot and runs `chunkSize (300/600/1200) × maxPassagesPerDoc × strategy (bm25/dense/hybrid-rrf) × abstentionThreshold (0.40–0.80)`, pairing IR metrics directly with `gzip KB` and Cloudflare Vectorize / Workers AI / Cloudflare AI Search capacity math.
3. **First-Class Routing Contract Suite**: Tests real static-site failure modes (`current-page` deictic context pinning, `#tag` & short-topic `<= 12` char bypasses, and SHA-256 `content_hash` drift + `503` outage fallbacks) alongside global ranking scores.
4. **Interactive Zero-Backend Browser Explorer (`docs/`)**: Runs live bilingual tokenization, BM25, deterministic char-ngram/concept vectors, RRF `k=60`, and Cloudflare budget simulations directly in the browser without provisioning a vector database.
5. **Fingerprint-Locked Pluggable Embedders**: Enforces `provider/model@dimensions` fingerprint hashing across `OllamaEmbedder`, `WorkersAIEmbedder`, `OpenAICompatibleEmbedder`, `PrecomputedJsonEmbedder`, and `DeterministicBilingualEmbedder` so incompatible embeddings never mix silently.

---

## 4. Who Should NOT Use `static-rag-bench`

| If your requirement is… | Do NOT use `static-rag-bench` — choose instead | Why |
| --- | --- | --- |
| **Pure fast keyword search on static HTML** | **Pagefind** (`5,621★`) or **MiniSearch** (`6,231★`) | Pagefind solves static chunked WASM search with `#heading` anchors at zero edge cost. |
| **Zero-maintenance managed RAG under `1,000` semantic queries/mo** | **Cloudflare AI Search** | If your docs live in R2, stay under `1k` semantic queries/mo (or pay `$0.75`/1k), and need OCR/managed sync, managed RAG removes glue code. |
| **Multi-source enterprise support/docs AI (Slack, Zendesk, RBAC, SOC 2)** | **Kapa.ai**, **Inkeep** (`1,512★`), or **Intercom Fin** | Static-site RAG has no OAuth connectors, document-level ACLs, or helpdesk escalation. |
| **LLM-judge answer faithfulness, agent tracing, or security red-teaming** | **Ragas** (`16,604★`), **DeepEval** (`20,232★`), or **Promptfoo** (`28,354★`) | `static-rag-bench` benchmarks retrieval, abstention, routing contracts, and edge budgets—not multi-step tool agents or generation judging. |
| **Cross-domain academic embedding research** | **MTEB** (`3,538★`) or **BEIR** (`2,342★`) | Academic leaderboards test universal generalization rather than your specific corpus pre-flight. |
