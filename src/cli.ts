import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ingestCorpusDirectory, loadCorpusFromDirectory } from './corpus/ingester.ts';
import { planVectorSync } from './corpus/sync-manifest.ts';
import { buildCorpusArtifacts } from './corpus/index-builder.ts';
import {
  DeterministicBilingualEmbedder,
  OllamaEmbedder,
  OpenAICompatibleEmbedder,
  WorkersAIEmbedder,
} from './retrieval/embedders.ts';
import { simulateCloudflareBudget } from './bench/budget.ts';
import { formatMatrixMarkdown, runBenchmarkMatrix } from './bench/runner.ts';
import {
  loadRealCorpusDocuments,
  REAL_CORPUS_DIR,
  REAL_CORPUS_EVAL_CASES,
} from './bench/real-corpus.ts';
import { SYNTHETIC_DOCUMENTS, SYNTHETIC_EVAL_CASES } from './bench/synthetic.ts';
import { buildDemoArtifacts } from './demo/build-demo.ts';
import type {
  Embedder,
  EvalCase,
  EvalCaseSplit,
  FrameworkFlavor,
  RetrievalStrategy,
  VectorSyncManifest,
} from './types.ts';

function parseArgs(argv: string[]): { command: string; flags: Record<string, string | boolean> } {
  const [command = 'help', ...rest] = argv;
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i]!;
    if (!token.startsWith('--')) continue;
    const eqIndex = token.indexOf('=');
    if (eqIndex !== -1) {
      flags[token.slice(2, eqIndex)] = token.slice(eqIndex + 1);
    } else {
      const next = rest[i + 1];
      if (next && !next.startsWith('--')) {
        flags[token.slice(2)] = next;
        i += 1;
      } else {
        flags[token.slice(2)] = true;
      }
    }
  }
  return { command, flags };
}

function createEmbedderFromFlags(flags: Record<string, string | boolean>): Embedder {
  const provider = String(flags.embedder ?? 'deterministic');
  const dims = Number(flags.dims ?? (provider === 'deterministic' ? 256 : 1024));
  if (provider === 'ollama') {
    return new OllamaEmbedder({
      model: String(flags.model ?? 'bge-m3'),
      dimensions: dims,
      baseUrl: typeof flags['base-url'] === 'string' ? flags['base-url'] : undefined,
    });
  }
  if (provider === 'workers-ai') {
    return new WorkersAIEmbedder({
      accountId: String(flags['account-id'] ?? process.env.CLOUDFLARE_ACCOUNT_ID ?? ''),
      apiToken: String(flags['api-token'] ?? process.env.CLOUDFLARE_API_TOKEN ?? ''),
      model: String(flags.model ?? '@cf/baai/bge-m3'),
      dimensions: dims,
    });
  }
  if (provider === 'openai') {
    return new OpenAICompatibleEmbedder({
      apiKey: String(flags['api-key'] ?? process.env.OPENAI_API_KEY ?? ''),
      model: String(flags.model ?? 'text-embedding-3-small'),
      dimensions: dims,
      baseUrl: typeof flags['base-url'] === 'string' ? flags['base-url'] : undefined,
    });
  }
  return new DeterministicBilingualEmbedder(dims);
}

function parseNumberList(raw: string | boolean | undefined, fallback: number[]): number[] {
  if (typeof raw !== 'string') return fallback;
  return raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n));
}

