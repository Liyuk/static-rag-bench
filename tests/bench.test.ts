import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCorpusArtifacts,
  computeBenchmarkMetrics,
  DeterministicBilingualEmbedder,
  formatMatrixMarkdown,
  runBenchmarkMatrix,
  runRoutingContractSuite,
  simulateCloudflareBudget,
  SYNTHETIC_DOCUMENTS,
  SYNTHETIC_EVAL_CASES,
  SYNTHETIC_SEED,
} from '../src/index.ts';

test('synthetic dataset matches seed, 32 docs, 48 eval cases, and 400-800 passage band', () => {
  assert.equal(SYNTHETIC_SEED, 20261214);
  assert.equal(SYNTHETIC_DOCUMENTS.length, 32);
  assert.equal(SYNTHETIC_EVAL_CASES.length, 48);

  const built300 = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS, { chunkSize: 300, overlap: 30 });
  assert.ok(
    built300.passages.length >= 400 && built300.passages.length <= 800,
    `Expected 400-800 passages at chunkSize 300, got ${built300.passages.length}`,
  );
});

test('simulateCloudflareBudget calculates Vectorize, Neurons, and AI Search break-even accurately', () => {
  const bge = simulateCloudflareBudget({
    passages: 795,
    dimensions: 1024,
    monthlyNewPassages: 100,
    expectedMonthlyQueries: 10_000,
  });
  assert.equal(bge.storedDimensions, 795 * 1024);
  assert.equal(bge.withinFreeStorage, true);
  assert.equal(bge.maxMonthlyQueriesByVectorize, 28_401);
  assert.equal(bge.effectiveMaxFreeMonthlyQueries, 28_401);
  assert.equal(bge.limitingFactor, 'vectorize-queried-dims');
  assert.equal(bge.estimatedCustomMonthlyCostUsd, 0);
  assert.equal(bge.estimatedAiSearchMonthlyCostUsd, 6.75);

  const huge = simulateCloudflareBudget({
    passages: 6_000,
    dimensions: 1024,
    monthlyNewPassages: 100,
    expectedMonthlyQueries: 10_000,
  });
  assert.equal(huge.withinFreeStorage, false);
  assert.equal(huge.limitingFactor, 'vectorize-storage');
});

test('runBenchmarkMatrix warns when dev split runs without holdout and passes routing contracts', async () => {
  const embedder = new DeterministicBilingualEmbedder(256);

  const devOnly = await runBenchmarkMatrix({
    documents: SYNTHETIC_DOCUMENTS,
    cases: SYNTHETIC_EVAL_CASES,
    chunkSizes: [300],
    strategies: ['bm25', 'hybrid-rrf'],
    thresholds: [0.6],
    split: 'dev',
    embedder,
  });

  assert.equal(devOnly.rows.length, 2);
  assert.ok(devOnly.rows[0]!.metrics.provenanceWarnings.length > 0);
  assert.ok(devOnly.contracts.every((c) => c.passed));
  assert.match(formatMatrixMarkdown(devOnly), /\| Chunk \| Passages \| Gzip KB \|/);

  const holdoutOnly = await runBenchmarkMatrix({
    documents: SYNTHETIC_DOCUMENTS,
    cases: SYNTHETIC_EVAL_CASES,
    chunkSizes: [300],
    strategies: ['hybrid-rrf'],
    thresholds: [0.6],
    split: 'holdout',
    embedder,
  });
  assert.equal(holdoutOnly.rows[0]!.metrics.provenanceWarnings.length, 0);
  assert.equal(holdoutOnly.rows[0]!.metrics.outOfScopeFalseRetrievals, 0);
});

test('computeBenchmarkMetrics handles zero-abstention un-gated edge case honestly', () => {
  const emptyMetrics = computeBenchmarkMetrics([]);
  assert.equal(emptyMetrics.totalCases, 0);
  assert.equal(emptyMetrics.abstentionPrecision, 1);

  const built = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS.slice(0, 2), { chunkSize: 300 });
  assert.ok(typeof runRoutingContractSuite === 'function');
  assert.ok(built.passages.length > 0);
});
