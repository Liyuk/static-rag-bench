import type { BenchmarkMetrics, EvalCase, RetrievalResponse } from '../types.ts';

export interface EvaluatedCaseOutcome {
  evalCase: EvalCase;
  response: RetrievalResponse;
  firstRelevantRank: number | null;
  relevantRanks: number[];
  passageEvidenceMatched: boolean;
}

function matchesPassageEvidence(evalCase: EvalCase, response: RetrievalResponse): boolean {
  const substrings = (evalCase.evidenceSubstrings ?? []).map((s) => s.toLowerCase());
  const headingIds = new Set((evalCase.relevantHeadingIds ?? []).map((h) => h.toLowerCase()));
  if (substrings.length === 0 && headingIds.size === 0) return false;

  const top3 = response.sources.slice(0, 3);
  return top3.some((source) => {
    if (!evalCase.relevantUrls.includes(source.url)) return false;
    const textLower = source.matchedPassage.toLowerCase();
    const hitSubstring = substrings.some((needle) => textLower.includes(needle));
    const hitHeading = headingIds.has(source.headingId.toLowerCase());
    return hitSubstring || hitHeading;
  });
}

export function computeBenchmarkMetrics(
  outcomes: readonly EvaluatedCaseOutcome[],
): BenchmarkMetrics {
  const inScope = outcomes.filter(
    ({ evalCase }) =>
      evalCase.kind === 'in-scope' ||
      evalCase.kind === 'tag-browse' ||
      evalCase.kind === 'short-topic',
  );
  const outOfScope = outcomes.filter(({ evalCase }) => evalCase.kind === 'out-of-scope');

  const splitsPresent = new Set(outcomes.map(({ evalCase }) => evalCase.split));
  const provenanceWarnings: string[] = [];
  if (splitsPresent.has('dev') && !splitsPresent.has('holdout')) {
    provenanceWarnings.push(
      'Threshold/parameter sweep scored strictly on dev cases without an independent holdout split; treat tuned cutoffs as exploratory.',
    );
  }

  let hitAt1Count = 0;
  let hitAt3Count = 0;
  let recallAt3Sum = 0;
  let recallAt5Sum = 0;
  let mrrAt5Sum = 0;
  let ndcgAt5Sum = 0;
  let passageEvidenceChecked = 0;
  let passageEvidenceHits = 0;
  let inScopeAbstentions = 0;

  for (const outcome of inScope) {
    const { evalCase, response, firstRelevantRank, relevantRanks } = outcome;
    if (response.abstained || response.sources.length === 0) {
      inScopeAbstentions += 1;
    }

    if (firstRelevantRank !== null && firstRelevantRank <= 1) hitAt1Count += 1;
    if (firstRelevantRank !== null && firstRelevantRank <= 3) hitAt3Count += 1;
    if (firstRelevantRank !== null && firstRelevantRank <= 5) {
      mrrAt5Sum += 1 / firstRelevantRank;
    }

    const totalRelevant = Math.max(1, evalCase.relevantUrls.length);
    const hitsAt3 = relevantRanks.filter((r) => r <= 3).length;
    const hitsAt5 = relevantRanks.filter((r) => r <= 5).length;
    recallAt3Sum += hitsAt3 / totalRelevant;
    recallAt5Sum += hitsAt5 / totalRelevant;

    const dcgAt5 = relevantRanks
      .filter((r) => r <= 5)
      .reduce((acc, r) => acc + 1 / Math.log2(r + 1), 0);
    const idealCount = Math.min(totalRelevant, 5);
    let idealDcg = 0;
    for (let r = 1; r <= idealCount; r += 1) {
      idealDcg += 1 / Math.log2(r + 1);
    }
    ndcgAt5Sum += idealDcg > 0 ? dcgAt5 / idealDcg : 0;

    if (
      (evalCase.evidenceSubstrings && evalCase.evidenceSubstrings.length > 0) ||
      (evalCase.relevantHeadingIds && evalCase.relevantHeadingIds.length > 0)
    ) {
      passageEvidenceChecked += 1;
      if (outcome.passageEvidenceMatched) passageEvidenceHits += 1;
    }
  }

  const outOfScopeFalseRetrievals = outOfScope.filter(
    ({ response }) => !response.abstained && response.sources.length > 0,
  ).length;
  const trueAbstentions = outOfScope.length - outOfScopeFalseRetrievals;
  const totalAbstained = trueAbstentions + inScopeAbstentions;

  const n = inScope.length;
  const oos = outOfScope.length;

  return {
    totalCases: outcomes.length,
    inScopeCount: n,
    outOfScopeCount: oos,
    hitAt1Count,
    hitAt1Rate: n > 0 ? Number((hitAt1Count / n).toFixed(4)) : 0,
    hitAt3Count,
    hitAt3Rate: n > 0 ? Number((hitAt3Count / n).toFixed(4)) : 0,
    recallAt3: n > 0 ? Number((recallAt3Sum / n).toFixed(4)) : 0,
    recallAt5: n > 0 ? Number((recallAt5Sum / n).toFixed(4)) : 0,
    mrrAt5: n > 0 ? Number((mrrAt5Sum / n).toFixed(4)) : 0,
    ndcgAt5: n > 0 ? Number((ndcgAt5Sum / n).toFixed(4)) : 0,
    passageEvidenceChecked,
    passageEvidenceHits,
    passageEvidenceHitAt3:
      passageEvidenceChecked > 0
        ? Number((passageEvidenceHits / passageEvidenceChecked).toFixed(4))
        : 0,
    outOfScopeFalseRetrievals,
    outOfScopeFalseRetrievalRate:
      oos > 0 ? Number((outOfScopeFalseRetrievals / oos).toFixed(4)) : 0,
    abstentionPrecision:
      totalAbstained > 0
        ? Number((trueAbstentions / totalAbstained).toFixed(4))
        : oos > 0
          ? 0
          : 1,
    abstentionSpecificity:
      oos > 0 ? Number((trueAbstentions / oos).toFixed(4)) : 1,
    inScopeAbstentions,
    provenanceWarnings,
  };
}

export function scoreEvalOutcome(
  evalCase: EvalCase,
  response: RetrievalResponse,
): EvaluatedCaseOutcome {
  const relevantRanks: number[] = [];
  response.sources.slice(0, 5).forEach((source, index) => {
    if (evalCase.relevantUrls.includes(source.url)) {
      relevantRanks.push(index + 1);
    }
  });
  return {
    evalCase,
    response,
    firstRelevantRank: relevantRanks[0] ?? null,
    relevantRanks,
    passageEvidenceMatched: matchesPassageEvidence(evalCase, response),
  };
}
