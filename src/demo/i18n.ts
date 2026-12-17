import type {
  CloudflareBudgetReport,
  ContractCheckResult,
  EvalCaseKind,
  EvalCaseSourceType,
  EvalCaseSplit,
  Locale,
  RetrievalStrategy,
  RoutingDecision,
} from '../types.ts';

export type UiLang = 'en' | 'zh';

export function resolveUiLang(search: string): UiLang {
  const params = new URLSearchParams(search);
  const raw = (params.get('lang') ?? '').trim().toLowerCase();
  if (raw === 'zh' || raw === 'zh-cn' || raw === 'zh_cn') {
    return 'zh';
  }
  return 'en';
}

export interface AdoptStepCopy {
  stepNumber: number;
  title: string;
  description: string;
  code: string;
}

export interface UiDictionary {
  meta: {
    htmlLang: string;
    title: string;
    description: string;
  };
  header: {
    version: string;
    subtitle: string;
    adoptBtn: string;
    githubRepo: string;
    landscape: string;
    projectStory: string;
    langAriaLabel: string;
  };
  kpis: {
    ariaLabel: string;
    corpusLabel: string;
    corpusValue: (p300: number, p600: number) => string;
    corpusSub: (gzipKb: string, pctGrow: string) => string;
    hybridLabel: string;
    hybridValue: (hit1Pct: string) => string;
    hybridSub: (evidPct: string, mrr: string) => string;
    abstainLabel: string;
    abstainValue: (precPct: string) => string;
    abstainSub: (oosPct: string, bm25OosPct: string) => string;
    cfLabel: string;
    cfValue: (queriesMo: string) => string;
    cfSub: (multiplier: number) => string;
  };
  tabs: {
    ariaLabel: string;
    playground: string;
    matrix: string;
    budget: string;
    contracts: string;
  };
  playground: {
    presetLabel: string;
    presetCustomDesc: string;
    presetCustomCorpusLabel: string;
    presetCustomCorpusDesc: (fileCount: number, chunkMode: string, chunkSize: number) => string;
    presetMeta: (
      split: EvalCaseSplit,
      kind: EvalCaseKind,
      sourceType: EvalCaseSourceType,
      locale: Locale,
    ) => string;
    presetGroups: Record<
      'in-scope-dev' | 'in-scope-holdout' | 'out-of-scope' | 'current-page' | 'tag-short',
      string
    >;
    queryLabel: string;
    queryPlaceholder: string;
    runBtn: string;
    localeLabel: string;
    localeAuto: string;
    localeEn: string;
    localeZh: string;
    chunkModeLabel: string;
    chunkModes: Record<'heading' | 'fixed' | 'sliding', string>;
    chunkLabel: string;
    chunkOption: (size: number, passages: number) => string;
    topKLabel: string;
    topKOption: (k: number) => string;
    thresholdLabel: string;
    currentPathLabel: string;
    currentPathNone: string;
    tagBypassLabel: string;
    pinningLabel: string;
    loadingCorpus: string;
    telemetryLocale: string;
    telemetryTokens: string;
    telemetryDeictic: string;
    telemetryBestCosine: string;
    msUnit: string;
    localeTag: (locale: Locale) => string;
    decisions: Record<RoutingDecision, string>;
    strategies: {
      bm25Title: string;
      bm25Sub: string;
      denseTitle: string;
      denseSubPrefix: string;
      hybridTitle: string;
      hybridSub: string;
    };
    abstainedBadge: string;
    abstainedTitle: (decisionLabel: string) => string;
    abstainedDenseReason: (bestScore: string, threshold: string) => string;
    abstainedBm25Reason: string;
    hitCountBadge: (count: number, decision: RoutingDecision) => string;
    matchReasons: Record<string, string>;
    scoreLabels: {
      bm25: string;
      cos: string;
      rrf: string;
      score: string;
    };
    byo: {
      badge: string;
      title: string;
      dropPrompt: string;
      browseBtn: string;
      restoreBtn: string;
      sampleStatus: string;
      customStatus: (fileCount: number, docCount: number, passageCount: number) => string;
      sampleChunkModeHint: string;
      sizeRawLabel: string;
      sizeGzipLabel: string;
      sizeGzipEstSuffix: string;
      sizeGzipExactSuffix: string;
      cfCeilingLabel: string;
      cfCeilingPass: string;
      cfCeilingOver: string;
      errorNoSupported: string;
      errorNoPassages: string;
      skippedNote: (count: number) => string;
      moreFilesNote: (count: number) => string;
    };
    footnote: string;
  };
  matrix: {
    splitLabel: string;
    splitAll: string;
    splitHoldout: string;
    splitDev: string;
    chunkLabel: string;
    chunkAll: string;
    chunkOption: (size: number, passages: number) => string;
    snapshotBadge: string;
    provenanceWarning: string;
    thresholdChartTitle: string;
    thresholdChartAria: string;
    legendHybridHit: string;
    legendDenseEvid: string;
    legendOosFalse: string;
    chunkChartTitle: string;
    chunkChartAria: string;
    legendPassages: string;
    legendGzip: string;
    chunkUnit: string;
    tableHeaders: {
      chunk: string;
      passages: string;
      gzip: string;
      strategy: string;
      gate: string;
      hit1: string;
      recall3: string;
      mrr5: string;
      ndcg5: string;
      evid3: string;
      oosFalse: string;
      abstainPrec: string;
    };
    strategyNames: Record<RetrievalStrategy, string>;
    footnote: string;
  };
  budget: {
    paramsTitle: string;
    presetDemo: string;
    presetLiyuk: string;
    presetFull: string;
    passagesLabel: string;
    dimsLabel: string;
    dimOptions: Record<384 | 768 | 1024 | 1536, string>;
    monthlyNewLabel: string;
    monthlyQueriesLabel: string;
    neuronsLabel: string;
    gaugesTitle: string;
    gaugeStoredTitle: string;
    gaugeStoredMeta: (projected: string, mib: number) => string;
    gaugeQueriedTitle: string;
    gaugeQueriedMeta: (used: string, maxMo: string) => string;
    gaugeNeuronsTitle: string;
    gaugeNeuronsMeta: (daily: number, maxMo: string) => string;
    gaugeWorkersTitle: string;
    gaugeWorkersMeta: (daily: string) => string;
    bannerFits: string;
    bannerExceeds: string;
    bannerMaxCap: (maxQueries: string, multiplier: number) => string;
    bannerBottleneck: (factor: string) => string;
    bannerBill: (customUsd: string, aiUsd: string) => string;
    limitingFactors: Record<CloudflareBudgetReport['limitingFactor'], string>;
    breakEvenTitle: string;
    breakEvenAria: string;
    legendCustom: string;
    legendAiSearch: string;
    dimTableTitle: string;
    dimTableHeaders: {
      dims: string;
      stored: string;
      capPct: string;
      maxQ: string;
      vsAi: string;
    };
    dimValue: (dims: number) => string;
    footnote: string;
  };
  contracts: {
    title: string;
    subtitle: string;
    rerunBtn: string;
    statusPass: string;
    statusFail: string;
    names: Record<ContractCheckResult['name'], string>;
    detailCurrentPagePass: (id: string, decision: string, url: string) => string;
    detailCurrentPageFail: (id: string, decision: string, url: string) => string;
    detailInvalidPathPass: string;
    detailInvalidPathFail: string;
    detailTagPass: (id: string, query: string, decision: string) => string;
    detailTagFail: (id: string, query: string, decision: string) => string;
    detailShortPass: (id: string, query: string, decision: string) => string;
    detailShortFail: (id: string, query: string, decision: string) => string;
    detailDriftPass: (droppedCount: number) => string;
    detailDriftFail: (droppedCount: number) => string;
    detailOutagePass: (url: string) => string;
    detailOutageFail: string;
    footnote: string;
  };
  adoptDrawer: {
    title: string;
    subtitle: string;
    closeAria: string;
    copyBtn: string;
    copiedBtn: string;
    steps: [AdoptStepCopy, AdoptStepCopy, AdoptStepCopy];
    linksHeading: string;
    linkAstroFourfoldTitle: string;
    linkAstroFourfoldDesc: string;
    linkFieldNotesTitle: string;
    linkFieldNotesDesc: string;
    linkAdapterTitle: string;
    linkAdapterDesc: string;
  };
  footer: {
    seedNote: string;
    repoLink: string;
    astroLink: string;
    fieldNotesLink: string;
  };
}

