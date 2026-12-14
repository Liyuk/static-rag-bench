import type { Locale, PassageRecord, SearchResultItem } from '../types.ts';

export function cosineSimilarity(left: readonly number[], right: readonly number[]): number {
  if (left.length !== right.length || left.length === 0) {
    throw new Error(`Embedding vector dimension mismatch (${left.length} vs ${right.length}).`);
  }
  let dot = 0;
  let leftSq = 0;
  let rightSq = 0;
  for (let i = 0; i < left.length; i += 1) {
    const a = left[i]!;
    const b = right[i]!;
    dot += a * b;
    leftSq += a * a;
    rightSq += b * b;
  }
  const denom = Math.sqrt(leftSq) * Math.sqrt(rightSq);
  return denom === 0 ? 0 : dot / denom;
}

export interface DensePassageEntry {
  passage: PassageRecord;
  vector: number[];
}

export interface DenseRankOptions {
  limit?: number;
  topPassagesK?: number;
  expectedHashes?: ReadonlyMap<string, string>;
  minScore?: number;
}

export interface DenseRankOutput {
  results: SearchResultItem[];
  bestScore: number | null;
  staleDroppedCount: number;
}

export function rankDenseArticles(
  entries: readonly DensePassageEntry[],
  queryVector: readonly number[],
  locale: Locale,
  options: DenseRankOptions = {},
): DenseRankOutput {
  const limit = options.limit ?? 20;
  const topPassagesK = options.topPassagesK ?? 50;
  const minScore = options.minScore ?? Number.NEGATIVE_INFINITY;

  const passageMatches: Array<{ passage: PassageRecord; score: number }> = [];
  for (const entry of entries) {
    if (entry.passage.locale !== locale) continue;
    const score = cosineSimilarity(queryVector, entry.vector);
    passageMatches.push({ passage: entry.passage, score });
  }

  passageMatches.sort(
    (a, b) =>
      b.score - a.score || a.passage.documentTitle.localeCompare(b.passage.documentTitle),
  );

  const candidatePool = passageMatches.slice(0, topPassagesK);
  let staleDroppedCount = 0;
  let bestScore = Number.NEGATIVE_INFINITY;
  const bestByArticle = new Map<string, { passage: PassageRecord; score: number }>();

  for (const match of candidatePool) {
    if (options.expectedHashes) {
      const expected = options.expectedHashes.get(match.passage.id);
      if (!expected || expected !== match.passage.contentHash) {
        staleDroppedCount += 1;
        continue;
      }
    }

    if (match.score > bestScore) {
      bestScore = match.score;
    }

    if (match.score < minScore) continue;

    const existing = bestByArticle.get(match.passage.documentUrl);
    if (!existing || match.score > existing.score) {
      bestByArticle.set(match.passage.documentUrl, match);
    }
  }

  const sortedArticles = [...bestByArticle.values()]
    .sort((a, b) => b.score - a.score || a.passage.documentTitle.localeCompare(b.passage.documentTitle))
    .slice(0, limit);

  const results: SearchResultItem[] = sortedArticles.map(({ passage, score }, idx) => ({
    url: passage.documentUrl,
    title: passage.documentTitle,
    locale: passage.locale,
    score: Number(score.toFixed(4)),
    vectorScore: Number(score.toFixed(4)),
    vectorRank: idx + 1,
    bestPassageIndex: passage.passageIndex,
    headingId: passage.headingId,
    headingPath: passage.headingPath,
    matchedPassage: passage.text,
    contentHash: passage.contentHash,
    matchedTerms: [],
    matchReason: 'dense-cosine',
  }));

  return {
    results,
    bestScore: bestScore === Number.NEGATIVE_INFINITY ? null : Number(bestScore.toFixed(4)),
    staleDroppedCount,
  };
}
