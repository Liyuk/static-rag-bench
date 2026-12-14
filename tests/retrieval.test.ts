import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCorpusArtifacts,
  cosineSimilarity,
  DeterministicBilingualEmbedder,
  FailingEmbedder,
  PrecomputedJsonEmbedder,
  rankDenseArticles,
  reciprocalRankFusion,
  retrieveWithContracts,
  searchBM25,
  SYNTHETIC_DOCUMENTS,
} from '../src/index.ts';

test('searchBM25 ranks field-boosted documents and handles exact tag queries', () => {
  const built = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS, { chunkSize: 300, overlap: 30 });

  const bm25Out = searchBM25(built.index, 'varint delta encoding static bm25', 'en', { limit: 5 });
  assert.ok(bm25Out.results.length > 0);
  assert.equal(bm25Out.results[0]!.url, '/en/writing/2026/12/static-bm25-varint-index/');

  const tagOut = searchBM25(built.index, '#vectorize', 'en', { limit: 5 });
  assert.equal(tagOut.matchedTagLabel, 'vectorize');
  assert.equal(tagOut.results[0]!.url, '/en/writing/2026/12/cloudflare-vectorize-vs-ai-search/');
});

test('DeterministicBilingualEmbedder produces reproducible unit-norm vectors and PrecomputedJsonEmbedder enforces fingerprints', async () => {
  const embedder = new DeterministicBilingualEmbedder(256);
  const [v1, v2, unrelated] = await embedder.embed([
    'How do I stop hallucinations with a 0.60 cosine abstention gate?',
    'How do I stop hallucinations with a 0.60 cosine abstention gate?',
    'San Francisco weekend weather forecast and sunny beaches',
  ]);
  assert.equal(v1!.length, 256);
  assert.ok(Math.abs(cosineSimilarity(v1!, v2!) - 1) < 1e-6);
  assert.ok(cosineSimilarity(v1!, unrelated!) < 0.35);

  const pre = new PrecomputedJsonEmbedder({
    provider: 'deterministic-local',
    model: 'char-ngram-concept-v1',
    dimensions: 256,
    vectors: { probe: v1! },
    expectedFingerprint: embedder.fingerprint,
  });
  const [loaded] = await pre.embed(['probe']);
  assert.equal(loaded!.length, 256);

  assert.throws(() => {
    new PrecomputedJsonEmbedder({
      provider: 'ollama',
      model: 'bge-m3',
      dimensions: 1024,
      vectors: {},
      expectedFingerprint: embedder.fingerprint,
    });
  }, /fingerprint mismatch/i);
});

test('rankDenseArticles drops stale contentHash matches without leaking', async () => {
  const built = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS.slice(0, 4), { chunkSize: 300 });
  const embedder = new DeterministicBilingualEmbedder(256);
  const vecs = await embedder.embed(built.passages.map((p) => p.canonicalText));
  const denseEntries = built.passages.map((passage, i) => ({ passage, vector: vecs[i]! }));
  const [qVec] = await embedder.embed(['varint inverted index']);

  const badHashes = new Map(built.passages.map((p) => [p.id, 'stale-hash-value']));
  const ranked = rankDenseArticles(denseEntries, qVec!, 'en', { expectedHashes: badHashes });
  assert.equal(ranked.results.length, 0);
  assert.ok(ranked.staleDroppedCount > 0);
});

test('reciprocalRankFusion combines rankings cleanly using k=60', () => {
  const makeItem = (url: string, title: string, score: number, passage: string) => ({
    url,
    title,
    locale: 'en' as const,
    score,
    bestPassageIndex: 0,
    headingId: 's1',
    headingPath: ['Section'],
    matchedPassage: passage,
    contentHash: 'hash',
    matchedTerms: [],
    matchReason: 'test',
  });

  const bm25 = [
    makeItem('/a/', 'Doc A', 10, 'Passage A1'),
    makeItem('/b/', 'Doc B', 8, 'Passage B1'),
  ];
  const dense = [
    makeItem('/b/', 'Doc B', 0.9, 'Passage B2'),
    makeItem('/c/', 'Doc C', 0.85, 'Passage C1'),
  ];

  const fused = reciprocalRankFusion(bm25, dense, { k: 60, limit: 3 });
  assert.equal(fused[0]!.url, '/b/');
  assert.equal(fused[0]!.matchReason, 'rrf-hybrid');
  assert.ok(fused[0]!.matchedPassage.includes('Passage B1'));
  assert.ok(fused[0]!.matchedPassage.includes('Passage B2'));
});

test('retrieveWithContracts enforces pinning, abstention gate, stale fallback, and 503 outage fallback', async () => {
  const built = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS, { chunkSize: 300, overlap: 30 });
  const embedder = new DeterministicBilingualEmbedder(256);
  const vecs = await embedder.embed(built.passages.map((p) => p.canonicalText));
  const denseEntries = built.passages.map((passage, i) => ({ passage, vector: vecs[i]! }));
  const expectedHashes = new Map(built.passages.map((p) => [p.id, p.contentHash]));
  const contextsByUrl = new Map(built.contexts.map((c) => [c.url, c]));

  // Current-page pinning
  const pinned = await retrieveWithContracts(
    {
      query: '这篇文章讲了什么？',
      locale: 'zh-CN',
      currentPath: '/writing/2026/12/chunk-size-and-gzip-budget/',
    },
    { index: built.index, contextsByUrl, denseEntries, embedder, expectedHashes },
  );
  assert.equal(pinned.decision, 'current-page-pinning');
  assert.equal(pinned.sources.length, 1);
  assert.equal(pinned.sources[0]!.url, '/writing/2026/12/chunk-size-and-gzip-budget/');

  // Out-of-scope abstention
  const oos = await retrieveWithContracts(
    {
      query: 'What is the weather forecast in San Francisco this weekend?',
      locale: 'en',
      strategy: 'hybrid-rrf',
      abstentionThreshold: 0.6,
    },
    { index: built.index, contextsByUrl, denseEntries, embedder, expectedHashes },
  );
  assert.equal(oos.abstained, true);
  assert.equal(oos.decision, 'abstained');
  assert.equal(oos.sources.length, 0);

  // Outage fallback
  const outage = await retrieveWithContracts(
    {
      query: 'varint delta encoding static bm25',
      locale: 'en',
      strategy: 'hybrid-rrf',
    },
    {
      index: built.index,
      contextsByUrl,
      denseEntries,
      embedder: new FailingEmbedder(503),
      expectedHashes,
    },
  );
  assert.equal(outage.decision, 'vector-outage-fallback');
  assert.ok(outage.sources.length > 0);
});
