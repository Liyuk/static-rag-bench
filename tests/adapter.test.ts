import assert from 'node:assert/strict';
import test from 'node:test';
import { handleChatRequest } from '../adapters/cloudflare-pages/chat.ts';
import {
  buildCorpusArtifacts,
  DeterministicBilingualEmbedder,
  SYNTHETIC_DOCUMENTS,
} from '../src/index.ts';

function createMockAssets(built: ReturnType<typeof buildCorpusArtifacts>) {
  return {
    async fetch(req: Request): Promise<Response> {
      const { pathname } = new URL(req.url);
      if (pathname === '/chat-index/en.json') {
        return Response.json(built.indexesByLocale.en);
      }
      if (pathname === '/chat-index/zh-CN.json') {
        return Response.json(built.indexesByLocale['zh-CN']);
      }
      if (pathname.startsWith('/chat-context/')) {
        const docUrl = `${pathname.replace(/^\/chat-context/, '').replace(/\.json$/, '')}/`;
        const ctx = built.contexts.find((c) => c.url === docUrl);
        if (ctx) return Response.json(ctx);
      }
      return new Response('Not found', { status: 404 });
    },
  };
}

test('Cloudflare Pages adapter enforces origin, method, static $0 mode, current-page pinning, and stale hash fallback', async () => {
  const built = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS, { chunkSize: 300, overlap: 30 });
  const assets = createMockAssets(built);

  // Reject GET
  const getRes = await handleChatRequest(
    new Request('https://example.com/api/chat', { method: 'GET' }),
    { ASSETS: assets },
  );
  assert.equal(getRes.status, 405);

  // Reject cross-origin POST
  const corsRes = await handleChatRequest(
    new Request('https://example.com/api/chat', {
      method: 'POST',
      headers: { origin: 'https://evil.example', 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'test', locale: 'en' }),
    }),
    { ASSETS: assets },
  );
  assert.equal(corsRes.status, 403);

  // Static-only $0 mode query
  const staticRes = await handleChatRequest(
    new Request('https://example.com/api/chat', {
      method: 'POST',
      headers: { origin: 'https://example.com', 'content-type': 'application/json' },
      body: JSON.stringify({
        question: 'varint delta encoding static bm25',
        locale: 'en',
        dryRun: true,
      }),
    }),
    { ASSETS: assets },
  );
  assert.equal(staticRes.status, 200);
  const staticBody = (await staticRes.json()) as {
    mode: string;
    decision: string;
    sources: Array<{ url: string }>;
  };
  assert.equal(staticBody.mode, 'static-only');
  assert.equal(staticBody.sources[0]?.url, '/en/writing/2026/12/static-bm25-varint-index/');

  // Current-page pinning via /chat-context/*.json
  const pinRes = await handleChatRequest(
    new Request('https://example.com/api/chat', {
      method: 'POST',
      headers: { origin: 'https://example.com', 'content-type': 'application/json' },
      body: JSON.stringify({
        question: 'What does this article say about varints?',
        locale: 'en',
        currentPath: '/en/writing/2026/12/static-bm25-varint-index/',
        dryRun: true,
      }),
    }),
    { ASSETS: assets },
  );
  const pinBody = (await pinRes.json()) as { decision: string; sources: Array<{ url: string }> };
  assert.equal(pinBody.decision, 'current-page-pinning');
  assert.equal(pinBody.sources.length, 1);

  // Hybrid Vectorize mode with stale hash rejection falling back to BM25
  const embedder = new DeterministicBilingualEmbedder(256);
  const targetPassage = built.passages.find(
    (p) => p.documentUrl === '/en/writing/2026/12/static-bm25-varint-index/',
  )!;
  const staleRes = await handleChatRequest(
    new Request('https://example.com/api/chat', {
      method: 'POST',
      headers: { origin: 'https://example.com', 'content-type': 'application/json' },
      body: JSON.stringify({
        question: 'varint delta encoding static bm25',
        locale: 'en',
        dryRun: true,
      }),
    }),
    {
      ASSETS: assets,
      AI: {
        async run(_model, input) {
          return { data: await embedder.embed(input.text) };
        },
      },
      VECTOR_INDEX: {
        async query() {
          return {
            matches: [
              {
                score: 0.92,
                metadata: {
                  url: targetPassage.documentUrl,
                  passageIndex: targetPassage.passageIndex,
                  contentHash: 'outdated-poisoned-hash',
                },
              },
            ],
          };
        },
      },
    },
  );
  const staleBody = (await staleRes.json()) as {
    decision: string;
    staleDroppedCount: number;
    sources: Array<{ url: string }>;
  };
  assert.equal(staleBody.decision, 'stale-hash-fallback');
  assert.equal(staleBody.staleDroppedCount, 1);
  assert.ok(staleBody.sources.length > 0);
});
