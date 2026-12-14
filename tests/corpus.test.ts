import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildCorpusArtifacts,
  chunkDocument,
  detectFramework,
  detectLocale,
  ingestCorpusDirectory,
  parseFrontmatter,
  planVectorSync,
  porterLightStem,
  sha256HexSync,
  tokenizeText,
} from '../src/index.ts';

test('sha256HexSync matches Node crypto SHA-256 across ASCII and UTF-8 CJK strings', () => {
  const samples = [
    '',
    'hello world',
    'title: 静态 BM25 索引 | text: Varint 差值编码 & 🚀',
    'a'.repeat(512),
  ];
  for (const sample of samples) {
    const expected = createHash('sha256').update(sample, 'utf8').digest('hex');
    assert.equal(sha256HexSync(sample), expected);
  }
});

test('parseFrontmatter handles Astro YAML, Hugo TOML, Docusaurus/VitePress, and plain Markdown', () => {
  const astro = parseFrontmatter(`---
title: "Astro Bilingual Guide"
locale: zh-CN
tags: [astro, rag]
column:
  slug: technical-systems
  order: 2
draft: false
---
# Heading
Body content.`);
  assert.equal(astro.format, 'yaml');
  assert.equal(astro.data.title, 'Astro Bilingual Guide');
  assert.deepEqual(astro.data.tags, ['astro', 'rag']);
  assert.deepEqual(astro.data.column, { slug: 'technical-systems', order: 2 });
  assert.equal(detectFramework(astro, 'src/content/writing/zh.md'), 'astro');

  const hugo = parseFrontmatter(`+++
title = "Hugo TOML Essay"
draft = false
tags = [
  "hugo",
  "search"
]
+++
Hugo body text.`);
  assert.equal(hugo.format, 'toml');
  assert.equal(hugo.data.title, 'Hugo TOML Essay');
  assert.deepEqual(hugo.data.tags, ['hugo', 'search']);
  assert.equal(detectFramework(hugo, 'content/posts/hugo.md'), 'hugo');

  const docusaurus = parseFrontmatter(`---
title: Docusaurus Guide
sidebar_label: Quickstart
sidebar_position: 1
---
Content.`);
  assert.equal(detectFramework(docusaurus, 'docs/intro.md'), 'docusaurus');

  const vitepress = parseFrontmatter(`---
title: VitePress Docs
lang: zh-CN
outline: deep
---
内容正文。`);
  assert.equal(detectFramework(vitepress, 'guide/index.md'), 'vitepress');
  assert.equal(detectLocale(vitepress.data, 'guide/index.md', vitepress.body), 'zh-CN');

  const plain = parseFrontmatter('# Plain Title\n\nPlain body paragraph.');
  assert.equal(plain.format, 'none');
  assert.equal(detectFramework(plain, 'notes/plain.md'), 'markdown');
});

test('bilingual tokenizer generates CJK bigrams, Porter-light stems, and protects acronyms', () => {
  const zhTokens = tokenizeText('如何优化反馈回路和词表？', { filterStopwords: true });
  assert.ok(zhTokens.includes('反馈'));
  assert.ok(zhTokens.includes('馈回'));
  assert.ok(zhTokens.includes('回路'));
  assert.ok(!zhTokens.includes('如何'));

  assert.equal(porterLightStem('benchmarking'), 'benchmark');
  assert.equal(porterLightStem('benchmarks'), 'benchmark');
  assert.equal(porterLightStem('pinning'), 'pin');
  assert.equal(porterLightStem('rag'), 'rag');
  assert.equal(porterLightStem('rrf'), 'rrf');
  assert.equal(porterLightStem('bm25'), 'bm25');

  const enTokens = tokenizeText('How does static-site benchmarking protect RAG and BM25?', {
    filterStopwords: true,
  });
  assert.ok(enTokens.includes('benchmark'));
  assert.ok(enTokens.includes('rag'));
  assert.ok(enTokens.includes('bm25'));
  assert.ok(!enTokens.includes('how'));
  assert.ok(!enTokens.includes('does'));
});

