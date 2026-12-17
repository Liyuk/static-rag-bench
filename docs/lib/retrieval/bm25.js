import { termFrequencies, tokenizeText, tokenizeUnique } from "../corpus/tokenizer.js";
export const DEFAULT_MIN_MATCHING_TERMS = 3;
const postingBytesCache = new WeakMap();
function decodeBase64Bytes(encoded) {
    if (typeof atob === 'function') {
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }
    return Uint8Array.from(Buffer.from(encoded, 'base64'));
}
function getPostingBytes(index) {
    let bytes = postingBytesCache.get(index);
    if (!bytes) {
        bytes = decodeBase64Bytes(index.postings);
        postingBytesCache.set(index, bytes);
    }
    return bytes;
}
function readVarint(bytes, cursor) {
    let value = 0;
    let shift = 0;
    let byte = 0;
    do {
        byte = bytes[cursor.offset] ?? 0;
        cursor.offset += 1;
        value |= (byte & 0x7f) << shift;
        shift += 7;
    } while (byte & 0x80);
    return value >>> 0;
}
function findEncodedTermId(vocabulary, offsets, term) {
    let low = 0;
    let high = offsets.length - 2;
    while (low <= high) {
        const mid = (low + high) >>> 1;
        const start = offsets[mid];
        const end = offsets[mid + 1] - 1;
        const candidate = vocabulary.slice(start, end);
        if (candidate === term)
            return mid;
        if (candidate < term)
            low = mid + 1;
        else
            high = mid - 1;
    }
    return -1;
}
export function isCurrentPageQuestion(question) {
    return /这篇|本文|这篇文章|文中|这页|这段|作者在这里|this article|this page|this post|the article|in this post|what is it about/iu.test(question);
}
export function isShortTopicQuery(question) {
    const normalized = question.trim();
    if (!normalized)
        return false;
    return Array.from(normalized).length <= 12 && !/[?？。！!，,]/u.test(normalized);
}
export function findExactTagLabel(index, question, locale) {
    const normalized = question.trim().replace(/^#\s*/u, '').toLocaleLowerCase();
    if (!normalized)
        return undefined;
    for (const doc of index.documents) {
        if (doc.locale !== locale)
            continue;
        for (const label of [...(doc.tagLabels ?? []), ...(doc.tags ?? [])]) {
            if (label.trim().toLocaleLowerCase() === normalized) {
                return label.trim();
            }
        }
    }
    return undefined;
}
export function searchBM25(index, query, locale, options = {}) {
    const limit = options.limit ?? 20;
    const minMatchingTerms = options.minMatchingTerms ?? DEFAULT_MIN_MATCHING_TERMS;
    const k1 = options.k1 ?? 1.2;
    const b = options.b ?? 0.75;
    const enableTagBypass = options.enableTagBypass ?? true;
    if (enableTagBypass) {
        const normalized = query.trim().replace(/^#\s*/u, '').toLocaleLowerCase();
        if (normalized) {
            const taggedDocs = index.documents.filter((doc) => doc.locale === locale &&
                [...(doc.tagLabels ?? []), ...(doc.tags ?? [])].some((label) => label.trim().toLocaleLowerCase() === normalized));
            if (taggedDocs.length > 0) {
                const matchedLabel = taggedDocs[0]?.tagLabels?.find((l) => l.trim().toLocaleLowerCase() === normalized) ??
                    taggedDocs[0]?.tags?.find((l) => l.trim().toLocaleLowerCase() === normalized) ??
                    normalized;
                const results = taggedDocs.slice(0, limit).map((doc, idx) => ({
                    url: doc.url,
                    title: doc.title,
                    locale: doc.locale,
                    score: Number((100 - idx * 0.01).toFixed(4)),
                    bm25Score: Number((100 - idx * 0.01).toFixed(4)),
                    bm25Rank: idx + 1,
                    bestPassageIndex: 0,
                    headingId: doc.headingIds[0] ?? 'intro',
                    headingPath: doc.headingPaths[0] ?? [],
                    matchedPassage: doc.excerpts[0] ?? '',
                    contentHash: doc.passageHashes[0] ?? '',
                    matchedTerms: [normalized],
                    matchReason: 'exact-tag',
                }));
                return {
                    results,
                    matchedTagLabel: matchedLabel,
                    queryTerms: [normalized],
                };
            }
        }
    }
    const queryTermSet = tokenizeUnique(query, { filterStopwords: true });
    const queryTerms = [...queryTermSet];
    if (queryTerms.length === 0) {
        return { results: [], queryTerms: [] };
    }
    const localizedDocs = index.documents.filter((doc) => doc.locale === locale);
    const localizedCount = localizedDocs.length;
    if (localizedCount === 0) {
        return { results: [], queryTerms };
    }
    let totalPassageLength = 0;
    let totalPassages = 0;
    for (const doc of localizedDocs) {
        for (const len of doc.docTokenLengths) {
            totalPassageLength += len;
            totalPassages += 1;
        }
    }
    const avgdl = totalPassages > 0 ? totalPassageLength / totalPassages : 80;
    const postingBytes = getPostingBytes(index);
    const requiredMatchingTerms = Math.min(minMatchingTerms, queryTerms.length);
    const candidates = new Map();
    for (const term of queryTerms) {
        const termId = findEncodedTermId(index.vocabulary, index.vocabularyOffsets, term);
        if (termId < 0)
            continue;
        const cursor = { offset: index.postingOffsets[termId] };
        const postingCount = readVarint(postingBytes, cursor);
        const records = [];
        let docId = 0;
        for (let record = 0; record < postingCount; record += 1) {
            docId += readVarint(postingBytes, cursor);
            const fieldFlags = readVarint(postingBytes, cursor);
            const passageCount = readVarint(postingBytes, cursor);
            const passageIds = [];
            let pid = 0;
            for (let p = 0; p < passageCount; p += 1) {
                pid += readVarint(postingBytes, cursor);
                passageIds.push(pid);
            }
            if (index.documents[docId]?.locale === locale) {
                records.push([docId, fieldFlags, passageIds]);
            }
        }
        const df = records.length;
        if (df === 0)
            continue;
        const idf = Math.log(1 + (localizedCount - df + 0.5) / (df + 0.5));
        for (const [candidateDocId, fieldFlags, passageIds] of records) {
            let acc = candidates.get(candidateDocId);
            if (!acc) {
                acc = {
                    fieldScore: 0,
                    metadataTerms: new Set(),
                    passageTermHits: new Map(),
                };
                candidates.set(candidateDocId, acc);
            }
            if (fieldFlags & 7)
                acc.metadataTerms.add(term);
            if (fieldFlags & 1)
                acc.fieldScore += idf * 5.0;
            if (fieldFlags & 2)
                acc.fieldScore += idf * 2.0;
            if (fieldFlags & 4)
                acc.fieldScore += idf * 2.5;
            for (const pid of passageIds) {
                let termMap = acc.passageTermHits.get(pid);
                if (!termMap) {
                    termMap = new Map();
                    acc.passageTermHits.set(pid, termMap);
                }
                termMap.set(term, idf);
            }
        }
    }
    const scored = [];
    for (const [docId, acc] of candidates.entries()) {
        const doc = index.documents[docId];
        const excerptCount = doc.excerpts.length;
        let bestPassageIndex = 0;
        let bestPassageScore = -1;
        let bestPassageTerms = [];
        let bestPassageMeetsFloor = false;
        const candidatePassageIndices = new Set(acc.passageTermHits.keys());
        if (candidatePassageIndices.size === 0 && excerptCount > 0) {
            candidatePassageIndices.add(0);
        }
        for (const pid of candidatePassageIndices) {
            const excerpt = doc.excerpts[pid] ?? '';
            const tfMap = termFrequencies(excerpt, { filterStopwords: true });
            const dl = Math.max(1, doc.docTokenLengths[pid] ?? tokenizeText(excerpt).length);
            const termIdfs = acc.passageTermHits.get(pid);
            let passageScore = 0;
            const hitTerms = [];
            if (termIdfs) {
                for (const [term, idf] of termIdfs.entries()) {
                    const tf = Math.max(1, tfMap.get(term) ?? 1);
                    const normTf = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / avgdl)));
                    passageScore += idf * normTf;
                    hitTerms.push(term);
                }
            }
            const combinedEvidenceSize = new Set([...acc.metadataTerms, ...hitTerms]).size;
            const meetsFloor = combinedEvidenceSize >= requiredMatchingTerms;
            if ((meetsFloor && !bestPassageMeetsFloor) ||
                (meetsFloor === bestPassageMeetsFloor && passageScore > bestPassageScore)) {
                bestPassageMeetsFloor = meetsFloor;
                bestPassageScore = passageScore;
                bestPassageIndex = pid;
                bestPassageTerms = hitTerms;
            }
        }
        const totalScore = acc.fieldScore + Math.max(0, bestPassageScore);
        const evidenceSet = new Set([...acc.metadataTerms, ...bestPassageTerms]);
        if (totalScore <= 0 || evidenceSet.size < requiredMatchingTerms) {
            continue;
        }
        scored.push({
            matchingCount: evidenceSet.size,
            item: {
                url: doc.url,
                title: doc.title,
                locale: doc.locale,
                score: Number(totalScore.toFixed(4)),
                bm25Score: Number(totalScore.toFixed(4)),
                bestPassageIndex,
                headingId: doc.headingIds[bestPassageIndex] ?? 'intro',
                headingPath: doc.headingPaths[bestPassageIndex] ?? [],
                matchedPassage: doc.excerpts[bestPassageIndex] ?? '',
                contentHash: doc.passageHashes[bestPassageIndex] ?? '',
                matchedTerms: [...evidenceSet].sort(),
                matchReason: acc.metadataTerms.size > 0 && bestPassageTerms.length > 0
                    ? 'bm25-field+passage'
                    : acc.metadataTerms.size > 0
                        ? 'bm25-metadata'
                        : 'bm25-passage',
            },
        });
    }
    scored.sort((left, right) => right.item.score - left.item.score || left.item.title.localeCompare(right.item.title));
    return {
        results: scored.slice(0, limit).map((entry, idx) => ({
            ...entry.item,
            bm25Rank: idx + 1,
        })),
        queryTerms,
    };
}
