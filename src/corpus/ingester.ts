import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import {
  deriveDocumentUrl,
  detectFramework,
  detectLocale,
  extractFallbackTitle,
  parseFrontmatter,
  stringListFromFrontmatter,
} from './frontmatter.ts';
import { buildCorpusArtifacts, type BuiltCorpusArtifacts } from './index-builder.ts';
import { planVectorSync, type VectorSyncPlan } from './sync-manifest.ts';
import type { Embedder, FrameworkFlavor, SourceDocument, VectorSyncManifest } from '../types.ts';
import type { ChunkOptions } from './chunker.ts';

export interface IngestDirectoryOptions extends ChunkOptions {
  rootDir: string;
  framework?: FrameworkFlavor;
  includeDrafts?: boolean;
  outDir?: string;
  previousManifestPath?: string;
  embedder?: Pick<Embedder, 'provider' | 'model' | 'dimensions' | 'fingerprint'>;
}

export interface IngestReport {
  rootDir: string;
  documentCount: number;
  skippedDrafts: number;
  passageCount: number;
  vocabularyCount: number;
  rawBytes: number;
  gzipBytes: number;
  gzipKB: number;
  artifacts: BuiltCorpusArtifacts;
  syncPlan: VectorSyncPlan;
  writtenFiles: string[];
}

async function walkMarkdownFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...await walkMarkdownFiles(full));
    } else if (/\.(md|mdx)$/i.test(entry.name) && !entry.name.startsWith('_')) {
      results.push(full);
    }
  }
  return results.sort();
}

export async function loadCorpusFromDirectory(
  rootDir: string,
  options: { framework?: FrameworkFlavor; includeDrafts?: boolean } = {},
): Promise<{ documents: SourceDocument[]; skippedDrafts: number }> {
  const files = await walkMarkdownFiles(rootDir);
  const documents: SourceDocument[] = [];
  let skippedDrafts = 0;

  for (const filePath of files) {
    const raw = await readFile(filePath, 'utf8');
    const parsed = parseFrontmatter(raw);
    const isDraft = parsed.data.draft === true;
    if (isDraft && !options.includeDrafts) {
      skippedDrafts += 1;
      continue;
    }

    const rel = path.relative(rootDir, filePath).split(path.sep).join('/');
    const framework = options.framework ?? detectFramework(parsed, rel);
    const title =
      typeof parsed.data.title === 'string' && parsed.data.title.trim()
        ? parsed.data.title.trim()
        : extractFallbackTitle(parsed.body, rel);
    const locale = detectLocale(parsed.data, rel, `${title}\n${parsed.body.slice(0, 600)}`);
    const url = deriveDocumentUrl(parsed.data, rel, locale, framework);
    const tags = stringListFromFrontmatter(parsed.data.tags);
    const keywords = [
      ...stringListFromFrontmatter(parsed.data.keywords),
      ...(typeof parsed.data.primaryQuery === 'string' ? [parsed.data.primaryQuery] : []),
      ...stringListFromFrontmatter(parsed.data.relatedQueries),
    ];

    documents.push({
      id: rel,
      url,
      title,
      description:
        typeof parsed.data.description === 'string' ? parsed.data.description.trim() : '',
      locale,
      framework,
      draft: isDraft,
      tags,
      tagLabels: tags,
      keywords,
      body: parsed.body,
      createdAt:
        typeof parsed.data.createdAt === 'string'
          ? parsed.data.createdAt
          : typeof parsed.data.date === 'string'
            ? parsed.data.date
            : undefined,
      filePath: rel,
    });
  }

  return { documents, skippedDrafts };
}

export function measureIndexPayload(indexObj: unknown): {
  rawBytes: number;
  gzipBytes: number;
  gzipKB: number;
} {
  const json = JSON.stringify(indexObj);
  const rawBuffer = Buffer.from(json, 'utf8');
  const gzipBuffer = gzipSync(rawBuffer);
  return {
    rawBytes: rawBuffer.byteLength,
    gzipBytes: gzipBuffer.byteLength,
    gzipKB: Number((gzipBuffer.byteLength / 1024).toFixed(2)),
  };
}

export async function ingestCorpusDirectory(options: IngestDirectoryOptions): Promise<IngestReport> {
  const { documents, skippedDrafts } = await loadCorpusFromDirectory(options.rootDir, {
    framework: options.framework,
    includeDrafts: options.includeDrafts,
  });

  const artifacts = buildCorpusArtifacts(documents, {
    chunkSize: options.chunkSize,
    overlap: options.overlap,
    maxPassagesPerDoc: options.maxPassagesPerDoc,
    minChunkLength: options.minChunkLength,
    includeDrafts: options.includeDrafts,
  });

  const embedderMeta = options.embedder ?? {
    provider: 'deterministic-local',
    model: 'char-ngram-concept-v1',
    dimensions: 256,
    fingerprint: 'deterministic-local/char-ngram-concept-v1@256',
  };

  let previousManifest: VectorSyncManifest | undefined;
  if (options.previousManifestPath) {
    try {
      previousManifest = JSON.parse(
        await readFile(options.previousManifestPath, 'utf8'),
      ) as VectorSyncManifest;
    } catch {
      previousManifest = undefined;
    }
  }

  const syncPlan = planVectorSync(artifacts.passages, embedderMeta, previousManifest);
  const sizes = measureIndexPayload(artifacts.index);
  const writtenFiles: string[] = [];

  if (options.outDir) {
    await mkdir(options.outDir, { recursive: true });
    const mainIndexPath = path.join(options.outDir, 'chat-index.json');
    await writeFile(mainIndexPath, `${JSON.stringify(artifacts.index, null, 2)}\n`, 'utf8');
    writtenFiles.push(mainIndexPath);

    const localeDir = path.join(options.outDir, 'chat-index');
    await mkdir(localeDir, { recursive: true });
    for (const locale of ['zh-CN', 'en'] as const) {
      const localePath = path.join(localeDir, `${locale}.json`);
      await writeFile(
        localePath,
        `${JSON.stringify(artifacts.indexesByLocale[locale], null, 2)}\n`,
        'utf8',
      );
      writtenFiles.push(localePath);
    }

    for (const ctx of artifacts.contexts) {
      const cleanRel = ctx.url.replace(/^\/+/, '').replace(/\/+$/, '') || 'index';
      const ctxPath = path.join(options.outDir, 'chat-context', `${cleanRel}.json`);
      await mkdir(path.dirname(ctxPath), { recursive: true });
      await writeFile(ctxPath, `${JSON.stringify(ctx, null, 2)}\n`, 'utf8');
      writtenFiles.push(ctxPath);
    }

    const manifestPath = path.join(options.outDir, 'vector-sync-manifest.json');
    await writeFile(manifestPath, `${JSON.stringify(syncPlan.manifest, null, 2)}\n`, 'utf8');
    writtenFiles.push(manifestPath);
  }

  return {
    rootDir: options.rootDir,
    documentCount: artifacts.contexts.length,
    skippedDrafts,
    passageCount: artifacts.passages.length,
    vocabularyCount: artifacts.index.vocabularyOffsets.length - 1,
    ...sizes,
    artifacts,
    syncPlan,
    writtenFiles,
  };
}