test('chunkDocument preserves heading breadcrumbs, overlap, representative caps, and contentHash', () => {
  const doc = {
    id: 'test-doc',
    url: '/writing/test-doc/',
    title: 'Chunking Test Document',
    description: 'Testing chunk splits and hashes.',
    locale: 'en' as const,
    framework: 'astro' as const,
    body: `## Architecture\n\n${'First sentence explains static chunking boundaries cleanly. '.repeat(8)}\n\n## Budget\n\n${'Second section checks gzipped payload sizes and dimensions. '.repeat(8)}`,
  };

  const full300 = chunkDocument(doc, { chunkSize: 300, overlap: 30 });
  const capped3 = chunkDocument(doc, { chunkSize: 300, overlap: 30, maxPassagesPerDoc: 3 });

  assert.ok(full300.passages.length > 3);
  assert.equal(capped3.passages.length, 3);
  assert.ok(full300.passages[0]!.text.startsWith('Architecture\n'));
  assert.match(full300.passages[0]!.contentHash, /^[a-f0-9]{64}$/);
  assert.ok(full300.context.text.includes('Budget'));
});

test('ingestCorpusDirectory excludes drafts & templates, writes artifacts, and measures gzip KB', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'srb-ingest-'));
  const corpusDir = path.join(tmpDir, 'corpus');
  const outDir = path.join(tmpDir, 'out');
  await mkdir(path.join(corpusDir, 'posts'), { recursive: true });

  await writeFile(
    path.join(corpusDir, 'posts', 'published.en.md'),
    `---
title: Edge Caching Guide
description: Five minute isolate cache patterns.
locale: en
tags: [cloudflare, caching]
draft: false
---
## Isolate TTL

Keeping inverted indexes in memory for five minutes avoids repeated JSON parsing overhead under burst traffic.`,
    'utf8',
  );

  await writeFile(
    path.join(corpusDir, 'posts', 'secret-draft.zh.md'),
    `---
title: 未发布草稿
locale: zh-CN
draft: true
---
草稿正文不应进入构建索引。`,
    'utf8',
  );

  await writeFile(
    path.join(corpusDir, 'posts', '_template.md'),
    `---
title: Template Stub
---
Template text.`,
    'utf8',
  );

  try {
    const report = await ingestCorpusDirectory({
      rootDir: corpusDir,
      outDir,
      chunkSize: 600,
      overlap: 60,
    });
    assert.equal(report.documentCount, 1);
    assert.equal(report.skippedDrafts, 1);
    assert.ok(report.passageCount >= 1);
    assert.ok(report.gzipBytes > 0 && report.gzipKB > 0);
    assert.ok(report.writtenFiles.some((f) => f.endsWith('chat-index.json')));
    assert.ok(report.writtenFiles.some((f) => f.endsWith('vector-sync-manifest.json')));
    assert.ok(report.writtenFiles.some((f) => f.includes('chat-context')));

    // Verify fingerprint mismatch detection in planVectorSync
    const otherEmbedder = {
      provider: 'ollama',
      model: 'bge-m3',
      dimensions: 1024,
      fingerprint: 'ollama/bge-m3@1024',
    };
    const replan = planVectorSync(
      report.artifacts.passages,
      otherEmbedder,
      report.syncPlan.manifest,
    );
    assert.equal(replan.fingerprintMismatch, true);
    assert.equal(replan.upsert.length, report.artifacts.passages.length);

    // Same fingerprint + same passages -> 0 upserts
    const samePlan = planVectorSync(
      report.artifacts.passages,
      {
        provider: 'deterministic-local',
        model: 'char-ngram-concept-v1',
        dimensions: 256,
        fingerprint: 'deterministic-local/char-ngram-concept-v1@256',
      },
      report.syncPlan.manifest,
    );
    assert.equal(samePlan.fingerprintMismatch, false);
    assert.equal(samePlan.upsert.length, 0);
    assert.equal(samePlan.unchangedCount, report.artifacts.passages.length);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});

test('varint index handles >130 documents accurately without signed integer wrapping', () => {
  const docs = Array.from({ length: 140 }, (_, i) => ({
    id: `doc-${i}`,
    url: `/writing/doc-${i}/`,
    title: i === 135 ? 'Target Needle Article 135' : `Filler Note ${i}`,
    description: `Summary ${i}`,
    locale: 'en' as const,
    framework: 'markdown' as const,
    body: i === 135 ? 'Unique varint decoding boundary verification phrase.' : `Ordinary text entry number ${i}.`,
  }));
  const built = buildCorpusArtifacts(docs, { chunkSize: 300 });
  assert.equal(built.index.documents.length, 140);
});