function printUsage(): void {
  console.log(`static-rag-bench v1.3.0

Usage:
  static-rag-bench ingest --corpus <dir> [--out <dir>] [--framework astro|vitepress|docusaurus|hugo|markdown] [--chunk-size 600] [--overlap 60] [--max-passages 0] [--include-drafts]
  static-rag-bench eval [--corpus <dir> --cases <file.json>] [--strategy bm25|dense|hybrid-rrf] [--threshold 0.60] [--chunk-size 600] [--split all|dev|holdout] [--embedder deterministic|ollama|workers-ai|openai]
  static-rag-bench compare [--corpus <dir> --cases <file.json>] [--chunk-sizes 300,600,1200] [--thresholds 0.45,0.55,0.60,0.65,0.70] [--split all|dev|holdout] [--out <report.json>]
  static-rag-bench budget [--passages 4224] [--dims 1024] [--monthly-new 100] [--monthly-queries 10000] [--neurons-per-query 5]
  static-rag-bench sync-plan [--corpus <dir>] [--previous <manifest.json>] [--chunk-size 600] [--embedder deterministic|ollama|workers-ai] [--out <plan.json>]
  static-rag-bench build-demo [--out docs]
`);
}

export async function runCli(argv: string[]): Promise<number> {
  const { command, flags } = parseArgs(argv);

  if (command === 'help' || command === '--help' || command === '-h') {
    printUsage();
    return 0;
  }

  if (command === 'ingest') {
    const rootDir = String(flags.corpus ?? '');
    if (!rootDir) {
      console.error('Missing required --corpus <dir> argument.');
      return 1;
    }
    const maxPassagesRaw = Number(flags['max-passages'] ?? 0);
    const report = await ingestCorpusDirectory({
      rootDir: path.resolve(rootDir),
      outDir: typeof flags.out === 'string' ? path.resolve(flags.out) : undefined,
      framework: typeof flags.framework === 'string' ? (flags.framework as FrameworkFlavor) : undefined,
      chunkSize: Number(flags['chunk-size'] ?? 600),
      overlap: Number(flags.overlap ?? 60),
      maxPassagesPerDoc: maxPassagesRaw > 0 ? maxPassagesRaw : Number.POSITIVE_INFINITY,
      includeDrafts: flags['include-drafts'] === true,
      previousManifestPath: typeof flags.previous === 'string' ? path.resolve(flags.previous) : undefined,
    });
    console.log(
      JSON.stringify(
        {
          rootDir: report.rootDir,
          documentCount: report.documentCount,
          skippedDrafts: report.skippedDrafts,
          passageCount: report.passageCount,
          vocabularyCount: report.vocabularyCount,
          rawBytes: report.rawBytes,
          gzipBytes: report.gzipBytes,
          gzipKB: report.gzipKB,
          syncUpsertCount: report.syncPlan.upsert.length,
          syncDeleteCount: report.syncPlan.deleteIds.length,
          writtenFiles: report.writtenFiles,
        },
        null,
        2,
      ),
    );
    return 0;
  }

  const hasLocalRealCorpus = existsSync(REAL_CORPUS_DIR);

  if (command === 'eval' || command === 'compare') {
    const documents =
      typeof flags.corpus === 'string'
        ? (
            await loadCorpusFromDirectory(path.resolve(flags.corpus), {
              includeDrafts: flags['include-drafts'] === true,
            })
          ).documents
        : hasLocalRealCorpus
          ? await loadRealCorpusDocuments()
          : SYNTHETIC_DOCUMENTS;

    const cases: EvalCase[] =
      typeof flags.cases === 'string'
        ? (JSON.parse(await readFile(path.resolve(flags.cases), 'utf8')) as EvalCase[])
        : hasLocalRealCorpus && typeof flags.corpus !== 'string'
          ? REAL_CORPUS_EVAL_CASES
          : SYNTHETIC_EVAL_CASES;

    const embedder = createEmbedderFromFlags(flags);
    const split = (typeof flags.split === 'string' ? flags.split : 'all') as 'all' | EvalCaseSplit;

    const report =
      command === 'eval'
        ? await runBenchmarkMatrix({
            documents,
            cases,
            chunkSizes: [Number(flags['chunk-size'] ?? 600)],
            strategies: [
              (typeof flags.strategy === 'string'
                ? flags.strategy
                : 'hybrid-rrf') as RetrievalStrategy,
            ],
            thresholds: [Number(flags.threshold ?? 0.6)],
            split,
            embedder,
          })
        : await runBenchmarkMatrix({
            documents,
            cases,
            chunkSizes: parseNumberList(flags['chunk-sizes'], [300, 600, 1200]),
            strategies: ['bm25', 'dense', 'hybrid-rrf'],
            thresholds: parseNumberList(flags.thresholds, [0.45, 0.55, 0.6, 0.65, 0.7]),
            split,
            embedder,
          });

    if (typeof flags.out === 'string') {
      const outPath = path.resolve(flags.out);
      await mkdir(path.dirname(outPath), { recursive: true });
      await writeFile(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }

    if (flags.json === true) {
      console.log(JSON.stringify(report, null, 2));
    } else {
      console.log(`Embedder: ${report.embedderFingerprint} | Docs: ${report.corpusDocuments} | Split: ${split}`);
      console.log('');
      console.log(formatMatrixMarkdown(report));
      const warnings = report.rows[0]?.metrics.provenanceWarnings ?? [];
      if (warnings.length > 0) {
        console.warn(`\nWARNING: ${warnings.join(' ')}`);
      }
      console.log('\nRouting Contracts:');
      for (const contract of report.contracts) {
        console.log(
          `  [${contract.passed ? 'PASS' : 'FAIL'}] ${contract.name}: ${contract.passedAssertions}/${contract.totalAssertions}`,
        );
      }
    }
    return 0;
  }

  if (command === 'budget') {
    const report = simulateCloudflareBudget({
      passages: Number(flags.passages ?? 4224),
      dimensions: Number(flags.dims ?? 1024),
      monthlyNewPassages: Number(flags['monthly-new'] ?? 100),
      expectedMonthlyQueries: Number(flags['monthly-queries'] ?? 10_000),
      neuronsPerQuery: Number(flags['neurons-per-query'] ?? 5),
    });
    console.log(JSON.stringify(report, null, 2));
    return 0;
  }

  if (command === 'sync-plan') {
    const documents =
      typeof flags.corpus === 'string'
        ? (await loadCorpusFromDirectory(path.resolve(flags.corpus))).documents
        : hasLocalRealCorpus
          ? await loadRealCorpusDocuments()
          : SYNTHETIC_DOCUMENTS;
    const built = buildCorpusArtifacts(documents, {
      chunkSize: Number(flags['chunk-size'] ?? 600),
      overlap: Number(flags.overlap ?? 60),
    });
    const embedder = createEmbedderFromFlags(flags);
    let prev: VectorSyncManifest | undefined;
    if (typeof flags.previous === 'string') {
      prev = JSON.parse(await readFile(path.resolve(flags.previous), 'utf8')) as VectorSyncManifest;
    }
    const plan = planVectorSync(built.passages, embedder, prev);
    const summary = {
      embedderFingerprint: embedder.fingerprint,
      totalPassages: built.passages.length,
      upsertCount: plan.upsert.length,
      deleteCount: plan.deleteIds.length,
      unchangedCount: plan.unchangedCount,
      fingerprintMismatch: plan.fingerprintMismatch,
      manifest: plan.manifest,
    };
    if (typeof flags.out === 'string') {
      const outPath = path.resolve(flags.out);
      await mkdir(path.dirname(outPath), { recursive: true });
      await writeFile(outPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
    }
    console.log(
      JSON.stringify(
        {
          embedderFingerprint: summary.embedderFingerprint,
          totalPassages: summary.totalPassages,
          upsertCount: summary.upsertCount,
          deleteCount: summary.deleteCount,
          unchangedCount: summary.unchangedCount,
          fingerprintMismatch: summary.fingerprintMismatch,
        },
        null,
        2,
      ),
    );
    return 0;
  }

  if (command === 'build-demo') {
    const outDir = path.resolve(typeof flags.out === 'string' ? flags.out : 'docs');
    const summary = await buildDemoArtifacts(outDir);
    console.log(JSON.stringify(summary, null, 2));
    return 0;
  }

  console.error(`Unknown command: ${command}`);
  printUsage();
  return 1;
}
