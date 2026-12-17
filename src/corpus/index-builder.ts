import { chunkDocument, type ChunkOptions } from './chunker.ts';
import { tokenizeUnique } from './tokenizer.ts';
import type {
  ChunkMode,
  CleanContextDocument,
  CompactChatIndex,
  IndexedDocumentRecord,
  Locale,
  PassageRecord,
  SourceDocument,
} from '../types.ts';

export interface BuiltCorpusArtifacts {
  index: CompactChatIndex;
  indexesByLocale: Record<Locale, CompactChatIndex>;
  passages: PassageRecord[];
  contexts: CleanContextDocument[];
}

function encodeBase64Bytes(bytes: number[]): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.slice(offset, offset + chunkSize));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function compileCompactIndex(
  indexedEntries: Array<{
    record: IndexedDocumentRecord;
    vocabulary: string[];
    titleTermIds: number[];
    descriptionTermIds: number[];
    keywordTermIds: number[];
    passageTermIds: number[][];
  }>,
  locale: Locale | 'multi',
  chunkConfig: { chunkSize: number; overlap: number; maxPassagesPerDoc: number; chunkMode?: ChunkMode },
): CompactChatIndex {
  const globalVocab = [
    ...new Set(indexedEntries.flatMap((entry) => entry.vocabulary)),
  ].sort();
  const globalTermId = new Map(globalVocab.map((term, idx) => [term, idx]));
  const postings: Array<Array<[number, number, number[]]>> = Array.from(
    { length: globalVocab.length },
    () => [],
  );

  indexedEntries.forEach((entry, docId) => {
    const titleSet = new Set(entry.titleTermIds);
    const descSet = new Set(entry.descriptionTermIds);
    const keySet = new Set(entry.keywordTermIds);
    const localToPassages = new Map<number, number[]>();

    entry.passageTermIds.forEach((termIds, passageId) => {
      for (const localId of termIds) {
        const list = localToPassages.get(localId) ?? [];
        list.push(passageId);
        localToPassages.set(localId, list);
      }
    });

    for (let localId = 0; localId < entry.vocabulary.length; localId += 1) {
      const term = entry.vocabulary[localId]!;
      const gid = globalTermId.get(term)!;
      const fieldFlags =
        Number(titleSet.has(localId)) |
        (Number(descSet.has(localId)) << 1) |
        (Number(keySet.has(localId)) << 2);
      postings[gid]!.push([docId, fieldFlags, localToPassages.get(localId) ?? []]);
    }
  });

  const postingBytes: number[] = [];
  const postingOffsets: number[] = [];
  const writeVarint = (value: number) => {
    let remaining = value >>> 0;
    while (remaining >= 0x80) {
      postingBytes.push((remaining & 0x7f) | 0x80);
      remaining >>>= 7;
    }
    postingBytes.push(remaining);
  };

  for (const termPostings of postings) {
    postingOffsets.push(postingBytes.length);
    writeVarint(termPostings.length);
    let prevDocId = 0;
    for (const [docId, fieldFlags, passageIds] of termPostings) {
      writeVarint(docId - prevDocId);
      prevDocId = docId;
      writeVarint(fieldFlags);
      writeVarint(passageIds.length);
      let prevPassageId = 0;
      for (const pid of passageIds) {
        writeVarint(pid - prevPassageId);
        prevPassageId = pid;
      }
    }
  }

  let vocabularyText = '';
  const vocabularyOffsets: number[] = [];
  for (const term of globalVocab) {
    vocabularyOffsets.push(vocabularyText.length);
    vocabularyText += `${term}\n`;
  }
  vocabularyOffsets.push(vocabularyText.length);

  return {
    version: 1,
    locale,
    generatedAt: '2026-12-14T00:00:00.000Z',
    chunkConfig,
    vocabulary: vocabularyText,
    vocabularyOffsets,
    postingOffsets,
    postings: encodeBase64Bytes(postingBytes),
    documents: indexedEntries.map((entry) => entry.record),
  };
}

