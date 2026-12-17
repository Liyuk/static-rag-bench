import {
  deriveDocumentUrl,
  detectFramework,
  detectLocale,
  extractFallbackTitle,
  parseFrontmatter,
  stringListFromFrontmatter,
} from './frontmatter.ts';
import { buildCorpusArtifacts, type BuiltCorpusArtifacts } from './index-builder.ts';
import { DeterministicBilingualEmbedder } from '../retrieval/embedders.ts';
import type { DensePassageEntry } from '../retrieval/dense.ts';
import type {
  ChunkMode,
  CleanContextDocument,
  CompactChatIndex,
  Embedder,
  Locale,
  SourceDocument,
} from '../types.ts';

export const CLOUDFLARE_PAGES_MAX_ASSET_BYTES = 25 * 1024 * 1024;
export const SUPPORTED_LOCAL_EXTENSIONS_RE = /\.(md|mdx|txt)$/i;

export interface BrowserMarkdownFileInput {
  name: string;
  content: string;
  path?: string;
}

export interface BrowserCorpusFootprint {
  rawBytes: number;
  gzipBytes: number;
  gzipEstimated: boolean;
  rawKB: number;
  gzipKB: number;
  cfAssetLimitBytes: number;
  cfAssetLimitMiB: number;
  rawPctOfCfLimit: number;
  gzipPctOfCfLimit: number;
  withinCfAssetLimit: boolean;
}

export interface BrowserLocalCorpusBundle {
  documents: SourceDocument[];
  fileNames: string[];
  skippedFiles: string[];
  localesPresent: Locale[];
  chunkMode: ChunkMode;
  chunkSize: number;
  overlap: number;
  artifacts: BuiltCorpusArtifacts;
  index: CompactChatIndex;
  contextsByUrl: Map<string, CleanContextDocument>;
  expectedHashes: Map<string, string>;
  denseEntries: DensePassageEntry[];
  footprint: BrowserCorpusFootprint;
}

export interface BrowserIngestOptions {
  chunkMode?: ChunkMode;
  chunkSize?: number;
  overlap?: number;
  embedder?: Embedder;
}

export function isSupportedMarkdownFileName(fileName: string): boolean {
  return SUPPORTED_LOCAL_EXTENSIONS_RE.test(fileName.trim());
}

export function estimateGzipBytesFallback(rawBytes: number): number {
  if (rawBytes <= 0) return 0;
  // Compact JSON with base64 varint postings + UTF-8 prose typically compresses to ~42-50% with gzip.
  return Math.max(24, Math.round(rawBytes * 0.45));
}

export async function measureBrowserIndexFootprint(
  index: CompactChatIndex,
): Promise<BrowserCorpusFootprint> {
  const json = JSON.stringify(index);
  const rawBytes = new TextEncoder().encode(json).byteLength;

  let gzipBytes = 0;
  let gzipEstimated = true;

  if (typeof CompressionStream === 'function' && typeof Blob === 'function' && typeof Response === 'function') {
    try {
      const encoded = new TextEncoder().encode(json);
      const stream = new Blob([encoded]).stream().pipeThrough(new CompressionStream('gzip'));
      const compressed = await new Response(stream).arrayBuffer();
      gzipBytes = compressed.byteLength;
      gzipEstimated = false;
    } catch {
      gzipBytes = estimateGzipBytesFallback(rawBytes);
      gzipEstimated = true;
    }
  } else {
    gzipBytes = estimateGzipBytesFallback(rawBytes);
    gzipEstimated = true;
  }

  const cfAssetLimitBytes = CLOUDFLARE_PAGES_MAX_ASSET_BYTES;
  const cfAssetLimitMiB = 25;

  return {
    rawBytes,
    gzipBytes,
    gzipEstimated,
    rawKB: Number((rawBytes / 1024).toFixed(2)),
    gzipKB: Number((gzipBytes / 1024).toFixed(2)),
    cfAssetLimitBytes,
    cfAssetLimitMiB,
    rawPctOfCfLimit: Number(((rawBytes / cfAssetLimitBytes) * 100).toFixed(4)),
    gzipPctOfCfLimit: Number(((gzipBytes / cfAssetLimitBytes) * 100).toFixed(4)),
    withinCfAssetLimit: rawBytes <= cfAssetLimitBytes && gzipBytes <= cfAssetLimitBytes,
  };
}

