import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { buildCorpusArtifacts } from '../corpus/index-builder.ts';
import { measureIndexPayload } from '../corpus/ingester.ts';
import { DeterministicBilingualEmbedder } from '../retrieval/embedders.ts';
import { simulateCloudflareBudget } from '../bench/budget.ts';
import { runBenchmarkMatrix } from '../bench/runner.ts';
import {
  SYNTHETIC_DOCUMENTS,
  SYNTHETIC_EVAL_CASES,
  SYNTHETIC_SEED,
} from '../bench/synthetic.ts';

const execFileAsync = promisify(execFile);

export interface DemoBuildSummary {
  seed: number;
  documents: number;
  evalCases: number;
  passagesByChunkSize: Record<
    number,
    { passages: number; rawBytes: number; gzipBytes: number; gzipKB: number }
  >;
  contractsPassed: number;
  contractsTotal: number;
  outDir: string;
}

export async function buildDemoArtifacts(outDir: string): Promise<DemoBuildSummary> {
  const dataDir = path.join(outDir, 'data');
  await mkdir(dataDir, { recursive: true });
  await writeFile(path.join(outDir, '.nojekyll'), '', 'utf8');

  const projectRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
  await execFileAsync('npx', ['tsc', '-p', 'tsconfig.demo.json'], { cwd: projectRoot });

  const embedder = new DeterministicBilingualEmbedder(256);
  const chunkSizes = [300, 600, 1200] as const;
  const thresholds = [0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.75, 0.8];

  const [allReport, devReport, holdoutReport] = await Promise.all([
    runBenchmarkMatrix({
      documents: SYNTHETIC_DOCUMENTS,
      cases: SYNTHETIC_EVAL_CASES,
      chunkSizes: [...chunkSizes],
      strategies: ['bm25', 'dense', 'hybrid-rrf'],
      thresholds,
      split: 'all',
      embedder,
    }),
    runBenchmarkMatrix({
      documents: SYNTHETIC_DOCUMENTS,
      cases: SYNTHETIC_EVAL_CASES,
      chunkSizes: [...chunkSizes],
      strategies: ['bm25', 'dense', 'hybrid-rrf'],
      thresholds,
      split: 'dev',
      embedder,
    }),
    runBenchmarkMatrix({
      documents: SYNTHETIC_DOCUMENTS,
      cases: SYNTHETIC_EVAL_CASES,
      chunkSizes: [...chunkSizes],
      strategies: ['bm25', 'dense', 'hybrid-rrf'],
      thresholds,
      split: 'holdout',
      embedder,
    }),
  ]);

  const passagesByChunkSize: Record<
    number,
    { passages: number; rawBytes: number; gzipBytes: number; gzipKB: number }
  > = {};

  for (const chunkSize of chunkSizes) {
    const overlap = Math.min(Math.floor(chunkSize * 0.1), 120);
    const built = buildCorpusArtifacts(SYNTHETIC_DOCUMENTS, { chunkSize, overlap });
    const sizes = measureIndexPayload(built.index);
    const passageVectors = await embedder.embed(built.passages.map((p) => p.canonicalText));
    passagesByChunkSize[chunkSize] = {
      passages: built.passages.length,
      ...sizes,
    };

    const chunkPayload = {
      chunkSize,
      overlap,
      ...sizes,
      index: built.index,
      contexts: built.contexts,
      passages: built.passages.map((p, idx) => ({
        id: p.id,
        documentUrl: p.documentUrl,
        documentTitle: p.documentTitle,
        locale: p.locale,
        passageIndex: p.passageIndex,
        headingId: p.headingId,
        headingPath: p.headingPath,
        text: p.text,
        contentHash: p.contentHash,
        charLength: p.charLength,
        tokenCount: p.tokenCount,
        vector: passageVectors[idx]!.map((v) => Number(v.toFixed(4))),
      })),
    };
    await writeFile(
      path.join(dataDir, `corpus-${chunkSize}.json`),
      JSON.stringify(chunkPayload),
      'utf8',
    );
  }

  const budgetCurves = [384, 768, 1024, 1536].map((dimensions) =>
    simulateCloudflareBudget({
      passages: passagesByChunkSize[300]?.passages ?? 487,
      dimensions,
      monthlyNewPassages: 100,
      expectedMonthlyQueries: 10_000,
    }),
  );

  const summaryBundle = {
    seed: SYNTHETIC_SEED,
    generatedAt: new Date().toISOString(),
    embedder: {
      provider: embedder.provider,
      model: embedder.model,
      dimensions: embedder.dimensions,
      fingerprint: embedder.fingerprint,
    },
    corpus: {
      documentCount: SYNTHETIC_DOCUMENTS.length,
      evalCaseCount: SYNTHETIC_EVAL_CASES.length,
      passagesByChunkSize,
      articles: SYNTHETIC_DOCUMENTS.map((d) => ({
        url: d.url,
        title: d.title,
        locale: d.locale,
        tags: d.tags ?? [],
      })),
    },
    evalCases: SYNTHETIC_EVAL_CASES,
    matrices: {
      all: allReport.rows,
      dev: devReport.rows,
      holdout: holdoutReport.rows,
    },
    contracts: allReport.contracts,
    budgetCurves,
  };

  await writeFile(path.join(dataDir, 'demo-summary.json'), JSON.stringify(summaryBundle), 'utf8');

  return {
    seed: SYNTHETIC_SEED,
    documents: SYNTHETIC_DOCUMENTS.length,
    evalCases: SYNTHETIC_EVAL_CASES.length,
    passagesByChunkSize,
    contractsPassed: allReport.contracts.filter((c) => c.passed).length,
    contractsTotal: allReport.contracts.length,
    outDir,
  };
}