export const UI_COPY: Record<UiLang, UiDictionary> = {
  en: {
    meta: {
      htmlLang: 'en',
      title: 'static-rag-bench — Bilingual Static-Site RAG & Edge Budget Explorer',
      description:
        'Zero-LLM-judge benchmark comparing Static BM25, Dense Vectors, and Hybrid RRF (k=60) with cosine abstention gates, routing contracts, and Cloudflare free-tier math.',
    },
    header: {
      version: 'v1.2.0',
      subtitle:
        'Offline, zero-LLM-judge retrieval ablation, abstention gate, routing contract, and Cloudflare free-tier lab.',
      adoptBtn: 'Deploy in 3 Steps',
      githubRepo: 'GitHub Repo',
      landscape: 'Landscape',
      projectStory: 'Project Story',
      langAriaLabel: 'Switch UI language between Chinese and English',
    },
    kpis: {
      ariaLabel: 'Frozen benchmark highlights',
      corpusLabel: 'Frozen Corpus (300c / 600c)',
      corpusValue: (p300, p600) => `${p300} / ${p600} passages`,
      corpusSub: (gzipKb, pctGrow) => `${gzipKb} KB gzip (+${pctGrow}% vs 1200c)`,
      hybridLabel: 'Hybrid RRF (k=60 @ 0.60)',
      hybridValue: (hit1Pct) => `${hit1Pct}% Hit@1`,
      hybridSub: (evidPct, mrr) => `${evidPct}% Evid Hit@3 · MRR ${mrr}`,
      abstainLabel: 'Abstention Precision (0.60)',
      abstainValue: (precPct) => `${precPct}% Precision`,
      abstainSub: (oosPct, bm25OosPct) => `${oosPct}% OOS False (vs BM25 ${bm25OosPct}%)`,
      cfLabel: 'CF Free Vectorize (1024d)',
      cfValue: (queriesMo) => `${queriesMo} queries/mo`,
      cfSub: (multiplier) => `${multiplier}× Cloudflare AI Search free cap (1k/mo)`,
    },
    tabs: {
      ariaLabel: 'Benchmark explorer views',
      playground: '1. Live Query Playground',
      matrix: '2. Ablation Matrix',
      budget: '3. CF Budget Simulator',
      contracts: '4. Routing Contracts',
    },
    playground: {
      presetLabel: 'Eval Preset (48 Labeled Cases)',
      presetCustomDesc:
        'Custom live query · comparing Static BM25, 256d Dense Cosine, and Hybrid RRF (k=60) in browser',
      presetCustomCorpusLabel: 'Local BYO Corpus Active (type any live query →)',
      presetCustomCorpusDesc: (fileCount, chunkMode, chunkSize) =>
        `Browser-local index · ${fileCount} files · ${chunkMode} chunking @ ${chunkSize} chars · zero upload`,
      presetMeta: (split, kind, sourceType, locale) => {
        const splitText = split === 'dev' ? 'Dev Split' : 'Locked Holdout';
        const kindMap: Record<EvalCaseKind, string> = {
          'in-scope': 'In-Scope Answerable',
          'out-of-scope': 'Out-of-Scope Trap',
          'current-page': 'Current-Page Deictic',
          'tag-browse': 'Exact #Tag Lookup',
          'short-topic': 'Short-Topic ≤12c',
        };
        const sourceMap: Record<EvalCaseSourceType, string> = {
          manual: 'Manual Query',
          'community-paraphrase': 'Paraphrased Query',
          'llm-synthetic': 'Synthetic Query',
        };
        return `${splitText} · ${kindMap[kind]} · ${sourceMap[sourceType]} (${locale})`;
      },
      presetGroups: {
        'in-scope-dev': 'In-Scope (Dev)',
        'in-scope-holdout': 'In-Scope (Locked Holdout)',
        'out-of-scope': 'Out-of-Scope Abstention Traps',
        'current-page': 'Current-Page Pinning',
        'tag-short': 'Tag-Browse & Short-Topic ≤12c',
      },
      queryLabel: 'Live Bilingual Query (EN / 中文)',
      queryPlaceholder: 'Type any English or Chinese query, #tag, or deictic question...',
      runBtn: 'Run Comparison',
      localeLabel: 'Locale',
      localeAuto: 'Auto-detect',
      localeEn: 'English (en)',
      localeZh: '中文 (zh-CN)',
      chunkModeLabel: 'Chunking',
      chunkModes: {
        heading: 'Heading-aware',
        fixed: 'Fixed window',
        sliding: 'Sliding window',
      },
      chunkLabel: 'Chunk Size',
      chunkOption: (size, passages) => `${size} chars (${passages} passages)`,
      topKLabel: 'Top-K',
      topKOption: (k) => `Top ${k}`,
      thresholdLabel: 'Abstention Gate',
      currentPathLabel: 'Current Path',
      currentPathNone: 'None (Sitewide)',
      tagBypassLabel: 'Tag / ≤12c Bypass',
      pinningLabel: 'Current-Page Pinning',
      loadingCorpus: 'Loading corpus...',
      telemetryLocale: 'Locale:',
      telemetryTokens: 'Stems/Bigrams:',
      telemetryDeictic: '(deictic / context mode)',
      telemetryBestCosine: 'Best Cosine:',
      msUnit: 'ms',
      localeTag: (locale) => locale,
      decisions: {
        'standard-retrieval': 'standard-retrieval',
        'current-page-pinning': 'current-page-pinning',
        'tag-browse-bypass': 'tag-browse-bypass',
        'short-topic-bypass': 'short-topic-bypass',
        'stale-hash-fallback': 'stale-hash-fallback',
        'vector-outage-fallback': 'vector-outage-fallback',
        abstained: 'abstained',
      },
      strategies: {
        bm25Title: 'Static BM25 + Field Boost',
        bm25Sub: 'Varint inverted index · Okapi k1=1.2, b=0.75',
        denseTitle: 'Dense Vector Cosine',
        denseSubPrefix: '256d deterministic bilingual · Gate ≥ ',
        hybridTitle: 'Hybrid RRF (k=60)',
        hybridSub: '1/(60+rank) fusion + Gate & Bypass Contracts',
      },
      abstainedBadge: 'ABSTAINED · 0 hits',
      abstainedTitle: (decisionLabel) => `Abstention Gate Triggered (${decisionLabel})`,
      abstainedDenseReason: (bestScore, threshold) =>
        `Best dense cosine ${bestScore} fell below abstention gate ${threshold}. Returning empty sources blocks LLM hallucination.`,
      abstainedBm25Reason: 'Fewer than min(3, queryTerms) lexical terms matched in inverted index.',
      hitCountBadge: (count, decision) => {
        const hitLabel = count === 1 ? '1 hit' : `${count} hits`;
        const shortReason = decision === 'standard-retrieval' ? 'ranked' : decision;
        return `${hitLabel} · ${shortReason}`;
      },
      matchReasons: {
        'bm25-field+passage': 'bm25-field+passage',
        'dense-cosine': 'dense-cosine',
        'rrf-hybrid': 'rrf-hybrid',
        'rrf-bm25-only': 'rrf-bm25-only',
        'rrf-dense-only': 'rrf-dense-only',
        'current-page-pinning': 'current-page-pinning',
        'tag-browse-bypass': 'tag-browse-bypass',
        'short-topic-bypass': 'short-topic-bypass',
      },
      scoreLabels: {
        bm25: 'BM25',
        cos: 'Cos',
        rrf: 'RRF',
        score: 'Score',
      },
      byo: {
        badge: '100% Browser-Local · Zero Upload',
        title: 'Bring Your Own Markdown Corpus',
        dropPrompt: 'Drop .md, .mdx, or .txt files here to benchmark locally in-browser',
        browseBtn: 'Select Local Files',
        restoreBtn: 'Restore Sample Corpus',
        sampleStatus: 'Sample Benchmark · 32 bilingual articles active',
        customStatus: (fileCount, docCount, passageCount) =>
          `Local Corpus · ${fileCount} files (${docCount} docs · ${passageCount} passages)`,
        sampleChunkModeHint:
          'Frozen sample uses heading-aware snapshots; drop local .md/.mdx/.txt files to switch fixed / heading / sliding live.',
        sizeRawLabel: 'Uncompressed Index',
        sizeGzipLabel: 'Gzipped Index',
        sizeGzipEstSuffix: ' (est.)',
        sizeGzipExactSuffix: ' (gzip)',
        cfCeilingLabel: 'CF Pages 25 MiB Ceiling',
        cfCeilingPass: 'WITHIN 25 MiB',
        cfCeilingOver: 'EXCEEDS 25 MiB',
        errorNoSupported: 'No readable .md, .mdx, or .txt files were found in your selection.',
        errorNoPassages: 'Selected files produced 0 indexable passages.',
        skippedNote: (count) => `Skipped ${count} unsupported or empty file(s).`,
        moreFilesNote: (count) => `+${count} more`,
      },
      footnote:
        'Methodology: Runs the exact compiled TypeScript tokenizer, varint BM25 decoder, and 256d deterministic bilingual embedder in-browser. Re-calibrate the cosine threshold when deploying @cf/baai/bge-m3 in production.',
    },
    matrix: {
      splitLabel: 'Eval Split',
      splitAll: 'All (48 cases: Dev + Holdout)',
      splitHoldout: 'Locked Holdout Only',
      splitDev: 'Dev Split Only',
      chunkLabel: 'Chunk Filter',
      chunkAll: 'All Chunk Sizes (300 / 600 / 1200)',
      chunkOption: (size, passages) => `${size} chars (${passages} passages)`,
      snapshotBadge: 'Zero LLM Judge · Deterministic Snapshot',
      provenanceWarning:
        'Provenance Warning: Threshold sweep evaluated on dev split without locked holdout verification. Do not extrapolate generalization from dev alone.',
      thresholdChartTitle: 'Abstention Threshold Curve (300c Chunk Snapshot)',
      thresholdChartAria: 'Abstention threshold trade-off chart',
      legendHybridHit: 'Hybrid RRF Hit@1 %',
      legendDenseEvid: 'Dense Evid Hit@3 %',
      legendOosFalse: 'OOS False Retrieval %',
      chunkChartTitle: 'Passages vs Gzipped Inverted JSON (Chunk Sweep)',
      chunkChartAria: 'Chunk size vs gzip footprint chart',
      legendPassages: 'Passages Count',
      legendGzip: 'Gzip Index KB',
      chunkUnit: 'c',
      tableHeaders: {
        chunk: 'Chunk',
        passages: 'Passages',
        gzip: 'Gzip KB',
        strategy: 'Strategy',
        gate: 'Gate',
        hit1: 'Hit@1',
        recall3: 'Recall@3',
        mrr5: 'MRR@5',
        ndcg5: 'nDCG@5',
        evid3: 'Evid Hit@3',
        oosFalse: 'OOS False %',
        abstainPrec: 'Abstain Prec',
      },
      strategyNames: {
        bm25: 'bm25',
        dense: 'dense',
        'hybrid-rrf': 'hybrid-rrf',
      },
      footnote:
        'Note: Passage Evidence Hit@3 checks deterministic evidenceSubstrings & relevantHeadingIds in the top-3 returned chunks without calling any paid judge LLM. Highlighted row marks the 300c Hybrid RRF @ 0.60 sweet spot.',
    },
    budget: {
      paramsTitle: 'Workload Parameters',
      presetDemo: 'Demo 300c (487)',
      presetLiyuk: 'Liyuk Blog (795)',
      presetFull: 'Full Corpus (3,187)',
      passagesLabel: 'Indexed Passages',
      dimsLabel: 'Embedding Dimensions',
      dimOptions: {
        384: '384 dims (bge-small)',
        768: '768 dims (bge-base)',
        1024: '1024 dims (Workers AI @cf/baai/bge-m3)',
        1536: '1536 dims (OpenAI text-embedding-3-small)',
      },
      monthlyNewLabel: 'Monthly New / Edited Passages',
      monthlyQueriesLabel: 'Expected Monthly Queries',
      neuronsLabel: 'Workers AI Neurons / Query',
      gaugesTitle: 'Cloudflare Free-Tier Ceiling Gauges',
      gaugeStoredTitle: 'Vectorize Stored Dims',
      gaugeStoredMeta: (projected, mib) => `${projected} / 5,000,000 (${mib} MiB float32)`,
      gaugeQueriedTitle: 'Vectorize Queried Dims / mo',
      gaugeQueriedMeta: (used, maxMo) => `${used} / 30,000,000 (Max ${maxMo} q/mo)`,
      gaugeNeuronsTitle: 'Workers AI Neurons / day',
      gaugeNeuronsMeta: (daily, maxMo) => `${daily} / 10,000 neurons/day (Max ${maxMo} q/mo)`,
      gaugeWorkersTitle: 'Workers Requests / day',
      gaugeWorkersMeta: (daily) => `${daily} / 100,000 req/day`,
      bannerFits: 'Fits inside $0 Cloudflare Free Tier',
      bannerExceeds: 'Exceeds Free Tier',
      bannerMaxCap: (maxQueries, multiplier) =>
        `Max Free Capacity: <strong>${maxQueries} q/mo</strong> (${multiplier}× AI Search 1k free cap)`,
      bannerBottleneck: (factor) => `Bottleneck: <code>${factor}</code>`,
      bannerBill: (customUsd, aiUsd) =>
        `Estimated Monthly Bill: <strong>Custom $${customUsd}</strong> vs <strong>AI Search $${aiUsd}</strong>`,
      limitingFactors: {
        'vectorize-storage': 'vectorize-storage',
        'vectorize-queried-dims': 'vectorize-queried-dims',
        'workers-ai-neurons': 'workers-ai-neurons',
        'workers-requests': 'workers-requests',
      },
      breakEvenTitle: 'Monthly Cost Break-Even: Custom Vectorize vs Cloudflare AI Search',
      breakEvenAria: 'Monthly cost break-even chart',
      legendCustom: 'Custom Vectorize + Static Fallback ($0 within free caps)',
      legendAiSearch: 'Cloudflare AI Search ($0 up to 1k/mo, $0.75/1k after)',
      dimTableTitle: 'Dimension Capacity Table (at Current Passage Count)',
      dimTableHeaders: {
        dims: 'Dims',
        stored: 'Stored Dims',
        capPct: '5M Cap %',
        maxQ: 'Max Free Q/mo',
        vsAi: 'vs AI Search',
      },
      dimValue: (dims) => `${dims}d`,
      footnote:
        'Pricing baseline: Cloudflare Workers Free (100k req/day), Workers AI (10k neurons/day), Vectorize Free (5M stored dims, 30M queried dims/mo), vs Cloudflare AI Search (1,000 free semantic queries/mo, $0.75 per 1k after).',
    },
    contracts: {
      title: 'Deterministic Static-Site Routing Contract Suite',
      subtitle:
        'Verifies current-page pinning, tag ≤12c bypasses, and zero stale-passage leakage under hash drift or 503 outages.',
      rerunBtn: 'Re-Run All Contracts Live',
      statusPass: 'PASS',
      statusFail: 'FAIL',
      names: {
        'current-page': 'current-page',
        'tag-browse': 'tag-browse',
        'short-topic': 'short-topic',
        'hash-drift-fallback': 'hash-drift-fallback',
      },
      detailCurrentPagePass: (id, decision, url) => `PASS [${id}]: ${decision} -> ${url}`,
      detailCurrentPageFail: (id, decision, url) => `FAIL [${id}]: ${decision} -> ${url}`,
      detailInvalidPathPass: 'PASS [invalid-path]: abstained cleanly without cross-site leakage',
      detailInvalidPathFail: 'FAIL [invalid-path]: leaked global results on missing path',
      detailTagPass: (id, query, decision) => `PASS [${id}]: "${query}" -> ${decision}`,
      detailTagFail: (id, query, decision) => `FAIL [${id}]: "${query}" -> ${decision}`,
      detailShortPass: (id, query, decision) => `PASS [${id}]: "${query}" -> ${decision}`,
      detailShortFail: (id, query, decision) => `FAIL [${id}]: "${query}" -> ${decision}`,
      detailDriftPass: (droppedCount) =>
        `PASS [stale-hash]: dropped ${droppedCount} stale hits, 0 leaked -> BM25 fallback`,
      detailDriftFail: (droppedCount) =>
        `FAIL [stale-hash]: dropped ${droppedCount} stale hits without clean BM25 fallback`,
      detailOutagePass: (url) => `PASS [vector-503]: fallback preserved ${url}`,
      detailOutageFail: 'FAIL [vector-503]: outage fallback did not preserve relevant sources',
      footnote:
        'Contract guarantee: Routing invariants run independently of global top-K ranking so deictic page questions, #tags, and 503 outages never silently degrade.',
    },
    adoptDrawer: {
      title: 'Deploy to Astro / VitePress / Docs in 3 Steps',
      subtitle:
        'Add zero-LLM-judge retrieval gating and a $0 Cloudflare Pages edge endpoint to any static site without changing your content workflow.',
      closeAria: 'Close 3-step adoption guide',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      steps: [
        {
          stepNumber: 1,
          title: 'Step 1 · Ingest Markdown & Measure Gzip Footprint',
          description:
            'Parse Astro, VitePress, Docusaurus, or Hugo posts into varint chat-index.json, /chat-context/*.json, and SHA-256 vector-sync-manifest.json.',
          code: `npx static-rag-bench ingest \\
  --corpus ./src/content \\
  --out ./dist/rag \\
  --chunk-size 600 --overlap 60`,
        },
        {
          stepNumber: 2,
          title: 'Step 2 · Run eval as a Pre-Deploy CI Gate',
          description:
            'Verify Hit@1, Passage Evidence Hit@3, and 0.60 abstention precision on your locked holdout split before publishing.',
          code: `npx static-rag-bench eval \\
  --corpus ./src/content \\
  --cases ./tests/eval-cases.json \\
  --split holdout --strategy hybrid-rrf --threshold 0.60`,
        },
        {
          stepNumber: 3,
          title: 'Step 3 · Mount adapters/cloudflare-pages/chat.ts',
          description:
            'Serve $0 static BM25 immediately, or bind Workers AI + Vectorize for hash-verified Hybrid RRF with automatic 503 fallback.',
          code: `// functions/api/chat.ts
export { onRequest } from 'static-rag-bench/adapter/cloudflare-pages';`,
        },
      ],
      linksHeading: 'Production Reference & Field Notes',
      linkAstroFourfoldTitle: 'Liyuk/astro-fourfold',
      linkAstroFourfoldDesc: 'Bilingual Astro template & architecture companion repository',
      linkFieldNotesTitle: 'liyuk.com · FIELD NOTES',
      linkFieldNotesDesc: 'Engineering essays on bilingual static-site search, RRF, and edge budgets',
      linkAdapterTitle: 'adapters/cloudflare-pages/chat.ts',
      linkAdapterDesc: 'Inspect the drop-in Cloudflare Pages edge handler source',
    },
    footer: {
      seedNote: 'static-rag-bench v1.2.0 · Zero-Judge Retrieval & Edge Budget Lab · MIT License',
      repoLink: 'Liyuk/static-rag-bench',
      astroLink: 'Liyuk/astro-fourfold',
      fieldNotesLink: 'liyuk.com FIELD NOTES',
    },
  },
  zh: {
    meta: {
      htmlLang: 'zh-CN',
      title: 'static-rag-bench — 双语静态站 RAG 检索与边缘配额实验室',
      description:
        '零大模型裁判离线评测套件：并排对比静态 BM25、稠密向量与混合 RRF (k=60)，验证余弦拒答门槛、路由契约与 Cloudflare 免费额度上限。',
    },
    header: {
      version: 'v1.2.0',
      subtitle:
        '离线、零大模型裁判的检索消融、拒答门槛、路由契约与 Cloudflare 免费额度交互实验室。',
      adoptBtn: '3 步快速接入',
      githubRepo: 'GitHub 仓库',
      landscape: '竞品对比',
      projectStory: '项目故事',
      langAriaLabel: '切换中英文界面语言',
    },
    kpis: {
      ariaLabel: '冻结语料基线核心指标',
      corpusLabel: '冻结语料（300字 / 600字）',
      corpusValue: (p300, p600) => `${p300} / ${p600} 片段`,
      corpusSub: (gzipKb, pctGrow) => `${gzipKb} KB gzip（较 1200 字 +${pctGrow}%）`,
      hybridLabel: '混合 RRF（k=60 @ 0.60）',
      hybridValue: (hit1Pct) => `${hit1Pct}% 首位命中`,
      hybridSub: (evidPct, mrr) => `${evidPct}% 段落证据@3 · MRR ${mrr}`,
      abstainLabel: '拒答精确度（门槛 0.60）',
      abstainValue: (precPct) => `${precPct}% 精确度`,
      abstainSub: (oosPct, bm25OosPct) => `${oosPct}% 无答案误召回（BM25 为 ${bm25OosPct}%）`,
      cfLabel: 'CF 免费 Vectorize（1024 维）',
      cfValue: (queriesMo) => `${queriesMo} 次/月`,
      cfSub: (multiplier) => `Cloudflare AI Search 免费额度的 ${multiplier} 倍（1千/月）`,
    },
    tabs: {
      ariaLabel: '评测实验室视图切换',
      playground: '1. 实时检索对照',
      matrix: '2. 切块与策略消融矩阵',
      budget: '3. Cloudflare 免费额度测算',
      contracts: '4. 路由契约验证',
    },
    playground: {
      presetLabel: '评测预设题库（48 道标注用例）',
      presetCustomDesc:
        '自定义实时检索 · 在浏览器内同源执行静态 BM25、256 维稠密余弦与混合 RRF (k=60)',
      presetCustomCorpusLabel: '已切换至本地导入语料（请在右侧输入任意查询 →）',
      presetCustomCorpusDesc: (fileCount, chunkMode, chunkSize) =>
        `浏览器本地索引 · ${fileCount} 个文件 · ${chunkMode} 切段 @ ${chunkSize} 字符 · 零上传`,
      presetMeta: (split, kind, sourceType, locale) => {
        const splitText = split === 'dev' ? '开发集 Dev' : '锁定保留集 Holdout';
        const kindMap: Record<EvalCaseKind, string> = {
          'in-scope': '站内可答',
          'out-of-scope': '无答案拒答陷阱',
          'current-page': '当前页面指代追问',
          'tag-browse': '精确 #标签查询',
          'short-topic': '≤12 字短主题',
        };
        const sourceMap: Record<EvalCaseSourceType, string> = {
          manual: '人工编写',
          'community-paraphrase': '口语改写',
          'llm-synthetic': '合成用例',
        };
        const locText = locale === 'zh-CN' ? '中文' : 'EN';
        return `${splitText} · ${kindMap[kind]} · ${sourceMap[sourceType]}（${locText}）`;
      },
      presetGroups: {
        'in-scope-dev': '站内可答（开发集 Dev）',
        'in-scope-holdout': '站内可答（锁定保留集 Holdout）',
        'out-of-scope': '无答案拒答陷阱（Out-of-Scope）',
        'current-page': '当前页面上下文固定',
        'tag-short': '标签直达与 ≤12 字短主题',
      },
      queryLabel: '实时双语提问（中文 / EN）',
      queryPlaceholder: '输入任意中文或英文问题、#标签、或“这篇文章讲了什么”等指代追问…',
      runBtn: '运行三路对照',
      localeLabel: '语种模式',
      localeAuto: '自动识别',
      localeEn: '英文 (en)',
      localeZh: '中文 (zh-CN)',
      chunkModeLabel: '切段策略',
      chunkModes: {
        heading: '标题感知 (heading)',
        fixed: '定长窗口 (fixed)',
        sliding: '滑动重叠 (sliding)',
      },
      chunkLabel: '切块长度',
      chunkOption: (size, passages) => `${size} 字符（${passages} 片段）`,
      topKLabel: '返回条数',
      topKOption: (k) => `Top ${k}`,
      thresholdLabel: '余弦拒答门槛',
      currentPathLabel: '当前页面路径',
      currentPathNone: '无（全站检索）',
      tagBypassLabel: '标签 / ≤12 字旁路',
      pinningLabel: '当前页面全文固定',
      loadingCorpus: '正在加载语料快照…',
      telemetryLocale: '识别语种：',
      telemetryTokens: '词干/双字词：',
      telemetryDeictic: '（指代 / 当前页上下文模式）',
      telemetryBestCosine: '最高余弦：',
      msUnit: '毫秒',
      localeTag: (locale) => (locale === 'zh-CN' ? '中文' : 'EN'),
      decisions: {
        'standard-retrieval': '标准混合检索',
        'current-page-pinning': '当前页上下文固定',
        'tag-browse-bypass': '标签直达旁路',
        'short-topic-bypass': '短主题旁路',
        'stale-hash-fallback': '哈希漂移回退 BM25',
        'vector-outage-fallback': '向量 503 回退 BM25',
        abstained: '触发拒答',
      },
      strategies: {
        bm25Title: '静态 BM25 + 字段加权',
        bm25Sub: 'Varint 倒排索引 · Okapi k1=1.2, b=0.75',
        denseTitle: '稠密向量余弦检索',
        denseSubPrefix: '256 维确定性双语嵌入 · 门槛 ≥ ',
        hybridTitle: '混合融合 RRF (k=60)',
        hybridSub: '1/(60+rank) 倒数秩融合 + 拒答与旁路契约',
      },
      abstainedBadge: '已拒答 · 0 命中',
      abstainedTitle: (decisionLabel) => `已触发拒答保护（${decisionLabel}）`,
      abstainedDenseReason: (bestScore, threshold) =>
        `最高稠密余弦得分 ${bestScore} 低于拒答门槛 ${threshold}，返回空引用列表以阻断模型幻觉。`,
      abstainedBm25Reason: '倒排索引命中的有效词干/双字词少于 min(3, |q|) 最小重合门槛。',
      hitCountBadge: (count, decision) => {
        const decisionMap: Record<RoutingDecision, string> = {
          'standard-retrieval': '已排序',
          'current-page-pinning': '当前页固定',
          'tag-browse-bypass': '标签旁路',
          'short-topic-bypass': '短主题旁路',
          'stale-hash-fallback': '哈希回退',
          'vector-outage-fallback': '503 回退',
          abstained: '已拒答',
        };
        return `${count} 条命中 · ${decisionMap[decision]}`;
      },
      matchReasons: {
        'bm25-field+passage': 'BM25 字段+段落',
        'dense-cosine': '稠密余弦',
        'rrf-hybrid': 'RRF 双路融合',
        'rrf-bm25-only': 'RRF 仅词面',
        'rrf-dense-only': 'RRF 仅向量',
        'current-page-pinning': '当前页全文固定',
        'tag-browse-bypass': '精确标签旁路',
        'short-topic-bypass': '短主题旁路',
      },
      scoreLabels: {
        bm25: 'BM25',
        cos: '余弦',
        rrf: 'RRF',
        score: '得分',
      },
      byo: {
        badge: '100% 浏览器本地 · 零上传',
        title: '导入本地 Markdown 语料实时评测',
        dropPrompt: '拖拽多个 .md / .mdx / .txt 文件到此处，直接在浏览器内切段建索引',
        browseBtn: '选择本地文件',
        restoreBtn: '恢复示例语料',
        sampleStatus: '当前：示例基准（32 篇双语工程文章）',
        customStatus: (fileCount, docCount, passageCount) =>
          `当前：本地语料 · ${fileCount} 个文件（${docCount} 篇文档 · ${passageCount} 片段）`,
        sampleChunkModeHint:
          '示例语料使用冻结的标题感知快照；拖入本地 .md/.mdx/.txt 文件即可实时切换定长 / 标题 / 滑动切段。',
        sizeRawLabel: '未压缩索引',
        sizeGzipLabel: 'Gzip 体积',
        sizeGzipEstSuffix: '（估算）',
        sizeGzipExactSuffix: '（gzip）',
        cfCeilingLabel: 'CF Pages 25 MiB 上限',
        cfCeilingPass: '未超限 ≤ 25 MiB',
        cfCeilingOver: '超出 25 MiB',
        errorNoSupported: '所选文件中未找到可读的 .md、.mdx 或 .txt 文件。',
        errorNoPassages: '所选文件未能生成可索引的文本片段。',
        skippedNote: (count) => `已跳过 ${count} 个不支持或空文件。`,
        moreFilesNote: (count) => `等共 +${count} 个文件`,
      },
      footnote:
        '方法说明：浏览器端与 Node CLI 共用同一套编译后的 TypeScript 分词器、Varint BM25 解码器与 256 维确定性双语嵌入器；生产环境部署 @cf/baai/bge-m3 时请按实测数据微调余弦门槛。',
    },
    matrix: {
      splitLabel: '评测数据集',
      splitAll: '全部（48 题：开发集 + 保留集）',
      splitHoldout: '仅锁定保留集（Holdout）',
      splitDev: '仅开发集（Dev）',
      chunkLabel: '切块筛选',
      chunkAll: '全部切块长度（300 / 600 / 1200）',
      chunkOption: (size, passages) => `${size} 字符（${passages} 片段）`,
      snapshotBadge: '零大模型裁判 · 确定性快照',
      provenanceWarning:
        '数据血统警告：当前仅在开发集（dev）上运行阈值扫参而缺少锁定保留集（holdout）校验，请勿直接外推门槛泛化结论。',
      thresholdChartTitle: '拒答阈值权衡曲线（300 字切块快照）',
      thresholdChartAria: '拒答阈值权衡折线图',
      legendHybridHit: '混合 RRF 首位命中率 %',
      legendDenseEvid: '稠密检索证据命中@3 %',
      legendOosFalse: '无答案误召回率 %',
      chunkChartTitle: '片段数 vs 倒排索引 Gzip 体积（切块消融）',
      chunkChartAria: '切块长度与索引体积对照柱状图',
      legendPassages: '索引片段数',
      legendGzip: 'Gzip 索引体积 (KB)',
      chunkUnit: '字',
      tableHeaders: {
        chunk: '切块',
        passages: '片段数',
        gzip: 'Gzip KB',
        strategy: '检索策略',
        gate: '门槛',
        hit1: '首位命中',
        recall3: '召回@3',
        mrr5: 'MRR@5',
        ndcg5: 'nDCG@5',
        evid3: '证据命中@3',
        oosFalse: '误召回 %',
        abstainPrec: '拒答精确度',
      },
      strategyNames: {
        bm25: '静态 BM25',
        dense: '稠密向量',
        'hybrid-rrf': '混合 RRF',
      },
      footnote:
        '说明：段落证据命中@3 直接在前三名返回片段中校验确定性 evidenceSubstrings 与标题锚点，不调用任何付费大模型裁判。高亮行为 300 字切块 + 混合 RRF @ 0.60 最优平衡点。',
    },
    budget: {
      paramsTitle: '站点负载参数',
      presetDemo: '演示语料 300字 (487)',
      presetLiyuk: 'Liyuk 博客 (795)',
      presetFull: '全量语料 (3,187)',
      passagesLabel: '索引片段总数',
      dimsLabel: '向量维度',
      dimOptions: {
        384: '384 维（bge-small）',
        768: '768 维（bge-base）',
        1024: '1024 维（Workers AI @cf/baai/bge-m3）',
        1536: '1536 维（OpenAI text-embedding-3-small）',
      },
      monthlyNewLabel: '每月新增 / 编辑片段数',
      monthlyQueriesLabel: '预计月查询量',
      neuronsLabel: '单次查询消耗 Neurons',
      gaugesTitle: 'Cloudflare 免费额度上限仪表',
      gaugeStoredTitle: 'Vectorize 存储维度',
      gaugeStoredMeta: (projected, mib) => `${projected} / 5,000,000（${mib} MiB float32）`,
      gaugeQueriedTitle: 'Vectorize 月查询维度',
      gaugeQueriedMeta: (used, maxMo) => `${used} / 30,000,000（上限 ${maxMo} 次/月）`,
      gaugeNeuronsTitle: 'Workers AI 日消耗 Neurons',
      gaugeNeuronsMeta: (daily, maxMo) => `${daily} / 10,000 neurons/天（上限 ${maxMo} 次/月）`,
      gaugeWorkersTitle: 'Workers 日请求次数',
      gaugeWorkersMeta: (daily) => `${daily} / 100,000 次/天`,
      bannerFits: '完全落在 $0 Cloudflare 免费额度内',
      bannerExceeds: '已超出免费额度上限',
      bannerMaxCap: (maxQueries, multiplier) =>
        `免费最大承载量：<strong>${maxQueries} 次/月</strong>（AI Search 1千免费上限的 ${multiplier} 倍）`,
      bannerBottleneck: (factor) => `最先触顶瓶颈：<code>${factor}</code>`,
      bannerBill: (customUsd, aiUsd) =>
        `预估月账单：<strong>自建方案 $${customUsd}</strong> vs <strong>AI Search $${aiUsd}</strong>`,
      limitingFactors: {
        'vectorize-storage': 'Vectorize 存储维度上限 (5M)',
        'vectorize-queried-dims': 'Vectorize 月查询维度上限 (30M)',
        'workers-ai-neurons': 'Workers AI 日 Neurons 上限 (10k/天)',
        'workers-requests': 'Workers 日请求上限 (100k/天)',
      },
      breakEvenTitle: '月度成本盈亏平衡：自建 Vectorize vs Cloudflare AI Search',
      breakEvenAria: '月度成本盈亏平衡对比折线图',
      legendCustom: '自建 Vectorize + 静态回退（免费额度内 $0）',
      legendAiSearch: 'Cloudflare AI Search（1千次/月内 $0，超出 $0.75/千次）',
      dimTableTitle: '各维度容量对照表（按当前片段数测算）',
      dimTableHeaders: {
        dims: '维度',
        stored: '存储维度',
        capPct: '500万上限占比',
        maxQ: '月最大免费查询',
        vsAi: '相对 AI Search',
      },
      dimValue: (dims) => `${dims} 维`,
      footnote:
        '计费口径：对比 Cloudflare Workers 免费版（10万请求/天）、Workers AI（1万 Neurons/天）、Vectorize 免费版（500万存储维度、3000万查询维度/月）与 Cloudflare AI Search（每月 1,000 次免费语义查询，超出 $0.75/千次）。',
    },
    contracts: {
      title: '确定性静态站路由契约验证套件',
      subtitle:
        '验证当前页上下文固定、标签与 ≤12 字短主题旁路，以及哈希漂移或 503 故障下的零陈旧片段泄露回退。',
      rerunBtn: '实时重跑全部契约',
      statusPass: '通过',
      statusFail: '失败',
      names: {
        'current-page': '当前页上下文固定 (current-page)',
        'tag-browse': '精确标签旁路 (tag-browse)',
        'short-topic': '短主题旁路 (short-topic)',
        'hash-drift-fallback': '哈希漂移与 503 回退 (hash-drift-fallback)',
      },
      detailCurrentPagePass: (id, decision, url) => `通过 [${id}]：${decision} -> ${url}`,
      detailCurrentPageFail: (id, decision, url) => `失败 [${id}]：${decision} -> ${url}`,
      detailInvalidPathPass: '通过 [invalid-path]：不存在路径干净拒答，未泄露全站结果',
      detailInvalidPathFail: '失败 [invalid-path]：无效路径错误返回了全站猜测结果',
      detailTagPass: (id, query, decision) => `通过 [${id}]："${query}" -> ${decision}`,
      detailTagFail: (id, query, decision) => `失败 [${id}]："${query}" -> ${decision}`,
      detailShortPass: (id, query, decision) => `通过 [${id}]："${query}" -> ${decision}`,
      detailShortFail: (id, query, decision) => `失败 [${id}]："${query}" -> ${decision}`,
      detailDriftPass: (droppedCount) =>
        `通过 [stale-hash]：拦截 ${droppedCount} 条旧哈希片段（0 泄露）并安全回退 BM25`,
      detailDriftFail: (droppedCount) =>
        `失败 [stale-hash]：丢弃 ${droppedCount} 条旧哈希片段后未能回退 BM25`,
      detailOutagePass: (url) => `通过 [vector-503]：向量服务故障时成功回退静态 BM25 保留 ${url}`,
      detailOutageFail: '失败 [vector-503]：向量 503 故障时未能保留静态相关片段',
      footnote:
        '契约保障：路由不变式独立于全局 Top-K 排序运行，确保“这篇文章讲了什么”、#标签与 503 故障不会静默退化。',
    },
    adoptDrawer: {
      title: '3 步接入 Astro / VitePress / 静态文档站',
      subtitle:
        '无需改动写作流程，用三条命令为任意静态站点接入零大模型裁判检索门控与 $0 Cloudflare Pages 边缘问答接口。',
      closeAria: '关闭 3 步快速接入抽屉',
      copyBtn: '复制',
      copiedBtn: '已复制',
      steps: [
        {
          stepNumber: 1,
          title: '第 1 步 · 摄取 Markdown 语料并测算 Gzip 体积',
          description:
            '自动解析 Astro、VitePress、Docusaurus 或 Hugo 文档，生成 Varint 压缩的 chat-index.json、单页 /chat-context/*.json 与 SHA-256 同步清单。',
          code: `npx static-rag-bench ingest \\
  --corpus ./src/content \\
  --out ./dist/rag \\
  --chunk-size 600 --overlap 60`,
        },
        {
          stepNumber: 2,
          title: '第 2 步 · 将 eval 设为部署前 CI 门禁',
          description:
            '发布前在锁定保留集（holdout）上校验 Hit@1、段落证据命中@3 与 0.60 余弦拒答精确度。',
          code: `npx static-rag-bench eval \\
  --corpus ./src/content \\
  --cases ./tests/eval-cases.json \\
  --split holdout --strategy hybrid-rrf --threshold 0.60`,
        },
        {
          stepNumber: 3,
          title: '第 3 步 · 挂载 adapters/cloudflare-pages/chat.ts',
          description:
            '默认零配置即可运行 $0 纯静态 BM25；绑定 Workers AI 与 Vectorize 后自动升级为带哈希校验与 503 回退的混合 RRF。',
          code: `// functions/api/chat.ts
export { onRequest } from 'static-rag-bench/adapter/cloudflare-pages';`,
        },
      ],
      linksHeading: '生产级参考实现与工程笔记',
      linkAstroFourfoldTitle: 'Liyuk/astro-fourfold',
      linkAstroFourfoldDesc: '双语 Astro 四象限静态站模板与架构配套仓库',
      linkFieldNotesTitle: 'liyuk.com · 工程笔记 (FIELD NOTES)',
      linkFieldNotesDesc: '静态站双语检索、RRF 融合与边缘配额实战笔记',
      linkAdapterTitle: 'adapters/cloudflare-pages/chat.ts',
      linkAdapterDesc: '查看即插即用 Cloudflare Pages 边缘函数源码',
    },
    footer: {
      seedNote: 'static-rag-bench v1.2.0 · 零大模型裁判静态检索与边缘配额实验室 · MIT 开源协议',
      repoLink: 'Liyuk/static-rag-bench',
      astroLink: 'Liyuk/astro-fourfold',
      fieldNotesLink: 'liyuk.com 工程笔记',
    },
  },
};
