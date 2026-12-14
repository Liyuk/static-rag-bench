import { buildCanonicalPassageText } from '../../src/corpus/chunker.ts';
import { sha256HexSync } from '../../src/corpus/sha256.ts';
import { isCurrentPageQuestion, isShortTopicQuery, searchBM25 } from '../../src/retrieval/bm25.ts';
import { reciprocalRankFusion } from '../../src/retrieval/hybrid.ts';
import type { CompactChatIndex, Locale, SearchResultItem } from '../../src/types.ts';

export interface EdgeAssetsBinding {
  fetch(request: Request): Promise<Response>;
}

export interface EdgeAiBinding {
  run(model: string, input: { text: string[] }): Promise<{ data?: number[][] }>;
}

export interface EdgeVectorizeBinding {
  query(
    vector: number[],
    options: { topK: number; namespace?: string; returnMetadata?: 'all' | 'indexed' | 'none' },
  ): Promise<{
    matches?: Array<{
      id?: string;
      score: number;
      metadata?: {
        url?: string;
        title?: string;
        passageIndex?: number;
        contentHash?: string;
      };
    }>;
  }>;
}

export interface CloudflareChatEnv {
  ASSETS: EdgeAssetsBinding;
  AI?: EdgeAiBinding;
  VECTOR_INDEX?: EdgeVectorizeBinding;
  VECTOR_MODEL?: string;
  ABSTENTION_THRESHOLD?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  INDEX_PATH_PREFIX?: string;
}

const MAX_BODY_BYTES = 8_000;
const MAX_QUESTION_LENGTH = 600;
const MAX_CONTEXT_LENGTH = 5_000;
const INDEX_CACHE_TTL_MS = 5 * 60_000;
const DEFAULT_VECTOR_MODEL = '@cf/baai/bge-m3';
const DEFAULT_ABSTENTION_THRESHOLD = 0.6;

interface CachedIndexEntry {
  index: CompactChatIndex;
  expiresAt: number;
}

const indexCache = new WeakMap<EdgeAssetsBinding, Map<Locale, CachedIndexEntry>>();

function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  });
}

function errorResponse(code: string, message: string, status: number): Response {
  return jsonResponse({ error: { code, message } }, status);
}

async function loadLocaleIndex(
  assets: EdgeAssetsBinding,
  requestUrl: string,
  locale: Locale,
  prefix = '/chat-index',
): Promise<CompactChatIndex | undefined> {
  const byAssets = indexCache.get(assets) ?? new Map<Locale, CachedIndexEntry>();
  const cached = byAssets.get(locale);
  if (cached && cached.expiresAt > Date.now()) return cached.index;

  const targetUrl = new URL(`${prefix}/${locale}.json`, requestUrl);
  const response = await assets.fetch(new Request(targetUrl));
  if (!response.ok) return undefined;
  const parsed = (await response.json()) as CompactChatIndex;
  if (!Array.isArray(parsed?.documents) || typeof parsed?.postings !== 'string') {
    return undefined;
  }
  byAssets.set(locale, { index: parsed, expiresAt: Date.now() + INDEX_CACHE_TTL_MS });
  indexCache.set(assets, byAssets);
  return parsed;
}

