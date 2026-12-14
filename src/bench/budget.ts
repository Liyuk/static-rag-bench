import type { CloudflareBudgetInput, CloudflareBudgetReport } from '../types.ts';

export const CLOUDFLARE_FREE_LIMITS = {
  workersRequestsPerDay: 100_000,
  workersAiNeuronsPerDay: 10_000,
  vectorizeStoredDimensions: 5_000_000,
  vectorizeQueriedDimensionsPerMonth: 30_000_000,
  aiSearchFreeSemanticQueriesPerMonth: 1_000,
  aiSearchPaidPerThousandQueriesUsd: 0.75,
} as const;

export function simulateCloudflareBudget(input: CloudflareBudgetInput): CloudflareBudgetReport {
  const normalized: Required<CloudflareBudgetInput> = {
    passages: Math.max(0, Math.round(input.passages)),
    dimensions: Math.max(1, Math.round(input.dimensions)),
    monthlyNewPassages: Math.max(0, Math.round(input.monthlyNewPassages)),
    expectedMonthlyQueries: Math.max(0, Math.round(input.expectedMonthlyQueries)),
    neuronsPerQuery: input.neuronsPerQuery ?? 5,
    neuronsPerPassageSync: input.neuronsPerPassageSync ?? 1.8,
    freeWorkersRequestsPerDay:
      input.freeWorkersRequestsPerDay ?? CLOUDFLARE_FREE_LIMITS.workersRequestsPerDay,
    freeNeuronsPerDay: input.freeNeuronsPerDay ?? CLOUDFLARE_FREE_LIMITS.workersAiNeuronsPerDay,
    freeStoredDimensions:
      input.freeStoredDimensions ?? CLOUDFLARE_FREE_LIMITS.vectorizeStoredDimensions,
    freeQueriedDimensionsPerMonth:
      input.freeQueriedDimensionsPerMonth ?? CLOUDFLARE_FREE_LIMITS.vectorizeQueriedDimensionsPerMonth,
  };

  const storedDimensions = normalized.passages * normalized.dimensions;
  const monthlyWriteDimensions = normalized.monthlyNewPassages * normalized.dimensions;
  const projectedStoredDimensions = storedDimensions + monthlyWriteDimensions;
  const storageUtilizationPct = Number(
    ((projectedStoredDimensions / normalized.freeStoredDimensions) * 100).toFixed(2),
  );
  const withinFreeStorage = projectedStoredDimensions <= normalized.freeStoredDimensions;
  const float32StorageMiB = Number(
    ((storedDimensions * 4) / (1024 * 1024)).toFixed(2),
  );

  // Cloudflare Vectorize counts initial stored dimensions + monthly write dimensions
  // against the 30M queried-dimensions pool alongside query dimensions.
  const remainingQueryDims = Math.max(
    0,
    normalized.freeQueriedDimensionsPerMonth - storedDimensions - monthlyWriteDimensions,
  );
  const maxMonthlyQueriesByVectorize = withinFreeStorage
    ? Math.floor(remainingQueryDims / normalized.dimensions)
    : 0;

  const monthlySyncNeurons = normalized.monthlyNewPassages * normalized.neuronsPerPassageSync;
  const dailySyncNeuronsAvg = monthlySyncNeurons / 30;
  const availableDailyQueryNeurons = Math.max(0, normalized.freeNeuronsPerDay - dailySyncNeuronsAvg);
  const maxDailyQueriesByNeurons = Math.floor(
    availableDailyQueryNeurons / Math.max(0.1, normalized.neuronsPerQuery),
  );
  const maxMonthlyQueriesByNeurons = maxDailyQueriesByNeurons * 30;

  const maxMonthlyQueriesByWorkers = normalized.freeWorkersRequestsPerDay * 30;

  const effectiveMaxFreeMonthlyQueries = Math.min(
    maxMonthlyQueriesByVectorize,
    maxMonthlyQueriesByNeurons,
    maxMonthlyQueriesByWorkers,
  );

  const dailyWorkersRequests = Math.ceil(normalized.expectedMonthlyQueries / 30);
  const dailyWorkersRequestPct = Number(
    ((dailyWorkersRequests / normalized.freeWorkersRequestsPerDay) * 100).toFixed(2),
  );
  const dailyWorkersAiNeurons = Number(
    (dailyWorkersRequests * normalized.neuronsPerQuery + dailySyncNeuronsAvg).toFixed(1),
  );
  const dailyNeuronsPct = Number(
    ((dailyWorkersAiNeurons / normalized.freeNeuronsPerDay) * 100).toFixed(2),
  );

  let limitingFactor: CloudflareBudgetReport['limitingFactor'] = 'vectorize-queried-dims';
  if (!withinFreeStorage) {
    limitingFactor = 'vectorize-storage';
  } else if (
    maxMonthlyQueriesByNeurons <= maxMonthlyQueriesByVectorize &&
    maxMonthlyQueriesByNeurons <= maxMonthlyQueriesByWorkers
  ) {
    limitingFactor = 'workers-ai-neurons';
  } else if (
    maxMonthlyQueriesByWorkers <= maxMonthlyQueriesByVectorize &&
    maxMonthlyQueriesByWorkers <= maxMonthlyQueriesByNeurons
  ) {
    limitingFactor = 'workers-requests';
  }

  const withinAllFreeLimits =
    withinFreeStorage && normalized.expectedMonthlyQueries <= effectiveMaxFreeMonthlyQueries;

  const aiSearchFreeSemanticCap = CLOUDFLARE_FREE_LIMITS.aiSearchFreeSemanticQueriesPerMonth;
  const customVsAiSearchMultiplier = Number(
    (effectiveMaxFreeMonthlyQueries / aiSearchFreeSemanticCap).toFixed(2),
  );

  const billableAiSearchQueries = Math.max(
    0,
    normalized.expectedMonthlyQueries - aiSearchFreeSemanticCap,
  );
  const estimatedAiSearchMonthlyCostUsd = Number(
    (
      (billableAiSearchQueries / 1_000) *
      CLOUDFLARE_FREE_LIMITS.aiSearchPaidPerThousandQueriesUsd
    ).toFixed(2),
  );

  // Workers Paid ($5/mo base) or Vectorize excess estimate when exceeding free limits
  const excessQueries = Math.max(0, normalized.expectedMonthlyQueries - effectiveMaxFreeMonthlyQueries);
  const estimatedCustomMonthlyCostUsd = withinAllFreeLimits
    ? 0
    : Number((5 + (excessQueries * normalized.dimensions) / 1_000_000 * 0.01).toFixed(2));

  return {
    input: normalized,
    storedDimensions,
    projectedStoredDimensions,
    storageUtilizationPct,
    withinFreeStorage,
    float32StorageMiB,
    dailyWorkersRequests,
    dailyWorkersRequestPct,
    dailyWorkersAiNeurons,
    dailyNeuronsPct,
    maxMonthlyQueriesByVectorize,
    maxMonthlyQueriesByNeurons,
    maxMonthlyQueriesByWorkers,
    effectiveMaxFreeMonthlyQueries,
    limitingFactor,
    withinAllFreeLimits,
    aiSearchFreeSemanticCap,
    customVsAiSearchMultiplier,
    estimatedAiSearchMonthlyCostUsd,
    estimatedCustomMonthlyCostUsd,
  };
}
