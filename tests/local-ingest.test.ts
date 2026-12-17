import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkDocument,
  CLOUDFLARE_PAGES_MAX_ASSET_BYTES,
  DeterministicBilingualEmbedder,
  estimateGzipBytesFallback,
  ingestBrowserMarkdownFiles,
  isSupportedMarkdownFileName,
  measureBrowserIndexFootprint,
  parseBrowserMarkdownFiles,
  retrieveWithContracts,
} from '../src/index.ts';

test('chunkDocument supports heading, fixed, and sliding modes distinctly', () => {
  const doc = {
    id: 'mode-test',
    url: '/writing/mode-test/',
    title: 'Chunk Mode Tradeoffs',
    description: 'Comparing fixed, heading, and sliding windows.',
    locale: 'en' as const,
    framework: 'markdown' as const,
    body: [
      '## Alpha Section',
      '',
      'Alpha discusses varint posting lists and compact delta offsets across static JSON indexes. '.repeat(4),
      '',
      '## Beta Section',
      '',
      'Beta explains cosine abstention thresholds and Cloudflare Pages static asset ceilings. '.repeat(4),
    ].join('\n'),
  };

  const heading = chunkDocument(doc, { chunkSize: 160, overlap: 30, chunkMode: 'heading' });
  const fixed = chunkDocument(doc, { chunkSize: 160, overlap: 30, chunkMode: 'fixed' });
  const sliding = chunkDocument(doc, { chunkSize: 160, overlap: 40, chunkMode: 'sliding' });

  assert.ok(heading.passages.length >= 2);
  assert.ok(fixed.passages.length >= 2);
  assert.ok(sliding.passages.length >= fixed.passages.length);
  assert.equal(heading.passages[0]?.headingId, 'alpha-section');
  assert.ok(sliding.passages.every((p) => p.charLength <= 160));
  assert.ok(fixed.passages.every((p) => p.charLength <= 160));
});

test('ingestBrowserMarkdownFiles parses .md/.mdx/.txt, measures 25 MiB ceiling, and powers live BM25 + Hybrid RRF queries', async () => {
  assert.equal(isSupportedMarkdownFileName('notes.md'), true);
  assert.equal(isSupportedMarkdownFileName('guide.MDX'), true);
  assert.equal(isSupportedMarkdownFileName('readme.txt'), true);
  assert.equal(isSupportedMarkdownFileName('image.png'), false);

  const sampleFiles = [
    {
      name: 'ignored.png',
      content: 'binary-placeholder',
    },
    {
      name: 'edge-cache.mdx',
      content: `---
title: Cloudflare Isolate Cache Patterns
tags: [cloudflare, bm25]
draft: true
---
import Callout from './Callout.astro'

## Isolate Memory

Pinning the compact inverted index in Worker memory avoids repeated JSON parsing under burst traffic.`,
    },
    {
      name: 'cjk-notes.md',
      content: `# 中文静态站检索实验

## 双字词切分

在无外部词典条件下，汉字重叠双字词结合 Varint 倒排压缩可以把索引控制在 25 MiB 静态资源上限之内。`,
    },
    {
      name: 'plain-notes.txt',
      content: `Quick plain text note about hybrid reciprocal rank fusion k=60 and abstention gating at 0.60 cosine.`,
    },
  ];

  const parsed = parseBrowserMarkdownFiles(sampleFiles);
  assert.equal(parsed.documents.length, 3);
  assert.deepEqual(parsed.skippedFiles, ['ignored.png']);

  const embedder = new DeterministicBilingualEmbedder(256);
  const bundle = await ingestBrowserMarkdownFiles(sampleFiles, {
    chunkMode: 'sliding',
    chunkSize: 180,
    embedder,
  });

  assert.equal(bundle.chunkMode, 'sliding');
  assert.equal(bundle.documents.length, 3);
  assert.ok(bundle.artifacts.passages.length >= 3);
  assert.equal(bundle.footprint.cfAssetLimitBytes, CLOUDFLARE_PAGES_MAX_ASSET_BYTES);
  assert.ok(bundle.footprint.rawBytes > 0);
  assert.ok(bundle.footprint.gzipBytes > 0 && bundle.footprint.gzipBytes < bundle.footprint.rawBytes);
  assert.equal(bundle.footprint.withinCfAssetLimit, true);
  assert.ok(estimateGzipBytesFallback(10_000) < 10_000);

  const footprintCheck = await measureBrowserIndexFootprint(bundle.index);
  assert.equal(footprintCheck.rawBytes, bundle.footprint.rawBytes);

  // Live EN query over BYO corpus
  const enHybrid = await retrieveWithContracts(
    {
      query: 'compact inverted index Worker memory',
      locale: 'en',
      strategy: 'hybrid-rrf',
      abstentionThreshold: 0.45,
      limit: 3,
    },
    {
      index: bundle.index,
      contextsByUrl: bundle.contextsByUrl,
      denseEntries: bundle.denseEntries,
      embedder,
      expectedHashes: bundle.expectedHashes,
    },
  );
  assert.equal(enHybrid.abstained, false);
  assert.ok(enHybrid.sources.some((s) => s.url.includes('edge-cache')));

  // Live ZH query over BYO corpus
  const zhBm25 = await retrieveWithContracts(
    {
      query: '汉字双字词倒排压缩',
      locale: 'zh-CN',
      strategy: 'bm25',
      limit: 3,
    },
    {
      index: bundle.index,
      contextsByUrl: bundle.contextsByUrl,
      denseEntries: bundle.denseEntries,
      embedder,
      expectedHashes: bundle.expectedHashes,
    },
  );
  assert.equal(zhBm25.abstained, false);
  assert.ok(zhBm25.sources.some((s) => s.title.includes('中文静态站检索实验')));
});
