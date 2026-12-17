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

export interface ExampleQueryChip {
  id: string;
  label: string;
  query: string;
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
    corpusValue: (docCount: number, p300: number) => string;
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
    chipsLabel: string;
    exampleChips: [
      ExampleQueryChip,
      ExampleQueryChip,
      ExampleQueryChip,
      ExampleQueryChip,
      ExampleQueryChip,
      ExampleQueryChip,
    ];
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
    bm25EmptyBadge: string;
    bm25FalseAlarmNote: string;
    abstainedShieldTitle: string;
    abstainedDenseReason: (bestScore: string, threshold: string) => string;
    abstainedBm25Title: string;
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
      sampleStatus: (essayCount: number, docCount: number) => string;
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
      title: 'static-rag-bench — Compare Blog Search Methods at $0 Hosting',
      description:
        'Test whether Keyword Search, Vector Search, or Hybrid Search finds the right paragraph in real blog posts — and refuses to make things up when the blog does not cover it.',
    },
    header: {
      version: 'v1.3.0',
      subtitle:
        "Test whether Keyword Search, Vector Search, or Hybrid Search finds the right paragraph in real blog posts — and refuses to make things up when the blog doesn't cover it — at $0/month hosting.",
      adoptBtn: 'Deploy in 3 Steps',
      githubRepo: 'GitHub Repo',
      landscape: 'Landscape',
      projectStory: 'Project Story',
      langAriaLabel: 'Switch UI language between Chinese and English',
    },
    kpis: {
      ariaLabel: 'Real blog benchmark highlights',
      corpusLabel: 'Real Bilingual Blog Corpus',
      corpusValue: (docCount, p300) => `${docCount} posts · ${p300.toLocaleString('en-US')} chunks`,
      corpusSub: (gzipKb, pctGrow) => `300-char split · ${gzipKb} KB gzip (+${pctGrow}% vs 1200c)`,
      hybridLabel: 'Hybrid Search Accuracy',
      hybridValue: (hit1Pct) => `${hit1Pct}% Top-1 Hit`,
      hybridSub: (evidPct, mrr) => `${evidPct}% Right Paragraph@3 · MRR ${mrr}`,
      abstainLabel: 'Hallucination Guard (0.60)',
      abstainValue: (precPct) => `${precPct}% Safe Refusal`,
      abstainSub: (oosPct, bm25OosPct) => `${oosPct}% False Hits (Keyword-only ${bm25OosPct}%)`,
      cfLabel: 'Cloudflare $0 Free Tier',
      cfValue: (queriesMo) => `${queriesMo} queries/mo`,
      cfSub: (multiplier) => `${multiplier}× AI Search free cap (1,000/mo)`,
    },
    tabs: {
      ariaLabel: 'Benchmark explorer views',
      playground: '1. Live Search Demo',
      matrix: '2. Chunk & Recall Matrix',
      budget: '3. $0 Budget Calculator',
      contracts: '4. Safety & Routing Rules',
    },
    playground: {
      chipsLabel: 'Try a real question:',
      exampleChips: [
        {
          id: 'gifting',
          label: '🎁 Gifting pitfalls',
          query: 'How do I avoid gifting mistakes?',
        },
        {
          id: 'comments',
          label: '💬 Blog comments',
          query: 'How do I add anonymous comments to a static Astro blog without Giscus?',
        },
        {
          id: 'career',
          label: '🚀 Career & promotion',
          query: 'What questions should I check before a promotion or job interview?',
        },
        {
          id: 'vless',
          label: '🛠️ VLESS + Reality',
          query: 'What common mistakes happen when setting up VLESS + Reality?',
        },
        {
          id: 'oos',
          label: '🌧️ Out-of-scope',
          query: 'Who won the 2026 World Cup? (Out-of-scope: should refuse)',
        },
        {
          id: 'short',
          label: '💊 Short query',
          query: 'Daily makeup steps',
        },
      ],
      presetLabel: 'More Test Questions (48 Real Cases)',
      presetCustomDesc:
        'Live comparison across Keyword Search, Vector Search, and Hybrid + Refusal Cutoff in your browser',
      presetCustomCorpusLabel: 'Your Local Markdown Files Active (type any question →)',
      presetCustomCorpusDesc: (fileCount, chunkMode, chunkSize) =>
        `Browser-local index · ${fileCount} files · ${chunkMode} split @ ${chunkSize} chars · zero upload`,
      presetMeta: (split, kind, sourceType, locale) => {
        const splitText = split === 'dev' ? 'Tuning Set' : 'Held-Out Check';
        const kindMap: Record<EvalCaseKind, string> = {
          'in-scope': 'Covered in Blog',
          'out-of-scope': 'Not in Blog (Should Refuse)',
          'current-page': 'Current Article Question',
          'tag-browse': 'Exact #Tag Lookup',
          'short-topic': 'Short Query (≤12 chars)',
        };
        const sourceMap: Record<EvalCaseSourceType, string> = {
          manual: 'Real Reader Question',
          'community-paraphrase': 'Paraphrased Question',
          'llm-synthetic': 'Generated Question',
        };
        return `${splitText} · ${kindMap[kind]} · ${sourceMap[sourceType]} (${locale})`;
      },
      presetGroups: {
        'in-scope-dev': 'Everyday, Career & Tech Questions (Tuning)',
        'in-scope-holdout': 'Unseen Reader Questions (Holdout)',
        'out-of-scope': 'Off-Topic Traps (Should Refuse)',
        'current-page': 'Questions About the Page You Are Reading',
        'tag-short': '#Tags & Short Queries',
      },
      queryLabel: 'Ask Anything (EN / 中文)',
      queryPlaceholder: 'Ask about gifting, makeup, career, proxies, or type an off-topic question...',
      runBtn: 'Search & Compare',
      localeLabel: 'Language',
      localeAuto: 'Auto-detect',
      localeEn: 'English (en)',
      localeZh: '中文 (zh-CN)',
      chunkModeLabel: 'Split Mode',
      chunkModes: {
        heading: 'By Heading',
        fixed: 'Fixed Length',
        sliding: 'Sliding Overlap',
      },
      chunkLabel: 'Chunk Size',
      chunkOption: (size, passages) => `${size} chars (${passages.toLocaleString('en-US')} chunks)`,
      topKLabel: 'Results',
      topKOption: (k) => `Top ${k}`,
      thresholdLabel: 'Refusal Cutoff',
      currentPathLabel: 'Current Article',
      currentPathNone: 'None (Whole Blog)',
      tagBypassLabel: 'Tag & Short-Query Shortcut',
      pinningLabel: 'Pin Current Article',
      loadingCorpus: 'Loading real blog posts...',
      telemetryLocale: 'Language:',
      telemetryTokens: 'Matched Stems:',
      telemetryDeictic: '(reading current article)',
      telemetryBestCosine: 'Top Match Score:',
      msUnit: 'ms',
      localeTag: (locale) => (locale === 'zh-CN' ? '中文' : 'EN'),
      decisions: {
        'standard-retrieval': 'Ranked Match',
        'current-page-pinning': 'Current Article Pinned',
        'tag-browse-bypass': 'Exact #Tag Match',
        'short-topic-bypass': 'Short-Query Shortcut',
        'stale-hash-fallback': 'Stale Vector -> Keyword Fallback',
        'vector-outage-fallback': 'Vector Offline -> Keyword Fallback',
        abstained: 'Refused Safely',
      },
      strategies: {
        bm25Title: 'Keyword Search (BM25)',
        bm25Sub: 'Exact word match · Fast & free, misses synonyms or gets tricked',
        denseTitle: 'Vector Search',
        denseSubPrefix: 'Matches meaning · Refuses below ',
        hybridTitle: 'Hybrid + Abstention Cutoff (Best)',
        hybridSub: 'Keywords + Meaning together + Refuses off-topic traps',
      },
      abstainedBadge: 'REFUSED · 0 hits',
      bm25EmptyBadge: '0 hits',
      bm25FalseAlarmNote:
        '⚠️ Naive keyword match: tricked by shared words even though the blog does not answer this.',
      abstainedShieldTitle: '🛡️ Not covered in the blog → Refused safely (no hallucination)',
      abstainedDenseReason: (bestScore, threshold) =>
        `Best semantic match (${bestScore}) fell below the ${threshold} refusal cutoff. Returning 0 sources stops an AI assistant from guessing.`,
      abstainedBm25Title: '🔍 No matching keywords found',
      abstainedBm25Reason:
        'Not enough exact words from your question matched any single paragraph (misses synonyms and rephrased questions).',
      hitCountBadge: (count, decision) => {
        const hitLabel = count === 1 ? '1 match' : `${count} matches`;
        const shortMap: Record<RoutingDecision, string> = {
          'standard-retrieval': 'ranked',
          'current-page-pinning': 'current page',
          'tag-browse-bypass': '#tag',
          'short-topic-bypass': 'short query',
          'stale-hash-fallback': 'fallback',
          'vector-outage-fallback': 'fallback',
          abstained: 'refused',
        };
        return `${hitLabel} · ${shortMap[decision] ?? decision}`;
      },
      matchReasons: {
        'bm25-field+passage': 'Keyword + Title',
        'bm25-metadata': 'Title / Tag Match',
        'bm25-passage': 'Keyword Match',
        'dense-cosine': 'Meaning Match',
        'rrf-hybrid': 'Keyword + Meaning',
        'rrf-bm25-only': 'Keyword Only',
        'rrf-dense-only': 'Meaning Only',
        'current-page-pinning': 'Current Article',
        'tag-browse-bypass': 'Exact #Tag',
        'short-topic-bypass': 'Short Query',
        'exact-tag': 'Exact #Tag',
      },
      scoreLabels: {
        bm25: 'Keyword',
        cos: 'Meaning',
        rrf: 'Hybrid',
        score: 'Score',
      },
      byo: {
        badge: '100% Browser-Local · Zero Upload',
        title: 'Test Your Own Markdown Notes',
        dropPrompt: 'Drop your .md, .mdx, or .txt files here to search them privately in-browser',
        browseBtn: 'Select Local Files',
        restoreBtn: 'Restore Real Blog Sample',
        sampleStatus: (essayCount, docCount) =>
          `Active: ${essayCount} real bilingual essays (${docCount} posts from liyuk.com)`,
        customStatus: (fileCount, docCount, passageCount) =>
          `Local Files · ${fileCount} files (${docCount} docs · ${passageCount} chunks)`,
        sampleChunkModeHint:
          'Built-in sample uses heading-aware splits; drop local .md/.mdx/.txt files to test Fixed or Sliding splits live.',
        sizeRawLabel: 'Raw Index',
        sizeGzipLabel: 'Gzipped Size',
        sizeGzipEstSuffix: ' (est.)',
        sizeGzipExactSuffix: ' (gzip)',
        cfCeilingLabel: 'CF Pages 25 MiB Limit',
        cfCeilingPass: 'FITS UNDER 25 MiB',
        cfCeilingOver: 'OVER 25 MiB',
        errorNoSupported: 'No readable .md, .mdx, or .txt files were found.',
        errorNoPassages: 'Selected files did not produce any searchable paragraphs.',
        skippedNote: (count) => `Skipped ${count} unsupported or empty file(s).`,
        moreFilesNote: (count) => `+${count} more`,
      },
      footnote:
        'Runs 100% locally in your browser using the exact TypeScript tokenizer, BM25 index, and 256d bilingual vectors—no API keys or paid judge LLM needed.',
    },
    matrix: {
      splitLabel: 'Question Set',
      splitAll: 'All (48 Real Questions)',
      splitHoldout: 'Unseen Holdout Questions Only',
      splitDev: 'Tuning Questions Only',
      chunkLabel: 'Chunk Size',
      chunkAll: 'All Chunk Sizes (300 / 600 / 1200)',
      chunkOption: (size, passages) => `${size} chars (${passages.toLocaleString('en-US')} chunks)`,
      snapshotBadge: '48 Real Questions · No Paid LLM Judge',
      provenanceWarning:
        'Heads-up: This view only checks tuning questions without the unseen holdout set.',
      thresholdChartTitle: 'Accuracy vs False Refusal as Cutoff Changes (300-char chunks)',
      thresholdChartAria: 'Refusal cutoff trade-off chart',
      legendHybridHit: 'Hybrid Top-1 Accuracy %',
      legendDenseEvid: 'Vector-Only Right Paragraph %',
      legendOosFalse: 'Off-Topic False Answer %',
      chunkChartTitle: 'Chunk Count vs Download Size (Gzip KB)',
      chunkChartAria: 'Chunk size vs gzip footprint chart',
      legendPassages: 'Total Chunks',
      legendGzip: 'Gzip Index KB',
      chunkUnit: 'c',
      tableHeaders: {
        chunk: 'Chunk',
        passages: 'Chunks',
        gzip: 'Gzip KB',
        strategy: 'Method',
        gate: 'Cutoff',
        hit1: 'Top-1 Hit',
        recall3: 'Top-3 Recall',
        mrr5: 'MRR@5',
        ndcg5: 'nDCG@5',
        evid3: 'Right Paragraph@3',
        oosFalse: 'Off-Topic Leak %',
        abstainPrec: 'Safe Refusal %',
      },
      strategyNames: {
        bm25: 'Keyword (BM25)',
        dense: 'Vector Only',
        'hybrid-rrf': 'Hybrid + Cutoff',
      },
      footnote:
        'Notice: Shrinking chunks from 1,200 to 300 chars nearly quadruples chunk count (1,095 -> 4,224), yet the compressed keyword index grows by only ~24% while Hybrid RRF @ 0.60 hits 100% right-paragraph accuracy and 0% off-topic leaks.',
    },
    budget: {
      paramsTitle: 'Your Blog Size & Traffic',
      presetDemo: 'Real Blog 300c (4,224)',
      presetLiyuk: 'Real Blog 600c (1,904)',
      presetFull: 'Small Blog (795)',
      passagesLabel: 'Total Indexed Chunks',
      dimsLabel: 'Vector Dimensions',
      dimOptions: {
        384: '384 dims (bge-small)',
        768: '768 dims (bge-base)',
        1024: '1024 dims (Workers AI @cf/baai/bge-m3)',
        1536: '1536 dims (OpenAI text-embedding-3-small)',
      },
      monthlyNewLabel: 'New / Edited Chunks per Month',
      monthlyQueriesLabel: 'Expected Monthly Searches',
      neuronsLabel: 'Workers AI Neurons / Search',
      gaugesTitle: 'Cloudflare $0 Free-Tier Usage',
      gaugeStoredTitle: 'Vectorize Stored Dims',
      gaugeStoredMeta: (projected, mib) => `${projected} / 5,000,000 (${mib} MiB float32)`,
      gaugeQueriedTitle: 'Vectorize Queried Dims / mo',
      gaugeQueriedMeta: (used, maxMo) => `${used} / 30,000,000 (Max ${maxMo} q/mo)`,
      gaugeNeuronsTitle: 'Workers AI Neurons / day',
      gaugeNeuronsMeta: (daily, maxMo) => `${daily} / 10,000 neurons/day (Max ${maxMo} q/mo)`,
      gaugeWorkersTitle: 'Workers Requests / day',
      gaugeWorkersMeta: (daily) => `${daily} / 100,000 req/day`,
      bannerFits: 'Fits inside $0/month Cloudflare Free Tier',
      bannerExceeds: 'Exceeds Free Tier',
      bannerMaxCap: (maxQueries, multiplier) =>
        `Max Free Capacity: <strong>${maxQueries} queries/mo</strong> (${multiplier}× AI Search 1k free cap)`,
      bannerBottleneck: (factor) => `First limit hit: <code>${factor}</code>`,
      bannerBill: (customUsd, aiUsd) =>
        `Estimated Monthly Bill: <strong>Custom $${customUsd}</strong> vs <strong>AI Search $${aiUsd}</strong>`,
      limitingFactors: {
        'vectorize-storage': 'Vectorize Storage (5M dims)',
        'vectorize-queried-dims': 'Vectorize Monthly Queries (30M dims)',
        'workers-ai-neurons': 'Workers AI Daily Neurons (10k/day)',
        'workers-requests': 'Workers Daily Requests (100k/day)',
      },
      breakEvenTitle: 'Monthly Cost: Self-Hosted Vectorize vs Cloudflare AI Search',
      breakEvenAria: 'Monthly cost comparison chart',
      legendCustom: 'Custom Vectorize + Static Fallback ($0 inside free tier)',
      legendAiSearch: 'Cloudflare AI Search ($0 up to 1k/mo, $0.75/1k after)',
      dimTableTitle: 'Free Capacity by Embedding Size',
      dimTableHeaders: {
        dims: 'Dims',
        stored: 'Stored Dims',
        capPct: '5M Cap %',
        maxQ: 'Max Free Q/mo',
        vsAi: 'vs AI Search',
      },
      dimValue: (dims) => `${dims}d`,
      footnote:
        'Based on Cloudflare Free Tier: Workers (100k req/day), Workers AI (10k neurons/day), Vectorize (5M stored dims, 30M queried dims/mo), compared against Cloudflare AI Search (1,000 free semantic queries/mo, then $0.75/1k).',
    },
    contracts: {
      title: 'Edge Routing & Safety Guardrails',
      subtitle:
        'Verifies that "this article" questions stay on the current page, #tags work even at strict cutoffs, and stale or offline vectors fall back cleanly to keyword search.',
      rerunBtn: 'Re-Run Safety Checks',
      statusPass: 'PASS',
      statusFail: 'FAIL',
      names: {
        'current-page': 'Pin Current Article ("this post...")',
        'tag-browse': 'Exact #Tag Lookup (#gifts, #vless)',
        'short-topic': 'Short Query Shortcut (≤12 chars)',
        'hash-drift-fallback': 'Stale Index & 503 Outage Fallback',
      },
      detailCurrentPagePass: (id, decision, url) => `PASS [${id}]: ${decision} -> ${url}`,
      detailCurrentPageFail: (id, decision, url) => `FAIL [${id}]: ${decision} -> ${url}`,
      detailInvalidPathPass: 'PASS [invalid-path]: refused safely without guessing another post',
      detailInvalidPathFail: 'FAIL [invalid-path]: leaked unrelated results on missing path',
      detailTagPass: (id, query, decision) => `PASS [${id}]: "${query}" -> ${decision}`,
      detailTagFail: (id, query, decision) => `FAIL [${id}]: "${query}" -> ${decision}`,
      detailShortPass: (id, query, decision) => `PASS [${id}]: "${query}" -> ${decision}`,
      detailShortFail: (id, query, decision) => `FAIL [${id}]: "${query}" -> ${decision}`,
      detailDriftPass: (droppedCount) =>
        `PASS [stale-hash]: dropped ${droppedCount} outdated chunks (0 leaked) -> fell back to Keyword Search`,
      detailDriftFail: (droppedCount) =>
        `FAIL [stale-hash]: dropped ${droppedCount} outdated chunks without fallback`,
      detailOutagePass: (url) => `PASS [vector-503]: vector outage fell back to Keyword Search -> ${url}`,
      detailOutageFail: 'FAIL [vector-503]: outage fallback missed relevant post',
      footnote:
        'These deterministic guardrails run before and around vector ranking so edge cases never silently break your blog assistant.',
    },
    adoptDrawer: {
      title: 'Deploy to Astro / VitePress / Docs in 3 Steps',
      subtitle:
        'Add bilingual hybrid search, safe refusal, and a $0 Cloudflare Pages endpoint to any static site without changing how you write.',
      closeAria: 'Close 3-step deployment guide',
      copyBtn: 'Copy',
      copiedBtn: 'Copied',
      steps: [
        {
          stepNumber: 1,
          title: 'Step 1 · Build Compact Search Index from Markdown',
          description:
            'Turns Astro, VitePress, Docusaurus, or Hugo posts into compressed chat-index.json, per-page /chat-context/*.json, and SHA-256 sync manifest.',
          code: `npx static-rag-bench ingest \\
  --corpus ./src/content \\
  --out ./dist/rag \\
  --chunk-size 600 --overlap 60`,
        },
        {
          stepNumber: 2,
          title: 'Step 2 · Check Accuracy & Refusal Before Deploy',
          description:
            'Test Top-1 accuracy, right-paragraph hits, and 0.60 refusal precision on your held-out reader questions in CI.',
          code: `npx static-rag-bench eval \\
  --corpus ./src/content \\
  --cases ./tests/eval-cases.json \\
  --split holdout --strategy hybrid-rrf --threshold 0.60`,
        },
        {
          stepNumber: 3,
          title: 'Step 3 · Mount adapters/cloudflare-pages/chat.ts',
          description:
            'Works out-of-the-box in $0 keyword mode, or plug in Workers AI + Vectorize for hash-verified Hybrid Search with automatic 503 fallback.',
          code: `// functions/api/chat.ts
export { onRequest } from 'static-rag-bench/adapter/cloudflare-pages';`,
        },
      ],
      linksHeading: 'Real Production Blog & Source',
      linkAstroFourfoldTitle: 'Liyuk/astro-fourfold',
      linkAstroFourfoldDesc: 'Bilingual Astro static blog template',
      linkFieldNotesTitle: 'liyuk.com · Essays',
      linkFieldNotesDesc: 'The real blog posts powering this demo',
      linkAdapterTitle: 'adapters/cloudflare-pages/chat.ts',
      linkAdapterDesc: 'Drop-in Cloudflare Pages edge handler source',
    },
    footer: {
      seedNote: 'static-rag-bench v1.3.0 · Real-Corpus Bilingual RAG Explorer · MIT License',
      repoLink: 'Liyuk/static-rag-bench',
      astroLink: 'Liyuk/astro-fourfold',
      fieldNotesLink: 'liyuk.com',
    },
  },
  zh: {
    meta: {
      htmlLang: 'zh-CN',
      title: 'static-rag-bench — 真实博客搜索与防胡编对比实验室',
      description:
        '在真实中英文博客里直观对比「关键词搜索」「向量搜索」和「混合搜索 + 防胡编拒答」——看清什么问题搜得准、什么站外问题该直接拒答。',
    },
    header: {
      version: 'v1.3.0',
      subtitle:
        '在真实中英文博客里直观对比「关键词搜索」「向量搜索」和「混合搜索 + 防胡编拒答」——看清什么问题搜得准、什么站外问题该直接拒答。',
      adoptBtn: '3 步接入自己的博客',
      githubRepo: 'GitHub 仓库',
      landscape: '方案对比',
      projectStory: '开发故事',
      langAriaLabel: '切换中英文界面语言',
    },
    kpis: {
      ariaLabel: '真实博客实测核心指标',
      corpusLabel: '真实双语文章库',
      corpusValue: (docCount, p300) => `${docCount} 篇 · ${p300.toLocaleString('en-US')} 段`,
      corpusSub: (gzipKb, pctGrow) => `300 字切块 · 索引 ${gzipKb} KB gzip（较 1200 字 +${pctGrow}%）`,
      hybridLabel: '混合搜索准确率',
      hybridValue: (hit1Pct) => `${hit1Pct}% 首位搜准`,
      hybridSub: (evidPct, mrr) => `${evidPct}% 关键段落命中@3 · MRR ${mrr}`,
      abstainLabel: '站外问题防胡编（0.60）',
      abstainValue: (precPct) => `${precPct}% 精准拒答`,
      abstainSub: (oosPct, bm25OosPct) => `${oosPct}% 站外误答（纯关键词误答 ${bm25OosPct}%）`,
      cfLabel: 'Cloudflare $0 免费额度',
      cfValue: (queriesMo) => `${queriesMo} 次/月`,
      cfSub: (multiplier) => `AI Search 免费额度的 ${multiplier} 倍（1,000 次/月）`,
    },
    tabs: {
      ariaLabel: '评测实验室视图切换',
      playground: '1. 真人搜索对比',
      matrix: '2. 切块与召回对比',
      budget: '3. 免费额度测算',
      contracts: '4. 防误答规则',
    },
    playground: {
      chipsLabel: '点一个日常问题直接试试：',
      exampleChips: [
        {
          id: 'gifting',
          label: '🎁 送礼避坑',
          query: '送礼物怎么避免踩雷？',
        },
        {
          id: 'comments',
          label: '💬 博客评论',
          query: '静态博客不用 Giscus 怎么加匿名评论？',
        },
        {
          id: 'career',
          label: '🚀 晋升面试',
          query: '晋升和跳槽前最该核对哪几个问题？',
        },
        {
          id: 'vless',
          label: '🛠️ 代理踩坑',
          query: '自己搭 VLESS Reality 最容易踩什么坑？',
        },
        {
          id: 'oos',
          label: '🌧️ 站外防胡编',
          query: '明天纽约会下雨吗？（站外问题·验证拒答）',
        },
        {
          id: 'short',
          label: '💊 短词',
          query: '化妆怎么选底妆',
        },
      ],
      presetLabel: '更多真实测试题（48 题）',
      presetCustomDesc:
        '实时对比「关键词搜索」「语义向量搜索」和「混合搜索 + 防胡编拒答」（100% 在你浏览器本地运行）',
      presetCustomCorpusLabel: '已加载你本地拖入的文章（在右侧直接输入提问 →）',
      presetCustomCorpusDesc: (fileCount, chunkMode, chunkSize) =>
        `浏览器本地索引 · ${fileCount} 个文件 · ${chunkMode} 切分 @ ${chunkSize} 字 · 文件不上传服务器`,
      presetMeta: (split, kind, sourceType, locale) => {
        const splitText = split === 'dev' ? '调参题库' : '盲测保留集';
        const kindMap: Record<EvalCaseKind, string> = {
          'in-scope': '博客里有答案',
          'out-of-scope': '站外问题（应当拒答）',
          'current-page': '追问当前正在读的文章',
          'tag-browse': '#标签直达',
          'short-topic': '≤12 字短词搜素',
        };
        const sourceMap: Record<EvalCaseSourceType, string> = {
          manual: '真实读者提问',
          'community-paraphrase': '换种说法提问',
          'llm-synthetic': '构造测试题',
        };
        const locText = locale === 'zh-CN' ? '中文' : 'EN';
        return `${splitText} · ${kindMap[kind]} · ${sourceMap[sourceType]}（${locText}）`;
      },
      presetGroups: {
        'in-scope-dev': '生活、职场与技术真实提问（调参集）',
        'in-scope-holdout': '换种说法的盲测提问（保留集）',
        'out-of-scope': '站外问题陷阱（验证主动拒答）',
        'current-page': '“这篇文章讲了什么”追问测试',
        'tag-short': '#标签与短词直达',
      },
      queryLabel: '输入任何问题（中文 / EN）',
      queryPlaceholder: '试试问送礼、化妆、晋升、博客评论，或故意问一个站外问题…',
      runBtn: '开始对比搜索',
      localeLabel: '语言',
      localeAuto: '自动识别',
      localeEn: '英文 (en)',
      localeZh: '中文 (zh-CN)',
      chunkModeLabel: '切分方式',
      chunkModes: {
        heading: '按标题分段',
        fixed: '固定字数切分',
        sliding: '滑动重叠切分',
      },
      chunkLabel: '每段字数',
      chunkOption: (size, passages) => `${size} 字（${passages.toLocaleString('en-US')} 段）`,
      topKLabel: '显示条数',
      topKOption: (k) => `前 ${k} 条`,
      thresholdLabel: '防误答门槛',
      currentPathLabel: '模拟正在阅读',
      currentPathNone: '无（搜全站文章）',
      tagBypassLabel: '标签与短词直达',
      pinningLabel: '优先读当前文章',
      loadingCorpus: '正在加载真实博客语料…',
      telemetryLocale: '识别语言：',
      telemetryTokens: '提取关键词：',
      telemetryDeictic: '（正在阅读当前文章模式）',
      telemetryBestCosine: '最高语义相关度：',
      msUnit: '毫秒',
      localeTag: (locale) => (locale === 'zh-CN' ? '中文' : 'EN'),
      decisions: {
        'standard-retrieval': '正常匹配排序',
        'current-page-pinning': '优先锁定当前文章',
        'tag-browse-bypass': '#标签精确直达',
        'short-topic-bypass': '短词直达通道',
        'stale-hash-fallback': '向量过期 -> 回退关键词',
        'vector-outage-fallback': '向量故障 -> 回退关键词',
        abstained: '安全拒答',
      },
      strategies: {
        bm25Title: '关键词搜索 (BM25)',
        bm25Sub: '按字面词频匹配（不花算力，但换个说法搜不到或容易被常见词带偏）',
        denseTitle: '语义向量搜索',
        denseSubPrefix: '按意思找相近段落 · 低于门槛拒答 ≥ ',
        hybridTitle: '混合搜索 + 防胡编拒答 (推荐)',
        hybridSub: '关键词 + 语义双路融合，没把握时直接拒答',
      },
      abstainedBadge: '已拒答 · 拦截幻觉',
      bm25EmptyBadge: '0 条命中',
      bm25FalseAlarmNote:
        '⚠️ 纯关键词被字面词汇带偏：站内其实没有答案，但因为没有语义门槛依然硬凑出了结果。',
      abstainedShieldTitle: '🛡️ 站内文章没有答案 → 主动拒答，拦截 AI 瞎编',
      abstainedDenseReason: (bestScore, threshold) =>
        `博客里找不到足够贴切的段落（最高语义相关度 ${bestScore}，低于防误答门槛 ${threshold}）。主动返回空结果，不让 AI 硬编答案。`,
      abstainedBm25Title: '🔍 关键词没凑齐（未命中）',
      abstainedBm25Reason:
        '问题里的字面词在单段文章里重合不够（常见于口语提问、换词表达或短词）。',
      hitCountBadge: (count, decision) => {
        const decisionMap: Record<RoutingDecision, string> = {
          'standard-retrieval': '已排序',
          'current-page-pinning': '当前文章',
          'tag-browse-bypass': '#标签直达',
          'short-topic-bypass': '短词直达',
          'stale-hash-fallback': '关键词兜底',
          'vector-outage-fallback': '关键词兜底',
          abstained: '已拒答',
        };
        return `找到 ${count} 篇 · ${decisionMap[decision] ?? decision}`;
      },
      matchReasons: {
        'bm25-field+passage': '关键词 + 标题命中',
        'bm25-metadata': '标题 / 标签命中',
        'bm25-passage': '正文关键词命中',
        'dense-cosine': '语义意思相近',
        'rrf-hybrid': '关键词 + 语义双命中',
        'rrf-bm25-only': '仅关键词命中',
        'rrf-dense-only': '仅语义命中',
        'current-page-pinning': '当前正在读的文章',
        'tag-browse-bypass': '精确 #标签直达',
        'short-topic-bypass': '短词直达',
        'exact-tag': '精确 #标签直达',
      },
      scoreLabels: {
        bm25: '关键词',
        cos: '语义',
        rrf: '综合',
        score: '得分',
      },
      byo: {
        badge: '100% 浏览器本地 · 零上传',
        title: '拖入你自己的 Markdown 笔记试试',
        dropPrompt: '把本地 .md / .mdx / .txt 文件拖到这里，直接在浏览器里建索引并搜索',
        browseBtn: '选择本地文件',
        restoreBtn: '恢复真实博客示例',
        sampleStatus: (essayCount, docCount) =>
          `当前语料：${essayCount} 篇真实双语文章（来自 liyuk.com，共 ${docCount} 篇中英文）`,
        customStatus: (fileCount, docCount, passageCount) =>
          `本地文件 · ${fileCount} 个文件（${docCount} 篇 · ${passageCount} 段）`,
        sampleChunkModeHint:
          '内置真实博客使用按标题切分快照；拖入你自己的 .md/.mdx/.txt 文件后可实时切换固定/滑动切分。',
        sizeRawLabel: '原始索引大小',
        sizeGzipLabel: 'Gzip 传输体积',
        sizeGzipEstSuffix: '（估算）',
        sizeGzipExactSuffix: '（实测 gzip）',
        cfCeilingLabel: 'CF Pages 25 MiB 单文件上限',
        cfCeilingPass: '未超限 ≤ 25 MiB',
        cfCeilingOver: '超出 25 MiB',
        errorNoSupported: '没有找到可读的 .md、.mdx 或 .txt 文件。',
        errorNoPassages: '选中的文件没有切出可搜索的文字段落。',
        skippedNote: (count) => `已跳过 ${count} 个不支持或空文件。`,
        moreFilesNote: (count) => `等共 +${count} 个文件`,
      },
      footnote:
        '说明：所有分词、关键词索引和 256 维双语向量都在你浏览器本地实时运行，无需联网请求任何大模型 API。',
    },
    matrix: {
      splitLabel: '测试题集',
      splitAll: '全部（48 道真实问题）',
      splitHoldout: '仅盲测保留集（Holdout）',
      splitDev: '仅调参集（Dev）',
      chunkLabel: '切块大小',
      chunkAll: '全部切块长度（300 / 600 / 1200 字）',
      chunkOption: (size, passages) => `${size} 字（${passages.toLocaleString('en-US')} 段）`,
      snapshotBadge: '48 道真实题 · 零付费裁判模型',
      provenanceWarning:
        '提示：当前只看调参集分数，记得切到「全部」或「盲测保留集」确认没有过拟合。',
      thresholdChartTitle: '调整「防误答门槛」对准确率与站外误答的影响（300 字切块）',
      thresholdChartAria: '防误答门槛权衡折线图',
      legendHybridHit: '混合搜索首位搜准率 %',
      legendDenseEvid: '纯向量关键段落命中 %',
      legendOosFalse: '站外问题误答率 %',
      chunkChartTitle: '切得更细时：段落数 vs 索引下载体积 (KB)',
      chunkChartAria: '切块长度与索引体积对照柱状图',
      legendPassages: '索引段落数',
      legendGzip: 'Gzip 体积 (KB)',
      chunkUnit: '字',
      tableHeaders: {
        chunk: '字数',
        passages: '段落数',
        gzip: 'Gzip KB',
        strategy: '搜索方式',
        gate: '门槛',
        hit1: '首位搜准',
        recall3: '前三包含',
        mrr5: 'MRR@5',
        ndcg5: 'nDCG@5',
        evid3: '找对关键段@3',
        oosFalse: '站外误答 %',
        abstainPrec: '拒答准确度',
      },
      strategyNames: {
        bm25: '关键词 (BM25)',
        dense: '仅语义向量',
        'hybrid-rrf': '混合搜索 + 拒答',
      },
      footnote:
        '实测发现：从 1200 字切细到 300 字，段落数翻了近 4 倍（1,095 -> 4,224 段），但压缩后的关键词索引只多了约 24%；配合 0.60 拒答门槛，混合搜索首位命中与关键段落命中均达 100%，站外误答 0%。',
    },
    budget: {
      paramsTitle: '估算你的博客规模与流量',
      presetDemo: '真实博客 300字 (4,224段)',
      presetLiyuk: '真实博客 600字 (1,904段)',
      presetFull: '小型博客 (795段)',
      passagesLabel: '总索引段落数',
      dimsLabel: '向量维度',
      dimOptions: {
        384: '384 维（轻量 bge-small）',
        768: '768 维（中档 bge-base）',
        1024: '1024 维（Cloudflare Workers AI bge-m3）',
        1536: '1536 维（OpenAI text-embedding-3-small）',
      },
      monthlyNewLabel: '每月新增 / 修改段落数',
      monthlyQueriesLabel: '预计每月搜索次数',
      neuronsLabel: '每次搜索消耗 Neurons',
      gaugesTitle: 'Cloudflare 免费额度占用情况',
      gaugeStoredTitle: 'Vectorize 存储空间',
      gaugeStoredMeta: (projected, mib) => `${projected} / 5,000,000 维（约 ${mib} MiB）`,
      gaugeQueriedTitle: 'Vectorize 每月查询额度',
      gaugeQueriedMeta: (used, maxMo) => `${used} / 30,000,000 维（最多免费 ${maxMo} 次/月）`,
      gaugeNeuronsTitle: 'Workers AI 每日算力',
      gaugeNeuronsMeta: (daily, maxMo) => `${daily} / 10,000 neurons/天（最多免费 ${maxMo} 次/月）`,
      gaugeWorkersTitle: 'Workers 每日请求数',
      gaugeWorkersMeta: (daily) => `${daily} / 100,000 次/天`,
      bannerFits: '完全免费 · 落在 Cloudflare $0 额度内',
      bannerExceeds: '已超出免费额度上限',
      bannerMaxCap: (maxQueries, multiplier) =>
        `免费最大承载量：<strong>${maxQueries} 次/月</strong>（官方 AI Search 1千免费额度的 ${multiplier} 倍）`,
      bannerBottleneck: (factor) => `最先触顶资源：<code>${factor}</code>`,
      bannerBill: (customUsd, aiUsd) =>
        `预估月账单：<strong>自建方案 $${customUsd}</strong> vs <strong>AI Search $${aiUsd}</strong>`,
      limitingFactors: {
        'vectorize-storage': 'Vectorize 存储维度上限 (500万)',
        'vectorize-queried-dims': 'Vectorize 月查询额度上限 (3000万)',
        'workers-ai-neurons': 'Workers AI 日算力上限 (1万/天)',
        'workers-requests': 'Workers 日请求上限 (10万/天)',
      },
      breakEvenTitle: '月账单对比：自建 Vectorize vs Cloudflare AI Search',
      breakEvenAria: '月度成本对比折线图',
      legendCustom: '自建 Vectorize + 关键词兜底（免费额度内 $0）',
      legendAiSearch: 'Cloudflare AI Search（1千次/月内 $0，超出 $0.75/千次）',
      dimTableTitle: '不同向量维度的免费容量对照',
      dimTableHeaders: {
        dims: '维度',
        stored: '占用存储维度',
        capPct: '500万上限占比',
        maxQ: '月最大免费搜索',
        vsAi: '相对 AI Search',
      },
      dimValue: (dims) => `${dims} 维`,
      footnote:
        '按 Cloudflare 公开免费额度计算：Workers（10万请求/天）、Workers AI（1万 Neurons/天）、Vectorize（500万存储维度、3000万查询维度/月），对比 Cloudflare AI Search（每月 1,000 次免费，超出 $0.75/千次）。',
    },
    contracts: {
      title: '防误答与边缘路由安全规则',
      subtitle:
        '保证“问当前文章”不会跳去别的页面、#标签短词不会被误拦、文章更新或向量服务挂掉时自动退回关键词搜索，不吐出过时内容。',
      rerunBtn: '重新运行全部规则检查',
      statusPass: '通过',
      statusFail: '失败',
      names: {
        'current-page': '优先读当前正在看的文章（“这篇文章讲了什么”）',
        'tag-browse': '精确 #标签直达（#gifts、#vless）',
        'short-topic': '≤12 字短词直达通道（防高门槛误杀）',
        'hash-drift-fallback': '内容过期拦截 & 503 断网兜底',
      },
      detailCurrentPagePass: (id, decision, url) => `通过 [${id}]：${decision} -> ${url}`,
      detailCurrentPageFail: (id, decision, url) => `失败 [${id}]：${decision} -> ${url}`,
      detailInvalidPathPass: '通过 [不存在的路径]：干净拒答，绝不乱猜别的文章',
      detailInvalidPathFail: '失败 [不存在的路径]：错误返回了全站文章',
      detailTagPass: (id, query, decision) => `通过 [${id}]："${query}" -> ${decision}`,
      detailTagFail: (id, query, decision) => `失败 [${id}]："${query}" -> ${decision}`,
      detailShortPass: (id, query, decision) => `通过 [${id}]："${query}" -> ${decision}`,
      detailShortFail: (id, query, decision) => `失败 [${id}]："${query}" -> ${decision}`,
      detailDriftPass: (droppedCount) =>
        `通过 [内容过期检查]：拦截 ${droppedCount} 条旧版本片段（0 泄露），自动退回关键词搜索`,
      detailDriftFail: (droppedCount) =>
        `失败 [内容过期检查]：丢弃 ${droppedCount} 条旧片段后未能退回关键词搜索`,
      detailOutagePass: (url) => `通过 [向量服务 503 故障]：自动退回关键词搜索，保住 ${url}`,
      detailOutageFail: '失败 [向量服务 503 故障]：未能退回关键词搜索',
      footnote:
        '这些硬规则独立于排序分数运行，确保真实博客上线后不会出现“问当前页却答非所问”或“改完文章还引用旧段落”的事故。',
    },
    adoptDrawer: {
      title: '3 步接入 Astro / VitePress / 静态博客',
      subtitle:
        '不用改写作方式，三条命令就能为静态站点加上双语混合搜索、防胡编拒答和 $0 Cloudflare Pages 接口。',
      closeAria: '关闭 3 步快速接入抽屉',
      copyBtn: '复制',
      copiedBtn: '已复制',
      steps: [
        {
          stepNumber: 1,
          title: '第 1 步 · 把 Markdown 文章打包成轻量索引',
          description:
            '自动读取 Astro、VitePress、Docusaurus 或 Hugo 文章，生成压缩版 chat-index.json、单篇上下文与 SHA-256 同步清单。',
          code: `npx static-rag-bench ingest \\
  --corpus ./src/content \\
  --out ./dist/rag \\
  --chunk-size 600 --overlap 60`,
        },
        {
          stepNumber: 2,
          title: '第 2 步 · 上线前跑一遍准确率与防误答检查',
          description:
            '用你自己的测试题验证首位命中率、关键段落命中率以及 0.60 拒答门槛效果。',
          code: `npx static-rag-bench eval \\
  --corpus ./src/content \\
  --cases ./tests/eval-cases.json \\
  --split holdout --strategy hybrid-rrf --threshold 0.60`,
        },
        {
          stepNumber: 3,
          title: '第 3 步 · 挂载 adapters/cloudflare-pages/chat.ts',
          description:
            '零配置直接用 $0 关键词搜索；绑定 Workers AI 与 Vectorize 后自动升级为带防错校验的混合搜索。',
          code: `// functions/api/chat.ts
export { onRequest } from 'static-rag-bench/adapter/cloudflare-pages';`,
        },
      ],
      linksHeading: '线上真实博客与源码参考',
      linkAstroFourfoldTitle: 'Liyuk/astro-fourfold',
      linkAstroFourfoldDesc: '双语 Astro 静态博客开源模板',
      linkFieldNotesTitle: 'liyuk.com · 真实文章原站',
      linkFieldNotesDesc: '本页 26 篇中英文示例文章的来源博客',
      linkAdapterTitle: 'adapters/cloudflare-pages/chat.ts',
      linkAdapterDesc: '查看即插即用 Cloudflare Pages 边缘函数源码',
    },
    footer: {
      seedNote: 'static-rag-bench v1.3.0 · 真实博客双语 RAG 对比实验室 · MIT 开源',
      repoLink: 'Liyuk/static-rag-bench',
      astroLink: 'Liyuk/astro-fourfold',
      fieldNotesLink: 'liyuk.com',
    },
  },
};