export function parseBrowserMarkdownFiles(
  files: readonly BrowserMarkdownFileInput[],
): { documents: SourceDocument[]; fileNames: string[]; skippedFiles: string[] } {
  const documents: SourceDocument[] = [];
  const fileNames: string[] = [];
  const skippedFiles: string[] = [];
  const usedUrls = new Set<string>();

  for (const file of files) {
    const rawPath = (file.path || file.name || '').replace(/\\/g, '/').replace(/^\/+/, '');
    const baseName = rawPath.split('/').pop() ?? rawPath;
    if (!baseName || !isSupportedMarkdownFileName(baseName) || !file.content.trim()) {
      skippedFiles.push(file.name || rawPath || 'unnamed');
      continue;
    }

    const normalizedForParser = rawPath.replace(/\.txt$/i, '.md');
    const parsed = parseFrontmatter(file.content);
    const framework = detectFramework(parsed, normalizedForParser);
    const title =
      typeof parsed.data.title === 'string' && parsed.data.title.trim()
        ? parsed.data.title.trim()
        : extractFallbackTitle(parsed.body, rawPath);
    const locale = detectLocale(parsed.data, normalizedForParser, `${title}\n${parsed.body.slice(0, 600)}`);
    let url = deriveDocumentUrl(parsed.data, normalizedForParser, locale, framework);

    if (usedUrls.has(url)) {
      let suffix = 2;
      const stem = url.replace(/\/$/, '');
      while (usedUrls.has(`${stem}-${suffix}/`)) {
        suffix += 1;
      }
      url = `${stem}-${suffix}/`;
    }
    usedUrls.add(url);

    const tags = stringListFromFrontmatter(parsed.data.tags);
    const keywords = [
      ...stringListFromFrontmatter(parsed.data.keywords),
      ...(typeof parsed.data.primaryQuery === 'string' ? [parsed.data.primaryQuery] : []),
      ...stringListFromFrontmatter(parsed.data.relatedQueries),
    ];

    documents.push({
      id: rawPath,
      url,
      title,
      description:
        typeof parsed.data.description === 'string' ? parsed.data.description.trim() : '',
      locale,
      framework,
      draft: parsed.data.draft === true,
      tags,
      tagLabels: tags,
      keywords,
      body: parsed.body,
      filePath: rawPath,
    });
    fileNames.push(baseName);
  }

  return { documents, fileNames, skippedFiles };
}

export async function ingestBrowserMarkdownFiles(
  files: readonly BrowserMarkdownFileInput[],
  options: BrowserIngestOptions = {},
): Promise<BrowserLocalCorpusBundle> {
  const chunkMode: ChunkMode = options.chunkMode ?? 'heading';
  const chunkSize = options.chunkSize ?? 300;
  const overlap =
    options.overlap ?? (chunkMode === 'fixed' ? 0 : Math.min(Math.floor(chunkSize * 0.15), 120));
  const embedder = options.embedder ?? new DeterministicBilingualEmbedder(256);

  const { documents, fileNames, skippedFiles } = parseBrowserMarkdownFiles(files);
  const artifacts = buildCorpusArtifacts(documents, {
    chunkSize,
    overlap,
    chunkMode,
    minChunkLength: 1,
    includeDrafts: true,
  });

  const vectors =
    artifacts.passages.length > 0
      ? await embedder.embed(artifacts.passages.map((p) => p.canonicalText))
      : [];

  const contextsByUrl = new Map(artifacts.contexts.map((c) => [c.url, c]));
  const expectedHashes = new Map<string, string>();
  const denseEntries: DensePassageEntry[] = artifacts.passages.map((passage, idx) => {
    expectedHashes.set(passage.id, passage.contentHash);
    return {
      passage,
      vector: vectors[idx] ?? [],
    };
  });

  const footprint = await measureBrowserIndexFootprint(artifacts.index);
  const localesPresent = [...new Set(documents.map((d) => d.locale))];

  return {
    documents,
    fileNames,
    skippedFiles,
    localesPresent,
    chunkMode,
    chunkSize,
    overlap,
    artifacts,
    index: artifacts.index,
    contextsByUrl,
    expectedHashes,
    denseEntries,
    footprint,
  };
}
