import { DEFAULT_MIN_MATCHING_TERMS, findExactTagLabel, isCurrentPageQuestion, isShortTopicQuery, searchBM25, } from "./bm25.js";
import { rankDenseArticles } from "./dense.js";
import { reciprocalRankFusion } from "./hybrid.js";
function resolveSameOriginPathname(currentPath, origin = 'https://static-rag-bench.local') {
    try {
        const parsed = new URL(currentPath, origin);
        if (parsed.origin !== origin)
            return undefined;
        return parsed.pathname.endsWith('/') ? parsed.pathname : `${parsed.pathname}/`;
    }
    catch {
        return undefined;
    }
}
export async function retrieveWithContracts(request, deps) {
    const strategy = request.strategy ?? 'hybrid-rrf';
    const abstentionThreshold = request.abstentionThreshold ?? 0.6;
    const limit = request.limit ?? 4;
    const rrfK = request.rrfK ?? 60;
    const pinCurrentPage = request.pinCurrentPage ?? true;
    const enableTagBypass = request.enableTagBypass ?? true;
    const enableShortTopicBypass = request.enableShortTopicBypass ?? true;
    const minMatchingTerms = request.minMatchingTerms ?? DEFAULT_MIN_MATCHING_TERMS;
    const currentQuestionFlag = isCurrentPageQuestion(request.query);
    const shortTopicFlag = isShortTopicQuery(request.query);
    const exactTag = enableTagBypass ? findExactTagLabel(deps.index, request.query, request.locale) : undefined;
    // 1. Current-Page Context Pinning
    if (pinCurrentPage && currentQuestionFlag && request.currentPath) {
        const pathname = resolveSameOriginPathname(request.currentPath);
        const contextDoc = pathname ? deps.contextsByUrl?.get(pathname) : undefined;
        const indexDoc = pathname
            ? deps.index.documents.find((d) => d.url === pathname && d.locale === request.locale)
            : undefined;
        if (contextDoc && contextDoc.locale === request.locale) {
            const source = {
                url: contextDoc.url,
                title: contextDoc.title,
                locale: contextDoc.locale,
                score: 1,
                bestPassageIndex: 0,
                headingId: 'full-article',
                headingPath: ['Full Article Context'],
                matchedPassage: contextDoc.text,
                contentHash: contextDoc.contentHash,
                matchedTerms: [],
                matchReason: 'current-page-pinning',
            };
            return {
                query: request.query,
                locale: request.locale,
                strategy,
                decision: 'current-page-pinning',
                abstained: false,
                bestVectorScore: null,
                staleDroppedCount: 0,
                sources: [source],
                diagnostics: {
                    queryTerms: [],
                    isCurrentPageQuestion: true,
                    isShortTopic: shortTopicFlag,
                    bm25CandidateCount: 0,
                    denseCandidateCount: 0,
                    rrfK,
                    abstentionThreshold,
                },
            };
        }
        if (indexDoc) {
            const joined = indexDoc.excerpts.join('\n\n');
            const source = {
                url: indexDoc.url,
                title: indexDoc.title,
                locale: indexDoc.locale,
                score: 1,
                bestPassageIndex: 0,
                headingId: indexDoc.headingIds[0] ?? 'intro',
                headingPath: indexDoc.headingPaths[0] ?? [],
                matchedPassage: joined,
                contentHash: indexDoc.passageHashes[0] ?? '',
                matchedTerms: [],
                matchReason: 'current-page-pinning',
            };
            return {
                query: request.query,
                locale: request.locale,
                strategy,
                decision: 'current-page-pinning',
                abstained: false,
                bestVectorScore: null,
                staleDroppedCount: 0,
                sources: [source],
                diagnostics: {
                    queryTerms: [],
                    isCurrentPageQuestion: true,
                    isShortTopic: shortTopicFlag,
                    bm25CandidateCount: 0,
                    denseCandidateCount: 0,
                    rrfK,
                    abstentionThreshold,
                },
            };
        }
        // Deictic question specified a currentPath that is invalid or non-existent -> abstain cleanly.
        return {
            query: request.query,
            locale: request.locale,
            strategy,
            decision: 'abstained',
            abstained: true,
            bestVectorScore: null,
            staleDroppedCount: 0,
            sources: [],
            diagnostics: {
                queryTerms: [],
                isCurrentPageQuestion: true,
                isShortTopic: shortTopicFlag,
                bm25CandidateCount: 0,
                denseCandidateCount: 0,
                rrfK,
                abstentionThreshold,
            },
        };
    }
    // 2. Static BM25 + Exact-Tag search
    const bm25Out = searchBM25(deps.index, request.query, request.locale, {
        limit: 20,
        minMatchingTerms,
        enableTagBypass,
    });
    if (strategy === 'bm25') {
        const decision = exactTag
            ? 'tag-browse-bypass'
            : bm25Out.results.length > 0
                ? 'standard-retrieval'
                : 'abstained';
        return {
            query: request.query,
            locale: request.locale,
            strategy,
            decision,
            abstained: bm25Out.results.length === 0,
            bestVectorScore: null,
            staleDroppedCount: 0,
            matchedTagLabel: exactTag,
            sources: bm25Out.results.slice(0, limit),
            diagnostics: {
                queryTerms: bm25Out.queryTerms,
                isCurrentPageQuestion: currentQuestionFlag,
                isShortTopic: shortTopicFlag,
                bm25CandidateCount: bm25Out.results.length,
                denseCandidateCount: 0,
                rrfK,
                abstentionThreshold,
            },
        };
    }
    // 3. Dense Vector Retrieval (with outage & stale-hash safety)
    let denseOut = {
        results: [],
        bestScore: null,
        staleDroppedCount: 0,
    };
    let vectorUnavailable = false;
    let staleHashFallback = false;
    if (deps.denseEntries && (deps.queryVector || deps.embedder)) {
        try {
            const qVec = deps.queryVector ?? (await deps.embedder.embed([request.query]))[0];
            denseOut = rankDenseArticles(deps.denseEntries, qVec, request.locale, {
                limit: 20,
                topPassagesK: 50,
                expectedHashes: deps.expectedHashes,
            });
            if (denseOut.staleDroppedCount > 0 && denseOut.results.length === 0) {
                staleHashFallback = true;
            }
        }
        catch {
            vectorUnavailable = true;
        }
    }
    else {
        vectorUnavailable = true;
    }
    // Vector backend failed or all vector matches were stale -> safe fallback to BM25
    if (vectorUnavailable || staleHashFallback) {
        const fallbackSources = bm25Out.results.slice(0, limit);
        return {
            query: request.query,
            locale: request.locale,
            strategy,
            decision: staleHashFallback ? 'stale-hash-fallback' : 'vector-outage-fallback',
            abstained: fallbackSources.length === 0,
            bestVectorScore: null,
            staleDroppedCount: denseOut.staleDroppedCount,
            matchedTagLabel: exactTag,
            sources: fallbackSources,
            diagnostics: {
                queryTerms: bm25Out.queryTerms,
                isCurrentPageQuestion: currentQuestionFlag,
                isShortTopic: shortTopicFlag,
                bm25CandidateCount: bm25Out.results.length,
                denseCandidateCount: 0,
                rrfK,
                abstentionThreshold,
            },
        };
    }
    const bestVectorScore = denseOut.bestScore ?? Number.NEGATIVE_INFINITY;
    const passesGate = bestVectorScore >= abstentionThreshold;
    if (strategy === 'dense') {
        if (passesGate) {
            const filteredDense = denseOut.results
                .filter((item) => (item.vectorScore ?? item.score) >= abstentionThreshold)
                .slice(0, limit);
            return {
                query: request.query,
                locale: request.locale,
                strategy,
                decision: 'standard-retrieval',
                abstained: filteredDense.length === 0,
                bestVectorScore: denseOut.bestScore,
                staleDroppedCount: denseOut.staleDroppedCount,
                matchedTagLabel: exactTag,
                sources: filteredDense,
                diagnostics: {
                    queryTerms: bm25Out.queryTerms,
                    isCurrentPageQuestion: currentQuestionFlag,
                    isShortTopic: shortTopicFlag,
                    bm25CandidateCount: bm25Out.results.length,
                    denseCandidateCount: filteredDense.length,
                    rrfK,
                    abstentionThreshold,
                },
            };
        }
        if (exactTag || (enableShortTopicBypass && shortTopicFlag)) {
            const bypassResults = bm25Out.results.length > 0
                ? bm25Out.results
                : shortTopicFlag
                    ? searchBM25(deps.index, request.query, request.locale, {
                        limit: 20,
                        minMatchingTerms: Math.min(2, minMatchingTerms),
                        enableTagBypass,
                    }).results
                    : [];
            if (bypassResults.length > 0) {
                return {
                    query: request.query,
                    locale: request.locale,
                    strategy,
                    decision: exactTag ? 'tag-browse-bypass' : 'short-topic-bypass',
                    abstained: false,
                    bestVectorScore: denseOut.bestScore,
                    staleDroppedCount: denseOut.staleDroppedCount,
                    matchedTagLabel: exactTag,
                    sources: bypassResults.slice(0, limit),
                    diagnostics: {
                        queryTerms: bm25Out.queryTerms,
                        isCurrentPageQuestion: currentQuestionFlag,
                        isShortTopic: shortTopicFlag,
                        bm25CandidateCount: bypassResults.length,
                        denseCandidateCount: 0,
                        rrfK,
                        abstentionThreshold,
                    },
                };
            }
        }
        return {
            query: request.query,
            locale: request.locale,
            strategy,
            decision: 'abstained',
            abstained: true,
            bestVectorScore: denseOut.bestScore,
            staleDroppedCount: denseOut.staleDroppedCount,
            matchedTagLabel: exactTag,
            sources: [],
            diagnostics: {
                queryTerms: bm25Out.queryTerms,
                isCurrentPageQuestion: currentQuestionFlag,
                isShortTopic: shortTopicFlag,
                bm25CandidateCount: bm25Out.results.length,
                denseCandidateCount: 0,
                rrfK,
                abstentionThreshold,
            },
        };
    }
    // Hybrid RRF (k=60) + Abstention Gate + Tag / Short-Topic Bypass
    if (passesGate) {
        const gatedDense = denseOut.results.filter((item) => (item.vectorScore ?? item.score) >= abstentionThreshold);
        const fused = reciprocalRankFusion(bm25Out.results, gatedDense, { k: rrfK, limit });
        return {
            query: request.query,
            locale: request.locale,
            strategy,
            decision: exactTag ? 'tag-browse-bypass' : 'standard-retrieval',
            abstained: fused.length === 0,
            bestVectorScore: denseOut.bestScore,
            staleDroppedCount: denseOut.staleDroppedCount,
            matchedTagLabel: exactTag,
            sources: fused,
            diagnostics: {
                queryTerms: bm25Out.queryTerms,
                isCurrentPageQuestion: currentQuestionFlag,
                isShortTopic: shortTopicFlag,
                bm25CandidateCount: bm25Out.results.length,
                denseCandidateCount: gatedDense.length,
                rrfK,
                abstentionThreshold,
            },
        };
    }
    if (exactTag || (enableShortTopicBypass && shortTopicFlag)) {
        const bypassResults = bm25Out.results.length > 0
            ? bm25Out.results
            : shortTopicFlag
                ? searchBM25(deps.index, request.query, request.locale, {
                    limit: 20,
                    minMatchingTerms: Math.min(2, minMatchingTerms),
                    enableTagBypass,
                }).results
                : [];
        if (bypassResults.length > 0) {
            return {
                query: request.query,
                locale: request.locale,
                strategy,
                decision: exactTag ? 'tag-browse-bypass' : 'short-topic-bypass',
                abstained: false,
                bestVectorScore: denseOut.bestScore,
                staleDroppedCount: denseOut.staleDroppedCount,
                matchedTagLabel: exactTag,
                sources: bypassResults.slice(0, limit),
                diagnostics: {
                    queryTerms: bm25Out.queryTerms,
                    isCurrentPageQuestion: currentQuestionFlag,
                    isShortTopic: shortTopicFlag,
                    bm25CandidateCount: bypassResults.length,
                    denseCandidateCount: 0,
                    rrfK,
                    abstentionThreshold,
                },
            };
        }
    }
    return {
        query: request.query,
        locale: request.locale,
        strategy,
        decision: 'abstained',
        abstained: true,
        bestVectorScore: denseOut.bestScore,
        staleDroppedCount: denseOut.staleDroppedCount,
        matchedTagLabel: exactTag,
        sources: [],
        diagnostics: {
            queryTerms: bm25Out.queryTerms,
            isCurrentPageQuestion: currentQuestionFlag,
            isShortTopic: shortTopicFlag,
            bm25CandidateCount: bm25Out.results.length,
            denseCandidateCount: 0,
            rrfK,
            abstentionThreshold,
        },
    };
}
