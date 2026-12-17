const HAN_RUN = /\p{Script=Han}+/gu;
const LATIN_TOKEN = /[a-z0-9]+(?:[-_][a-z0-9]+)*/gu;
const CJK_STOP_BIGRAMS = new Set([
    '今天', '最近', '怎么样', '怎么', '么样', '如何', '什么', '有没', '没有', '帮我', '一下', '一个',
    '这个', '那个', '这篇', '本文', '本站', '是不是', '能不', '不能', '可以', '应该', '是否', '为什么',
    '怎样', '哪里', '哪些', '多少', '的话', '不等', '一样', '有啥', '有何', '么办', '主要', '请问',
]);
export const QUERY_STOP_TERMS = new Set([
    'about', 'after', 'also', 'and', 'are', 'aren', 'can', 'could', 'couldn', 'did', 'didn', 'do',
    'does', 'doesn', 'don', 'for', 'from', 'hadn', 'has', 'hasn', 'have', 'haven', 'help', 'helps',
    'how', 'in', 'into', 'is', 'isn', 'it', 'its', 'me', 'my', 'of', 'on', 'or', 'our', 'please',
    'should', 'shouldn', 'tell', 'that', 'the', 'their', 'there', 'these', 'they', 'this', 'those',
    'to', 'today', 'was', 'wasn', 'we', 'were', 'weren', 'what', 'when', 'where', 'which', 'who',
    'why', 'will', 'with', 'won', 'would', 'wouldn', 'you', 'your',
    ...CJK_STOP_BIGRAMS,
]);
const PROTECTED_SHORT_STEMS = new Set([
    'rag', 'rrf', 'bm25', 'ai', 'ci', 'cd', 'seo', 'api', 'kv', 'r2', 'ts', 'js', 'mdx', 'bge',
    'm3', 'l2', 'id', 'ui', 'url', 'urls', 'sse', 'cjk', 'idf', 'tf', 'okapi', 'dns', 'cdn',
    'tls', 'ssl', 'http', 'https', 'json', 'yaml', 'toml', 'cors', 'rbac', 'acl', 'llm', 'llms',
]);
/**
 * Lightweight Porter-style suffix normalization for English technical tokens.
 * Leaves CJK terms, numbers, and short technical acronyms untouched.
 */
export function porterLightStem(token) {
    const lower = token.toLowerCase();
    if (lower.length <= 3 || /^\d+$/.test(lower) || PROTECTED_SHORT_STEMS.has(lower)) {
        return lower;
    }
    let word = lower;
    // Step 1: plurals and -ed / -ing
    if (word.endsWith('sses') && word.length > 5) {
        word = word.slice(0, -2);
    }
    else if (word.endsWith('ies') && word.length > 4) {
        word = `${word.slice(0, -3)}i`;
    }
    else if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us') && !word.endsWith('is') && word.length > 4) {
        word = word.slice(0, -1);
    }
    if (word.endsWith('ational') && word.length > 8) {
        word = `${word.slice(0, -7)}ate`;
    }
    else if (word.endsWith('tional') && word.length > 7) {
        word = `${word.slice(0, -6)}tion`;
    }
    else if (word.endsWith('ization') && word.length > 8) {
        word = `${word.slice(0, -7)}ize`;
    }
    else if (word.endsWith('ation') && word.length > 7) {
        word = `${word.slice(0, -5)}e`;
    }
    else if (word.endsWith('ments') && word.length > 7) {
        word = word.slice(0, -5);
    }
    else if (word.endsWith('ment') && word.length > 6) {
        word = word.slice(0, -4);
    }
    else if (word.endsWith('ness') && word.length > 6) {
        word = word.slice(0, -4);
    }
    else if ((word.endsWith('able') || word.endsWith('ible')) && word.length > 6) {
        word = word.slice(0, -4);
    }
    else if (word.endsWith('ings') && word.length > 6) {
        word = word.slice(0, -4);
    }
    else if (word.endsWith('ing') && word.length > 5 && /[aeiouy]/.test(word.slice(0, -3))) {
        word = word.slice(0, -3);
        if (/(bb|dd|ff|gg|mm|nn|pp|rr|tt)$/.test(word)) {
            word = word.slice(0, -1);
        }
    }
    else if (word.endsWith('ied') && word.length > 4) {
        word = `${word.slice(0, -3)}i`;
    }
    else if (word.endsWith('ed') && word.length > 4 && /[aeiouy]/.test(word.slice(0, -2))) {
        word = word.slice(0, -2);
        if (/(bb|dd|ff|gg|mm|nn|pp|rr|tt)$/.test(word)) {
            word = word.slice(0, -1);
        }
    }
    else if (word.endsWith('ers') && word.length > 5) {
        word = word.slice(0, -3);
    }
    else if (word.endsWith('er') && word.length > 5 && !word.endsWith('tter')) {
        word = word.slice(0, -2);
    }
    else if (word.endsWith('ly') && word.length > 5) {
        word = word.slice(0, -2);
    }
    return word;
}
/**
 * Bilingual tokenizer producing ordered tokens (preserving multiplicity for BM25 TF):
 * - Latin/alphanumeric words + hyphen/underscore parts (with Porter-light normalization)
 * - CJK overlapping 2-char bigrams (plus single Han char for length-1 runs)
 */
export function tokenizeText(value, options = {}) {
    const { filterStopwords = false, stemLatin = true } = options;
    const normalized = value.normalize('NFKC').toLowerCase();
    const tokens = [];
    for (const match of normalized.match(LATIN_TOKEN) ?? []) {
        if (match.length < 2)
            continue;
        if (filterStopwords && QUERY_STOP_TERMS.has(match))
            continue;
        const stemmed = stemLatin ? porterLightStem(match) : match;
        if (filterStopwords && QUERY_STOP_TERMS.has(stemmed))
            continue;
        tokens.push(stemmed);
        if (match.includes('-') || match.includes('_')) {
            for (const part of match.split(/[-_]+/)) {
                if (part.length < 2)
                    continue;
                if (filterStopwords && QUERY_STOP_TERMS.has(part))
                    continue;
                const partStem = stemLatin ? porterLightStem(part) : part;
                if (!filterStopwords || !QUERY_STOP_TERMS.has(partStem)) {
                    tokens.push(partStem);
                }
            }
        }
    }
    for (const run of normalized.match(HAN_RUN) ?? []) {
        const chars = Array.from(run);
        if (chars.length === 1) {
            const single = chars[0];
            if (!filterStopwords || !QUERY_STOP_TERMS.has(single)) {
                tokens.push(single);
            }
            continue;
        }
        for (let i = 0; i < chars.length - 1; i += 1) {
            const bigram = `${chars[i]}${chars[i + 1]}`;
            if (filterStopwords && QUERY_STOP_TERMS.has(bigram))
                continue;
            tokens.push(bigram);
        }
    }
    return tokens;
}
export function tokenizeUnique(value, options = {}) {
    return new Set(tokenizeText(value, options));
}
export function termFrequencies(value, options = {}) {
    const counts = new Map();
    for (const token of tokenizeText(value, options)) {
        counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return counts;
}
export function extractCharNgrams(value, n = 3) {
    const normalized = value.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
    const chars = Array.from(normalized);
    if (chars.length <= n)
        return chars.length > 0 ? [chars.join('')] : [];
    const grams = [];
    for (let i = 0; i <= chars.length - n; i += 1) {
        grams.push(chars.slice(i, i + n).join(''));
    }
    return grams;
}
