import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCorpusArtifacts,
  DeterministicBilingualEmbedder,
  loadRealCorpusDocuments,
  REAL_CORPUS_EVAL_CASES,
  REAL_CORPUS_SEED,
  retrieveWithContracts,
  runBenchmarkMatrix,
} from '../src/index.ts';
import { UI_COPY } from '../src/demo/i18n.ts';

test('real corpus loads 52 published bilingual essays with canonical /writing/ URLs and 48 eval cases', async () => {
  assert.equal(REAL_CORPUS_SEED, 20261217);
  const docs = await loadRealCorpusDocuments();
  assert.equal(docs.length, 52);
  assert.equal(docs.filter((d) => d.locale === 'zh-CN').length, 26);
  assert.equal(docs.filter((d) => d.locale === 'en').length, 26);
  assert.ok(docs.every((d) => !d.draft));
  assert.ok(docs.some((d) => d.url === '/writing/2025/02/gifting-question-framework/'));
  assert.ok(docs.some((d) => d.url === '/en/writing/2025/02/gifting-question-framework/'));
  assert.equal(REAL_CORPUS_EVAL_CASES.length, 48);
});

test('real corpus benchmark passes routing contracts, achieves >=95% Hit@1, and blocks OOS hallucinations', async () => {
  const docs = await loadRealCorpusDocuments();
  const embedder = new DeterministicBilingualEmbedder(256);

  const report = await runBenchmarkMatrix({
    documents: docs,
    cases: REAL_CORPUS_EVAL_CASES,
    chunkSizes: [300],
    strategies: ['bm25', 'dense', 'hybrid-rrf'],
    thresholds: [0.6],
    split: 'all',
    embedder,
  });

  assert.ok(report.contracts.every((c) => c.passed));
  const hybrid = report.rows.find((r) => r.strategy === 'hybrid-rrf');
  assert.ok(hybrid);
  assert.ok(hybrid.metrics.hitAt1Rate >= 0.95);
  assert.equal(hybrid.metrics.outOfScopeFalseRetrievals, 0);
  assert.equal(hybrid.metrics.abstentionPrecision, 1);
});

test('all 6 clickable human example chips (ZH & EN) retrieve expected essays or abstain cleanly', async () => {
  const docs = await loadRealCorpusDocuments();
  const built = buildCorpusArtifacts(docs, { chunkSize: 300, overlap: 30 });
  const embedder = new DeterministicBilingualEmbedder(256);
  const vecs = await embedder.embed(built.passages.map((p) => p.canonicalText));
  const denseEntries = built.passages.map((passage, i) => ({ passage, vector: vecs[i]! }));
  const expectedHashes = new Map(built.passages.map((p) => [p.id, p.contentHash]));
  const contextsByUrl = new Map(built.contexts.map((c) => [c.url, c]));
  const deps = { index: built.index, contextsByUrl, denseEntries, embedder, expectedHashes };

  const expectedByChipId: Record<string, { zh: string | null; en: string | null }> = {
    gifting: {
      zh: '/writing/2025/02/gifting-question-framework/',
      en: '/en/writing/2025/02/gifting-question-framework/',
    },
    comments: {
      zh: '/writing/2026/10/comments-and-likes-for-a-static-blog/',
      en: '/en/writing/2026/10/comments-and-likes-for-a-static-blog/',
    },
    career: {
      zh: '/writing/2023/08/career-growth-ten-questions/',
      en: '/en/writing/2023/08/career-growth-ten-questions/',
    },
    vless: {
      zh: '/writing/2026/08/vless-reality-return-proxy-notes/',
      en: '/en/writing/2026/08/vless-reality-return-proxy-notes/',
    },
    oos: { zh: null, en: null },
    short: {
      zh: '/writing/2025/04/from-skin-observation-to-product-selection/',
      en: '/en/writing/2025/04/everyday-full-makeup-decision-framework/',
    },
  };

  for (const lang of ['zh', 'en'] as const) {
    const locale = lang === 'zh' ? 'zh-CN' : 'en';
    for (const chip of UI_COPY[lang].playground.exampleChips) {
      const res = await retrieveWithContracts(
        { query: chip.query, locale, strategy: 'hybrid-rrf', abstentionThreshold: 0.6, limit: 3 },
        deps,
      );
      const expectedUrl = expectedByChipId[chip.id]![lang];
      if (expectedUrl === null) {
        assert.equal(res.abstained, true, `Expected ${lang}/${chip.id} to abstain`);
        assert.equal(res.sources.length, 0);
      } else {
        assert.equal(res.abstained, false, `Expected ${lang}/${chip.id} not to abstain`);
        assert.equal(
          res.sources[0]?.url,
          expectedUrl,
          `Expected ${lang}/${chip.id} top-1 to be ${expectedUrl}, got ${res.sources[0]?.url}`,
        );
      }
    }
  }
});