export function buildCorpusArtifacts(
  documents: SourceDocument[],
  options: ChunkOptions & { includeDrafts?: boolean } = {},
): BuiltCorpusArtifacts {
  const chunkSize = options.chunkSize ?? 600;
  const overlap = options.overlap ?? 0;
  const maxPassagesPerDoc = options.maxPassagesPerDoc ?? Number.POSITIVE_INFINITY;
  const includeDrafts = options.includeDrafts ?? false;
  const chunkMode: ChunkMode = options.chunkMode ?? 'heading';

  const activeDocs = documents.filter((doc) => includeDrafts || !doc.draft);
  const passages: PassageRecord[] = [];
  const contexts: CleanContextDocument[] = [];
  const indexedEntries: Array<{
    record: IndexedDocumentRecord;
    vocabulary: string[];
    titleTermIds: number[];
    descriptionTermIds: number[];
    keywordTermIds: number[];
    passageTermIds: number[][];
  }> = [];

  for (const doc of activeDocs) {
    const chunked = chunkDocument(doc, {
      chunkSize,
      overlap,
      maxPassagesPerDoc,
      minChunkLength: options.minChunkLength,
      chunkMode,
    });
    if (chunked.passages.length === 0) continue;

    passages.push(...chunked.passages);
    contexts.push(chunked.context);

    const titleTerms = tokenizeUnique(doc.title);
    const descriptionTerms = tokenizeUnique((doc.description || '').slice(0, 240));
    const keywordTerms = tokenizeUnique(
      [...(doc.keywords ?? []), ...(doc.tagLabels ?? []), ...(doc.tags ?? [])].join('\n'),
    );
    const passageTermsList = chunked.passages.map((p) => tokenizeUnique(p.text));
    const docVocab = [
      ...new Set([
        ...titleTerms,
        ...descriptionTerms,
        ...keywordTerms,
        ...passageTermsList.flatMap((set) => [...set]),
      ]),
    ].sort();
    const localIds = new Map(docVocab.map((term, idx) => [term, idx]));
    const encodeSet = (set: Set<string>) =>
      [...set].map((term) => localIds.get(term)!).sort((a, b) => a - b);

    indexedEntries.push({
      record: {
        url: doc.url,
        title: doc.title,
        description: (doc.description || '').slice(0, 240),
        locale: doc.locale,
        tags: doc.tags ?? [],
        tagLabels: doc.tagLabels ?? doc.tags ?? [],
        keywords: doc.keywords ?? [],
        excerpts: chunked.passages.map((p) => p.text),
        passageHashes: chunked.passages.map((p) => p.contentHash),
        headingIds: chunked.passages.map((p) => p.headingId),
        headingPaths: chunked.passages.map((p) => p.headingPath),
        docTokenLengths: chunked.passages.map((p) => p.tokenCount),
      },
      vocabulary: docVocab,
      titleTermIds: encodeSet(titleTerms),
      descriptionTermIds: encodeSet(descriptionTerms),
      keywordTermIds: encodeSet(keywordTerms),
      passageTermIds: passageTermsList.map(encodeSet),
    });
  }

  const chunkConfig = {
    chunkSize,
    overlap,
    maxPassagesPerDoc: Number.isFinite(maxPassagesPerDoc) ? maxPassagesPerDoc : 0,
    chunkMode,
  };

  return {
    index: compileCompactIndex(indexedEntries, 'multi', chunkConfig),
    indexesByLocale: {
      'zh-CN': compileCompactIndex(
        indexedEntries.filter((entry) => entry.record.locale === 'zh-CN'),
        'zh-CN',
        chunkConfig,
      ),
      en: compileCompactIndex(
        indexedEntries.filter((entry) => entry.record.locale === 'en'),
        'en',
        chunkConfig,
      ),
    },
    passages,
    contexts,
  };
}
