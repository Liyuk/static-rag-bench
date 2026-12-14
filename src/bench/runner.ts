import { buildCorpusArtifacts } from '../corpus/index-builder.ts';
import { measureIndexPayload } from '../corpus/ingester.ts';
import { DeterministicBilingualEmbedder } from '../retrieval/embedders.ts';
import type { DensePassageEntry } from '../retrieval/dense.ts';
import { retrieveWithContracts } from '../retrieval/router.ts';
import { simulateCloudflareBudget } from './budget.ts';
import { runRoutingContractSuite } from './contracts.ts';
import { computeBenchmarkMetrics, scoreEvalOutcome } from './metrics.ts';
import type {
  CleanContextDocument,
  ContractCheckResult,
  Embedder,
  EvalCase,
  EvalCaseSplit,
  MatrixRow,
  RetrievalStrategy,
  SourceDocument,
} from '../types.ts';

export interface MatrixRunOptions {
  documents: readonly SourceDocument[];
  cases: readonly EvalCase[];
  chunkSizes?: number[];
  overlapRatio?: number;
  maxPassagesPerDocOptions?: number[];
  strategies?: RetrievalStrategy[];
  thresholds?: number[];
  split?: 'all' | EvalCaseSplit;
  embedder?: Embedder;
  monthlyNewPassages?: number;
  expectedMonthlyQueries?: number;
}

export interface MatrixRunReport {
  generatedAt: string;
  embedderFingerprint: string;
  corpusDocuments: number;
  rows: MatrixRow[];
  contracts: ContractCheckResult[];
}

export async function runBenchmarkMatrix(options: MatrixRunOptions): Promise<MatrixRunReport> {
  const chunkSizes = options.chunkSizes ?? [300, 600, 1200];
  const overlapRatio = options.overlapRatio ?? 0.1;
  const maxPassagesOptions = options.maxPassagesPerDocOptions ?? [Number.POSITIVE_INFINITY];
  const strategies = options.strategies ?? ['bm25', 'dense', 'hybrid-rrf'];
  const thresholds = options.thresholds ?? [0.45, 0.55, 0.6, 0.65, 0.7];
  const split = options.split ?? 'all';
  const embedder = options.embedder ?? new DeterministicBilingualEmbedder(256);

  const filteredCases =
    split === 'all' ? options.cases : options.cases.filter((c) => c.split === split);

  // Pre-embed all evaluation questions once per embedder
  const evalCasesToScore = filteredCases.filter(
    (c) =>
      c.kind === 'in-scope' ||
      c.kind === 'out-of-scope' ||
      c.kind === 'tag-browse' ||
      c.kind === 'short-topic',
  );
  const queryVectorsList = await embedder.embed(evalCasesToScore.map((c) => c.question));
  const queryVectorMap = new Map<string, number[]>();
  evalCasesToScore.forEach((item, idx) => {
    queryVectorMap.set(item.id, queryVectorsList[idx]!);
  });

  const rows: MatrixRow[] = [];
  let defaultContracts: ContractCheckResult[] = [];

  for (const chunkSize of chunkSizes) {
    const overlap = overlapRatio > 0 ? Math.min(Math.floor(chunkSize * overlapRatio), 120) : 0;

    for (const maxPassagesPerDoc of maxPassagesOptions) {
      const built = buildCorpusArtifacts([...options.documents], {
        chunkSize,
        overlap,
        maxPassagesPerDoc,
      });

      const sizes = measureIndexPayload(built.index);
      const passageVectors = await embedder.embed(built.passages.map((p) => p.canonicalText));
      const denseEntries: DensePassageEntry[] = built.passages.map((passage, idx) => ({
        passage,
        vector: passageVectors[idx]!,
      }));
      const expectedHashes = new Map(built.passages.map((p) => [p.id, p.contentHash]));
      const contextsByUrl = new Map<string, CleanContextDocument>(
        built.contexts.map((ctx) => [ctx.url, ctx]),
      );

      const budget = simulateCloudflareBudget({
        passages: built.passages.length,
        dimensions: embedder.dimensions,
        monthlyNewPassages: options.monthlyNewPassages ?? 100,
        expectedMonthlyQueries: options.expectedMonthlyQueries ?? 10_000,
      });

      if (
        chunkSize === (chunkSizes.includes(600) ? 600 : chunkSizes[0]) &&
        defaultContracts.length === 0
      ) {
        defaultContracts = await runRoutingContractSuite(options.cases, {
          index: built.index,
          contextsByUrl,
          denseEntries,
          embedder,
          expectedHashes,
        });
      }

      for (const strategy of strategies) {
        const strategyThresholds = strategy === 'bm25' ? [0] : thresholds;
        for (const abstentionThreshold of strategyThresholds) {
          const outcomes = [];
          for (const item of evalCasesToScore) {
            const response = await retrieveWithContracts(
              {
                query: item.question,
                locale: item.locale,
                strategy,
                abstentionThreshold,
                limit: 5,
                pinCurrentPage: true,
                enableTagBypass: true,
                enableShortTopicBypass: true,
              },
              {
                index: built.index,
                contextsByUrl,
                denseEntries,
                embedder,
                expectedHashes,
                queryVector: queryVectorMap.get(item.id),
              },
            );
            outcomes.push(scoreEvalOutcome(item, response));
          }

          const metrics = computeBenchmarkMetrics(outcomes);
          rows.push({
            chunkSize,
            overlap,
            maxPassagesPerDoc: Number.isFinite(maxPassagesPerDoc) ? maxPassagesPerDoc : 0,
            strategy,
            abstentionThreshold,
            split,
            passages: built.passages.length,
            ...sizes,
            metrics,
            budget,
          });
        }
      }
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    embedderFingerprint: embedder.fingerprint,
    corpusDocuments: options.documents.filter((d) => !d.draft).length,
    rows,
    contracts: defaultContracts,
  };
}

export function formatMatrixMarkdown(report: MatrixRunReport): string {
  const header = [
    '| Chunk | Passages | Gzip KB | Strategy | Gate | Hit@1 | Recall@3 | MRR@5 | nDCG@5 | Evid Hit@3 | OOS False % | Abstain Prec | CF Free Q/mo |',
    '| ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  ];

  const lines = report.rows.map((row) => {
    const m = row.metrics;
    const hit1 = `${m.hitAt1Count}/${m.inScopeCount} (${(m.hitAt1Rate * 100).toFixed(1)}%)`;
    const rec3 = `${(m.recallAt3 * 100).toFixed(1)}%`;
    const evid = `${(m.passageEvidenceHitAt3 * 100).toFixed(1)}%`;
    const oos = `${(m.outOfScopeFalseRetrievalRate * 100).toFixed(1)}%`;
    const absPrec = `${(m.abstentionPrecision * 100).toFixed(1)}%`;
    const gate = row.strategy === 'bm25' ? '—' : row.abstentionThreshold.toFixed(2);
    return `| ${row.chunkSize} | ${row.passages} | ${row.gzipKB.toFixed(1)} | ${row.strategy} | ${gate} | ${hit1} | ${rec3} | ${m.mrrAt5.toFixed(3)} | ${m.ndcgAt5.toFixed(3)} | ${evid} | ${oos} | ${absPrec} | ${row.budget.effectiveMaxFreeMonthlyQueries.toLocaleString('en-US')} |`;
  });

  return [...header, ...lines].join('\n');
}