async function resolveCurrentPageSource(
  index: CompactChatIndex,
  question: string,
  currentPath: string | undefined,
  locale: Locale,
  requestUrl: string,
  assets: EdgeAssetsBinding,
): Promise<SearchResultItem | undefined> {
  if (!currentPath || !isCurrentPageQuestion(question)) return undefined;
  try {
    const reqOrigin = new URL(requestUrl).origin;
    const target = new URL(currentPath, requestUrl);
    if (target.origin !== reqOrigin) return undefined;
    const normalizedPath = target.pathname.endsWith('/') ? target.pathname : `${target.pathname}/`;
    const doc = index.documents.find((d) => d.url === normalizedPath && d.locale === locale);
    if (!doc) return undefined;

    let fullText: string | undefined;
    try {
      const ctxPath = `/chat-context${doc.url.replace(/\/$/u, '')}.json`;
      const res = await assets.fetch(new Request(new URL(ctxPath, requestUrl)));
      if (res.ok) {
        const ctx = (await res.json()) as {
          title?: string;
          url?: string;
          locale?: string;
          text?: string;
        };
        if (
          ctx.title === doc.title &&
          ctx.url === doc.url &&
          ctx.locale === doc.locale &&
          typeof ctx.text === 'string'
        ) {
          fullText = ctx.text;
        }
      }
    } catch {
      // Fallback to static excerpts when /chat-context JSON is unavailable
    }

    const text = (fullText || doc.excerpts.join('\n\n')).slice(0, MAX_CONTEXT_LENGTH);
    return {
      url: doc.url,
      title: doc.title,
      locale: doc.locale,
      score: 1,
      bestPassageIndex: 0,
      headingId: doc.headingIds[0] ?? 'full-article',
      headingPath: ['Current Page Context'],
      matchedPassage: text,
      contentHash: doc.passageHashes[0] ?? '',
      matchedTerms: [],
      matchReason: 'current-page-pinning',
    };
  } catch {
    return undefined;
  }
}

async function queryVectorizeWithHashGuard(
  index: CompactChatIndex,
  question: string,
  locale: Locale,
  threshold: number,
  env: CloudflareChatEnv,
): Promise<{
  available: boolean;
  bestScore: number | null;
  staleDroppedCount: number;
  sources: SearchResultItem[];
}> {
  if (!env.AI || !env.VECTOR_INDEX) {
    return { available: false, bestScore: null, staleDroppedCount: 0, sources: [] };
  }
  try {
    const model = env.VECTOR_MODEL || DEFAULT_VECTOR_MODEL;
    const embedding = await env.AI.run(model, { text: [question] });
    const vector = embedding?.data?.[0];
    if (!Array.isArray(vector) || vector.length === 0) {
      return { available: false, bestScore: null, staleDroppedCount: 0, sources: [] };
    }

    const vectorResult = await env.VECTOR_INDEX.query(vector, {
      topK: 50,
      namespace: locale,
      returnMetadata: 'all',
    });

    const docsByUrl = new Map(
      index.documents.filter((d) => d.locale === locale).map((d) => [d.url, d]),
    );
    const bestByArticle = new Map<string, { item: SearchResultItem; score: number }>();
    let bestScore = Number.NEGATIVE_INFINITY;
    let staleDroppedCount = 0;

    for (const match of vectorResult.matches ?? []) {
      const url = match.metadata?.url;
      const passageIndex = match.metadata?.passageIndex;
      const doc = url ? docsByUrl.get(url) : undefined;
      const excerpt =
        doc && typeof passageIndex === 'number' && Number.isInteger(passageIndex)
          ? doc.excerpts[passageIndex]
          : undefined;

      if (!doc || typeof excerpt !== 'string') {
        staleDroppedCount += 1;
        continue;
      }

      const expectedHash =
        doc.passageHashes?.[passageIndex!] ??
        sha256HexSync(buildCanonicalPassageText(doc.title, excerpt));

      if (!match.metadata?.contentHash || match.metadata.contentHash !== expectedHash) {
        staleDroppedCount += 1;
        continue;
      }

      if (match.score > bestScore) {
        bestScore = match.score;
      }
      if (match.score < threshold) continue;

      const existing = bestByArticle.get(doc.url);
      if (!existing || match.score > existing.score) {
        bestByArticle.set(doc.url, {
          score: match.score,
          item: {
            url: doc.url,
            title: doc.title,
            locale: doc.locale,
            score: Number(match.score.toFixed(4)),
            vectorScore: Number(match.score.toFixed(4)),
            bestPassageIndex: passageIndex!,
            headingId: doc.headingIds?.[passageIndex!] ?? 'intro',
            headingPath: doc.headingPaths?.[passageIndex!] ?? [],
            matchedPassage: excerpt,
            contentHash: expectedHash,
            matchedTerms: [],
            matchReason: 'vectorize-cosine',
          },
        });
      }
    }

    const sorted = [...bestByArticle.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 20)
      .map((entry, idx) => ({ ...entry.item, vectorRank: idx + 1 }));

    const allRejectedAsStale = staleDroppedCount > 0 && bestScore === Number.NEGATIVE_INFINITY;
    return {
      available: !allRejectedAsStale,
      bestScore: bestScore === Number.NEGATIVE_INFINITY ? null : Number(bestScore.toFixed(4)),
      staleDroppedCount,
      sources: sorted,
    };
  } catch {
    return { available: false, bestScore: null, staleDroppedCount: 0, sources: [] };
  }
}

