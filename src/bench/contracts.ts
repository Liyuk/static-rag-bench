import { FailingEmbedder } from '../retrieval/embedders.ts';
import { retrieveWithContracts, type RetrieveDependencies } from '../retrieval/router.ts';
import type { ContractCheckResult, EvalCase } from '../types.ts';

export async function runRoutingContractSuite(
  cases: readonly EvalCase[],
  deps: RetrieveDependencies,
): Promise<ContractCheckResult[]> {
  const results: ContractCheckResult[] = [];

  // 1. Current-Page Pinning Contract
  const currentPageCases = cases.filter((c) => c.kind === 'current-page');
  const cpDetails: string[] = [];
  let cpPassed = 0;
  let cpTotal = 0;

  for (const item of currentPageCases) {
    cpTotal += 1;
    const response = await retrieveWithContracts(
      {
        query: item.question,
        locale: item.locale,
        strategy: 'hybrid-rrf',
        abstentionThreshold: 0.6,
        currentPath: item.currentPath,
        pinCurrentPage: true,
      },
      deps,
    );
    const ok =
      response.decision === 'current-page-pinning' &&
      response.sources.length === 1 &&
      response.sources[0]?.url === (item.expectedUrl ?? item.currentPath);
    if (ok) {
      cpPassed += 1;
      cpDetails.push(`PASS [${item.id}]: pinned full context for ${response.sources[0]?.url}`);
    } else {
      cpDetails.push(
        `FAIL [${item.id}]: expected current-page-pinning -> ${item.expectedUrl}, got ${response.decision}`,
      );
    }
  }

  // Negative check: deictic question with non-existent currentPath must abstain rather than guess globally
  cpTotal += 1;
  const invalidCp = await retrieveWithContracts(
    {
      query: 'What does this article say about vector drift?',
      locale: 'en',
      strategy: 'hybrid-rrf',
      abstentionThreshold: 0.6,
      currentPath: '/writing/non-existent-slug-999/',
      pinCurrentPage: true,
    },
    deps,
  );
  if (invalidCp.abstained && invalidCp.sources.length === 0) {
    cpPassed += 1;
    cpDetails.push('PASS [invalid-current-path]: abstained cleanly without cross-site leakage');
  } else {
    cpDetails.push(`FAIL [invalid-current-path]: expected abstention, got ${invalidCp.decision}`);
  }

  results.push({
    name: 'current-page',
    passed: cpPassed === cpTotal,
    totalAssertions: cpTotal,
    passedAssertions: cpPassed,
    details: cpDetails,
  });

  // 2. Tag-Browse Bypass Contract (even under high 0.78 semantic threshold)
  const tagCases = cases.filter((c) => c.kind === 'tag-browse');
  const tagDetails: string[] = [];
  let tagPassed = 0;
  for (const item of tagCases) {
    const response = await retrieveWithContracts(
      {
        query: item.question,
        locale: item.locale,
        strategy: 'hybrid-rrf',
        abstentionThreshold: 0.78,
        enableTagBypass: true,
      },
      deps,
    );
    const hitExpected = response.sources.some((s) => item.relevantUrls.includes(s.url));
    if (!response.abstained && hitExpected && response.decision === 'tag-browse-bypass') {
      tagPassed += 1;
      tagDetails.push(
        `PASS [${item.id}]: "${item.question}" bypassed 0.78 semantic gate (${response.sources.length} tagged sources)`,
      );
    } else {
      tagDetails.push(
        `FAIL [${item.id}]: "${item.question}" got ${response.decision} (${response.sources.length} sources)`,
      );
    }
  }
  results.push({
    name: 'tag-browse',
    passed: tagCases.length > 0 && tagPassed === tagCases.length,
    totalAssertions: tagCases.length,
    passedAssertions: tagPassed,
    details: tagDetails,
  });

  // 3. Short-Topic <= 12 chars Bypass Contract
  const shortCases = cases.filter((c) => c.kind === 'short-topic');
  const shortDetails: string[] = [];
  let shortPassed = 0;
  for (const item of shortCases) {
    const response = await retrieveWithContracts(
      {
        query: item.question,
        locale: item.locale,
        strategy: 'hybrid-rrf',
        abstentionThreshold: 0.78,
        enableShortTopicBypass: true,
        minMatchingTerms: 2,
      },
      deps,
    );
    const hitExpected = response.sources.some((s) => item.relevantUrls.includes(s.url));
    if (!response.abstained && hitExpected) {
      shortPassed += 1;
      shortDetails.push(
        `PASS [${item.id}]: short topic "${item.question}" retained via ${response.decision}`,
      );
    } else {
      shortDetails.push(
        `FAIL [${item.id}]: short topic "${item.question}" got ${response.decision} (${response.sources.length} sources)`,
      );
    }
  }
  results.push({
    name: 'short-topic',
    passed: shortCases.length > 0 && shortPassed === shortCases.length,
    totalAssertions: shortCases.length,
    passedAssertions: shortPassed,
    details: shortDetails,
  });

  // 4. Hash-Drift & Vector Outage Fallback Contract
  const driftDetails: string[] = [];
  let driftPassed = 0;
  const driftTotal = 2;

  const probeCase =
    cases.find((c) => c.kind === 'in-scope' && c.locale === 'en') ?? cases[0]!;

  // 4a. Inject poisoned stale hashes for every passage so ALL vector hits fail hash check
  const poisonedHashes = new Map<string, string>();
  if (deps.expectedHashes) {
    for (const key of deps.expectedHashes.keys()) {
      poisonedHashes.set(key, '000000000000000000000000000000000000000000000000000000000000stale');
    }
  }
  const driftRes = await retrieveWithContracts(
    {
      query: probeCase.question,
      locale: probeCase.locale,
      strategy: 'hybrid-rrf',
      abstentionThreshold: 0.6,
    },
    {
      ...deps,
      expectedHashes: poisonedHashes,
    },
  );
  const driftOk =
    driftRes.decision === 'stale-hash-fallback' &&
    driftRes.staleDroppedCount > 0 &&
    driftRes.sources.length > 0 &&
    driftRes.sources.every((s) => !s.matchReason.startsWith('dense'));
  if (driftOk) {
    driftPassed += 1;
    driftDetails.push(
      `PASS [stale-hash-guard]: dropped ${driftRes.staleDroppedCount} stale passages (0 leaked), fell back to BM25 (${driftRes.sources.length} sources)`,
    );
  } else {
    driftDetails.push(
      `FAIL [stale-hash-guard]: decision=${driftRes.decision}, staleDropped=${driftRes.staleDroppedCount}`,
    );
  }

  // 4b. Inject Vectorize/AI 503 outage
  const outageRes = await retrieveWithContracts(
    {
      query: probeCase.question,
      locale: probeCase.locale,
      strategy: 'hybrid-rrf',
      abstentionThreshold: 0.6,
    },
    {
      ...deps,
      queryVector: undefined,
      embedder: new FailingEmbedder(503),
    },
  );
  const outageOk =
    outageRes.decision === 'vector-outage-fallback' &&
    outageRes.sources.length > 0 &&
    outageRes.sources.some((s) => probeCase.relevantUrls.includes(s.url));
  if (outageOk) {
    driftPassed += 1;
    driftDetails.push(
      `PASS [vector-503-outage]: graceful fallback to static BM25 preserved ${outageRes.sources[0]?.url}`,
    );
  } else {
    driftDetails.push(
      `FAIL [vector-503-outage]: decision=${outageRes.decision}, sources=${outageRes.sources.length}`,
    );
  }

  results.push({
    name: 'hash-drift-fallback',
    passed: driftPassed === driftTotal,
    totalAssertions: driftTotal,
    passedAssertions: driftPassed,
    details: driftDetails,
  });

  return results;
}
