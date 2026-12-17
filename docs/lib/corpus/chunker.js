import { sha256HexSync } from "./sha256.js";
import { tokenizeText } from "./tokenizer.js";
export function slugifyHeading(value) {
    const normalized = value
        .normalize('NFKC')
        .toLowerCase()
        .replace(/[`*_~<>|()[\]{}"'.,:;!?/\\]+/g, ' ')
        .trim()
        .replace(/\s+/g, '-');
    return normalized || 'section';
}
export function cleanArticleMarkdown(markdown) {
    const withoutMdxImports = markdown
        .replace(/^(?:import|export)\s+[^\n]*$/gm, '')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/~~~[\s\S]*?~~~/g, ' ')
        .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]*>/g, ' ');
    const headingPath = [];
    const headingIdCounts = new Map();
    let currentHeadingId = 'intro';
    const blocks = [];
    for (const rawBlock of withoutMdxImports.split(/\n\s*\n/)) {
        const lines = rawBlock.trim().split('\n');
        while (lines.length > 0) {
            const heading = lines[0].match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/);
            if (!heading)
                break;
            const level = heading[1].length;
            const headingText = heading[2].replace(/[`*_>#|]/g, ' ').replace(/\s+/g, ' ').trim();
            headingPath.length = level;
            headingPath[level - 1] = headingText;
            const baseSlug = slugifyHeading(headingText);
            const seen = headingIdCounts.get(baseSlug) ?? 0;
            headingIdCounts.set(baseSlug, seen + 1);
            currentHeadingId = seen === 0 ? baseSlug : `${baseSlug}-${seen}`;
            lines.shift();
        }
        const paragraph = lines
            .join(' ')
            .replace(/[`*_>#|]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!paragraph)
            continue;
        blocks.push({
            headingId: currentHeadingId,
            headingPath: headingPath.filter(Boolean),
            text: paragraph,
        });
    }
    return blocks;
}
export function buildCanonicalPassageText(title, passageText) {
    return `title: ${title} | text: ${passageText}`;
}
export function createPassageId(url, passageIndex) {
    return sha256HexSync(`${url}:${passageIndex}`).slice(0, 32);
}
function splitSentences(text) {
    const matched = text.match(/[^。！？.!?]+[。！？.!?]?/gu);
    return matched && matched.length > 0 ? matched.map((s) => s.trim()).filter(Boolean) : [text];
}
function takeTrailingOverlap(text, overlap) {
    if (overlap <= 0 || !text)
        return '';
    const sentences = splitSentences(text);
    let acc = '';
    for (let i = sentences.length - 1; i >= 0; i -= 1) {
        const candidate = acc ? `${sentences[i]} ${acc}` : sentences[i];
        if (candidate.length <= overlap || acc === '') {
            acc = candidate;
        }
        else {
            break;
        }
    }
    const chars = Array.from(acc);
    if (chars.length > overlap) {
        let start = chars.length - overlap;
        while (start > 0 &&
            start < chars.length &&
            /[A-Za-z0-9]/.test(chars[start - 1]) &&
            /[A-Za-z0-9]/.test(chars[start])) {
            start += 1;
        }
        return chars.slice(start).join('').trim();
    }
    return acc.trim();
}
function splitParagraphWithHeading(block, chunkSize, overlap) {
    const context = block.headingPath.join(' / ');
    const prefix = context ? `${context}\n` : '';
    const budget = Math.max(40, chunkSize - prefix.length);
    const sentences = splitSentences(block.text);
    const chunks = [];
    let current = '';
    for (const sentence of sentences) {
        if (sentence.length > budget) {
            if (current.trim()) {
                chunks.push({
                    headingId: block.headingId,
                    headingPath: block.headingPath,
                    text: `${prefix}${current.trim()}`,
                });
                current = '';
            }
            const chars = Array.from(sentence);
            const step = Math.max(20, budget - Math.min(overlap, Math.floor(budget / 3)));
            let offset = 0;
            while (offset < chars.length) {
                let end = Math.min(chars.length, offset + budget);
                if (end < chars.length && /[A-Za-z0-9]/.test(chars[end - 1]) && /[A-Za-z0-9]/.test(chars[end])) {
                    let back = end - 1;
                    while (back > offset + 20 && !/\s/.test(chars[back]))
                        back -= 1;
                    if (/\s/.test(chars[back]))
                        end = back;
                }
                const piece = chars.slice(offset, end).join('').trim();
                if (piece) {
                    chunks.push({
                        headingId: block.headingId,
                        headingPath: block.headingPath,
                        text: `${prefix}${piece}`,
                    });
                }
                if (end >= chars.length)
                    break;
                let nextOffset = Math.max(offset + 1, end - Math.min(overlap, Math.floor(budget / 3)));
                while (nextOffset > offset && nextOffset < chars.length && /[A-Za-z0-9]/.test(chars[nextOffset - 1]) && /[A-Za-z0-9]/.test(chars[nextOffset])) {
                    nextOffset += 1;
                }
                offset = nextOffset >= end ? end : nextOffset;
            }
            continue;
        }
        const candidate = current ? `${current} ${sentence}` : sentence;
        if (candidate.length > budget && current) {
            chunks.push({
                headingId: block.headingId,
                headingPath: block.headingPath,
                text: `${prefix}${current.trim()}`,
            });
            const tail = takeTrailingOverlap(current, Math.min(overlap, Math.floor(budget / 2)));
            current = tail ? `${tail} ${sentence}` : sentence;
            if (current.length > budget) {
                current = sentence;
            }
        }
        else {
            current = candidate;
        }
    }
    if (current.trim()) {
        chunks.push({
            headingId: block.headingId,
            headingPath: block.headingPath,
            text: `${prefix}${current.trim()}`,
        });
    }
    return chunks;
}
function selectRepresentativeIndices(total, maxCount) {
    if (!Number.isFinite(maxCount) || total <= maxCount) {
        return Array.from({ length: total }, (_, idx) => idx);
    }
    if (maxCount === 1)
        return [0];
    if (maxCount === 2)
        return [0, total - 1];
    if (maxCount === 3) {
        return [...new Set([0, Math.floor((total - 1) / 2), total - 1])];
    }
    const indices = new Set([0, total - 1]);
    for (let i = 1; i < maxCount - 1; i += 1) {
        indices.add(Math.round((i * (total - 1)) / (maxCount - 1)));
    }
    return [...indices].sort((a, b) => a - b).slice(0, maxCount);
}
function chunkWindowedBlocks(blocks, chunkSize, overlap, mode) {
    if (blocks.length === 0)
        return [];
    const charSpans = [];
    const allChars = [];
    for (let i = 0; i < blocks.length; i += 1) {
        const block = blocks[i];
        if (i > 0) {
            allChars.push('\n', '\n');
        }
        const start = allChars.length;
        const prefix = block.headingPath.length > 0 ? `${block.headingPath.join(' / ')}\n` : '';
        const blockChars = Array.from(`${prefix}${block.text}`);
        for (const ch of blockChars) {
            allChars.push(ch);
        }
        charSpans.push({
            start,
            end: allChars.length,
            headingId: block.headingId,
            headingPath: block.headingPath,
        });
    }
    const findHeadingAt = (pos) => {
        for (const span of charSpans) {
            if (pos <= span.end) {
                return { headingId: span.headingId, headingPath: span.headingPath };
            }
        }
        const last = charSpans[charSpans.length - 1];
        return { headingId: last.headingId, headingPath: last.headingPath };
    };
    const effectiveOverlap = mode === 'fixed'
        ? 0
        : overlap > 0
            ? Math.min(overlap, Math.floor(chunkSize * 0.6))
            : Math.max(40, Math.floor(chunkSize * 0.25));
    const chunks = [];
    let offset = 0;
    while (offset < allChars.length) {
        while (offset < allChars.length && /\s/.test(allChars[offset])) {
            offset += 1;
        }
        if (offset >= allChars.length)
            break;
        let end = Math.min(allChars.length, offset + chunkSize);
        if (end < allChars.length &&
            /[A-Za-z0-9]/.test(allChars[end - 1]) &&
            /[A-Za-z0-9]/.test(allChars[end])) {
            const floor = offset + Math.max(20, Math.floor(chunkSize * 0.5));
            let back = end - 1;
            while (back > floor && !/\s/.test(allChars[back]))
                back -= 1;
            if (/\s/.test(allChars[back]))
                end = back;
        }
        const piece = allChars.slice(offset, end).join('').trim();
        if (piece) {
            const meta = findHeadingAt(offset);
            chunks.push({
                headingId: meta.headingId,
                headingPath: meta.headingPath,
                text: piece,
            });
        }
        if (end >= allChars.length)
            break;
        if (mode === 'fixed') {
            offset = end;
        }
        else {
            let nextOffset = Math.max(offset + 1, end - effectiveOverlap);
            while (nextOffset < end &&
                nextOffset > offset &&
                /[A-Za-z0-9]/.test(allChars[nextOffset - 1]) &&
                /[A-Za-z0-9]/.test(allChars[nextOffset])) {
                nextOffset += 1;
            }
            offset = nextOffset >= end ? end : nextOffset;
        }
    }
    return chunks;
}
export function chunkDocument(document, options = {}) {
    const chunkSize = options.chunkSize ?? 600;
    const overlap = options.overlap ?? 0;
    const maxPassagesPerDoc = options.maxPassagesPerDoc ?? Number.POSITIVE_INFINITY;
    const minChunkLength = options.minChunkLength ?? 20;
    const chunkMode = options.chunkMode ?? 'heading';
    if (!Number.isInteger(chunkSize) || chunkSize < 40) {
        throw new RangeError('chunkSize must be an integer >= 40.');
    }
    if (!Number.isInteger(overlap) || overlap < 0 || overlap >= chunkSize) {
        throw new RangeError('overlap must be an integer in [0, chunkSize).');
    }
    const blocks = cleanArticleMarkdown(document.body || document.description || '');
    const fullCleanText = blocks
        .map((block) => {
        const prefix = block.headingPath.length > 0 ? `${block.headingPath.join(' / ')}\n` : '';
        return `${prefix}${block.text}`;
    })
        .join('\n\n');
    let rawChunks = [];
    if (chunkMode === 'fixed' || chunkMode === 'sliding') {
        rawChunks = chunkWindowedBlocks(blocks, chunkSize, overlap, chunkMode);
    }
    else {
        let accHeadingId = blocks[0]?.headingId ?? 'intro';
        let accHeadingPath = blocks[0]?.headingPath ?? [];
        let accBody = '';
        const flushAcc = () => {
            if (!accBody.trim())
                return;
            const prefix = accHeadingPath.length > 0 ? `${accHeadingPath.join(' / ')}\n` : '';
            rawChunks.push({
                headingId: accHeadingId,
                headingPath: accHeadingPath,
                text: `${prefix}${accBody.trim()}`,
            });
            accBody = '';
        };
        for (const block of blocks) {
            const sameSection = block.headingId === accHeadingId && block.headingPath.join('/') === accHeadingPath.join('/');
            const prefix = block.headingPath.length > 0 ? `${block.headingPath.join(' / ')}\n` : '';
            const blockLen = prefix.length + block.text.length;
            if (blockLen > chunkSize) {
                flushAcc();
                rawChunks.push(...splitParagraphWithHeading(block, chunkSize, overlap));
                accHeadingId = block.headingId;
                accHeadingPath = block.headingPath;
                continue;
            }
            if (!sameSection) {
                flushAcc();
                accHeadingId = block.headingId;
                accHeadingPath = block.headingPath;
                accBody = block.text;
                continue;
            }
            const nextCandidate = accBody ? `${accBody}\n\n${block.text}` : block.text;
            if (prefix.length + nextCandidate.length > chunkSize && accBody) {
                const previousBody = accBody;
                flushAcc();
                const tail = takeTrailingOverlap(previousBody, Math.min(overlap, Math.floor(chunkSize / 2)));
                accBody =
                    tail && prefix.length + tail.length + block.text.length + 1 <= chunkSize
                        ? `${tail} ${block.text}`
                        : block.text;
            }
            else {
                accBody = nextCandidate;
            }
        }
        flushAcc();
    }
    const filteredChunks = rawChunks.filter((chunk) => chunk.text.length >= minChunkLength);
    const selectedIndices = selectRepresentativeIndices(filteredChunks.length, maxPassagesPerDoc);
    const selectedChunks = selectedIndices.map((idx) => filteredChunks[idx]);
    const passages = selectedChunks.map((chunk, passageIndex) => {
        const canonicalText = buildCanonicalPassageText(document.title, chunk.text);
        const contentHash = sha256HexSync(canonicalText);
        const tokens = tokenizeText(chunk.text, { filterStopwords: true });
        return {
            id: createPassageId(document.url, passageIndex),
            documentUrl: document.url,
            documentTitle: document.title,
            locale: document.locale,
            passageIndex,
            headingId: chunk.headingId,
            headingPath: chunk.headingPath,
            text: chunk.text,
            canonicalText,
            contentHash,
            charLength: chunk.text.length,
            tokenCount: tokens.length,
        };
    });
    const context = {
        url: document.url,
        title: document.title,
        description: (document.description || '').slice(0, 240),
        locale: document.locale,
        tags: document.tags ?? [],
        tagLabels: document.tagLabels ?? document.tags ?? [],
        keywords: document.keywords ?? [],
        text: fullCleanText,
        contentHash: sha256HexSync(`context:${document.title}|${fullCleanText}`),
        charLength: fullCleanText.length,
    };
    return { passages, context };
}