export async function handleChatRequest(
  request: Request,
  env: CloudflareChatEnv,
  fetcher: typeof fetch = fetch,
): Promise<Response> {
  if (request.method !== 'POST') {
    return errorResponse('METHOD_NOT_ALLOWED', 'Use POST to query the RAG endpoint.', 405);
  }

  const origin = request.headers.get('origin');
  const reqUrl = new URL(request.url);
  if (!origin || origin !== reqUrl.origin) {
    return errorResponse('ORIGIN_NOT_ALLOWED', 'Cross-origin requests are disabled.', 403);
  }

  let bodyText: string;
  try {
    bodyText = await request.text();
  } catch {
    return errorResponse('INVALID_REQUEST', 'Unable to read request payload.', 400);
  }
  if (new TextEncoder().encode(bodyText).byteLength > MAX_BODY_BYTES) {
    return errorResponse('PAYLOAD_TOO_LARGE', 'Request exceeds 8KB limit.', 400);
  }

  let payload: { question?: unknown; locale?: unknown; currentPath?: unknown; dryRun?: unknown };
  try {
    payload = JSON.parse(bodyText) as typeof payload;
  } catch {
    return errorResponse('INVALID_JSON', 'Invalid JSON body.', 400);
  }

  const question = typeof payload.question === 'string' ? payload.question.trim() : '';
  const locale = payload.locale === 'zh-CN' || payload.locale === 'en' ? payload.locale : null;
  const currentPath =
    typeof payload.currentPath === 'string' ? payload.currentPath.slice(0, 300) : undefined;

  if (!question || question.length > MAX_QUESTION_LENGTH || !locale) {
    return errorResponse('INVALID_REQUEST', 'Provide valid question and locale (zh-CN | en).', 400);
  }

  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') {
    return errorResponse('ASSETS_UNAVAILABLE', 'Static ASSETS binding is missing.', 503);
  }

  const index = await loadLocaleIndex(env.ASSETS, request.url, locale, env.INDEX_PATH_PREFIX);
  if (!index) {
    return errorResponse('INDEX_UNAVAILABLE', 'Static chat index not found.', 503);
  }

  const threshold = Number(env.ABSTENTION_THRESHOLD ?? DEFAULT_ABSTENTION_THRESHOLD);
  const currentPin = await resolveCurrentPageSource(
    index,
    question,
    currentPath,
    locale,
    request.url,
    env.ASSETS,
  );

  let mode: 'static-only' | 'hybrid-rrf' = env.AI && env.VECTOR_INDEX ? 'hybrid-rrf' : 'static-only';
  let decision = 'standard-retrieval';
  let staleDroppedCount = 0;
  let sources: SearchResultItem[] = [];

  if (currentPin) {
    decision = 'current-page-pinning';
    sources = [currentPin];
  } else if (isCurrentPageQuestion(question) && currentPath) {
    decision = 'abstained';
    sources = [];
  } else {
    const bm25Out = searchBM25(index, question, locale, { limit: 20 });
    const vectorOut = await queryVectorizeWithHashGuard(index, question, locale, threshold, env);
    staleDroppedCount = vectorOut.staleDroppedCount;

    if (!vectorOut.available) {
      mode = 'static-only';
      decision =
        staleDroppedCount > 0 ? 'stale-hash-fallback' : env.VECTOR_INDEX ? 'vector-outage-fallback' : 'static-bm25';
      sources = bm25Out.results.slice(0, 4);
    } else if ((vectorOut.bestScore ?? Number.NEGATIVE_INFINITY) >= threshold) {
      decision = bm25Out.matchedTagLabel ? 'tag-browse-bypass' : 'hybrid-rrf';
      sources = reciprocalRankFusion(bm25Out.results, vectorOut.sources, { k: 60, limit: 4 });
    } else if (
      (bm25Out.matchedTagLabel || isShortTopicQuery(question)) &&
      bm25Out.results.length > 0
    ) {
      decision = bm25Out.matchedTagLabel ? 'tag-browse-bypass' : 'short-topic-bypass';
      sources = bm25Out.results.slice(0, 4);
    } else {
      decision = 'abstained';
      sources = [];
    }
  }

  if (sources.length === 0) {
    return jsonResponse({
      mode,
      decision,
      abstained: true,
      staleDroppedCount,
      answer:
        locale === 'en'
          ? 'I could not find enough published evidence on this site to answer that question.'
          : '我在本站已发布内容中没有找到足够依据来回答这个问题。',
      sources: [],
    });
  }

  if (!env.GEMINI_API_KEY || payload.dryRun === true) {
    return jsonResponse({
      mode,
      decision,
      abstained: false,
      staleDroppedCount,
      sources: sources.map(({ title, url, headingId, score, matchReason, matchedPassage }) => ({
        title,
        url,
        headingId,
        score,
        matchReason,
        excerpt: matchedPassage.slice(0, 400),
      })),
    });
  }

  let remaining = MAX_CONTEXT_LENGTH;
  const bounded = sources
    .map((source, idx) => {
      if (remaining <= 0) return null;
      const prefix = `[S${idx + 1}] ${source.title}\n${source.url}\n`;
      const take = Math.max(0, remaining - prefix.length);
      if (take <= 0) return null;
      const text = source.matchedPassage.slice(0, take);
      remaining -= prefix.length + text.length + 2;
      return `${prefix}${text}`;
    })
    .filter(Boolean)
    .join('\n\n');

  const geminiModel = env.GEMINI_MODEL || 'gemini-2.5-flash';
  const genRes = await fetcher(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(geminiModel)}:generateContent`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': env.GEMINI_API_KEY,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text:
                locale === 'en'
                  ? 'Answer strictly using the provided site excerpts. Refuse if evidence is insufficient. Do not fabricate URLs.'
                  : '仅依据提供的本站文章片段作答，证据不足请直接说明，禁止编造链接。',
            },
          ],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Question: ${question}\n\nPublished excerpts:\n${bounded}` }],
          },
        ],
        generationConfig: { maxOutputTokens: 512, temperature: 0.2 },
      }),
    },
  );

  if (!genRes.ok) {
    return errorResponse('MODEL_UNAVAILABLE', 'Upstream generation model failed.', 502);
  }
  const generated = (await genRes.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const answer = (generated.candidates?.[0]?.content?.parts ?? [])
    .map((p) => p.text ?? '')
    .join('')
    .trim();

  return jsonResponse({
    mode,
    decision,
    abstained: false,
    staleDroppedCount,
    answer,
    sources: sources.map(({ title, url, headingId, score, matchReason }) => ({
      title,
      url,
      headingId,
      score,
      matchReason,
    })),
  });
}

export const onRequest = ({ request, env }: { request: Request; env: CloudflareChatEnv }) =>
  handleChatRequest(request, env, fetch);
