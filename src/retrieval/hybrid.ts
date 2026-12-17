import type { SearchResultItem } from '../types.ts';

export interface RRFOptions {
  k?: number;
  limit?: number;
}

export function reciprocalRankFusion(
  bm25Ranking: readonly SearchResultItem[],
  denseRanking: readonly SearchResultItem[],
  options: RRFOptions = {},
): SearchResultItem[] {
  const k = options.k ?? 60;
  const limit = options.limit ?? 4;

  const fused = new Map<string, SearchResultItem>();

  bm25Ranking.forEach((item, index) => {
    const rank = index + 1;
    const contribution = 1 / (k + rank);
    fused.set(item.url, {
      ...item,
      bm25Rank: rank,
      bm25Score: item.bm25Score ?? item.score,
      rrfScore: contribution,
      score: contribution,
      matchReason: 'rrf-bm25-only',
    });
  });

  denseRanking.forEach((item, index) => {
    const rank = index + 1;
    const contribution = 1 / (k + rank);
    const existing = fused.get(item.url);
    if (existing) {
      const combinedEvidence =
        existing.matchedPassage === item.matchedPassage
          ? existing.matchedPassage
          : `${existing.matchedPassage}\n\n${item.matchedPassage}`;
      const newRrf = (existing.rrfScore ?? 0) + contribution;
      fused.set(item.url, {
        ...existing,
        vectorRank: rank,
        vectorScore: item.vectorScore ?? item.score,
        rrfScore: newRrf,
        score: newRrf,
        matchedPassage: combinedEvidence,
        matchReason: 'rrf-hybrid',
      });
    } else {
      fused.set(item.url, {
        ...item,
        vectorRank: rank,
        vectorScore: item.vectorScore ?? item.score,
        rrfScore: contribution,
        score: contribution,
        matchReason: 'rrf-dense-only',
      });
    }
  });

  return [...fused.values()]
    .map((entry) => ({
      ...entry,
      rrfScore: Number((entry.rrfScore ?? entry.score).toFixed(6)),
      score: Number((entry.rrfScore ?? entry.score).toFixed(6)),
    }))
    .sort(
      (left, right) =>
        right.score - left.score ||
        (right.vectorScore ?? 0) - (left.vectorScore ?? 0) ||
        (right.bm25Score ?? 0) - (left.bm25Score ?? 0) ||
        left.title.localeCompare(right.title),
    )
    .slice(0, limit);
}
