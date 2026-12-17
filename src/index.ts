export * from './types.ts';
export { sha256HexSync } from './corpus/sha256.ts';
export {
  parseFrontmatter,
  detectFramework,
  detectLocale,
  extractFallbackTitle,
  deriveDocumentUrl,
  stringListFromFrontmatter,
} from './corpus/frontmatter.ts';
export {
  porterLightStem,
  tokenizeText,
  tokenizeUnique,
  termFrequencies,
  extractCharNgrams,
  QUERY_STOP_TERMS,
} from './corpus/tokenizer.ts';
export {
  slugifyHeading,
  cleanArticleMarkdown,
  buildCanonicalPassageText,
  createPassageId,
  chunkDocument,
} from './corpus/chunker.ts';
export { buildCorpusArtifacts } from './corpus/index-builder.ts';
export { planVectorSync, VECTOR_SYNC_MANIFEST_VERSION } from './corpus/sync-manifest.ts';
export {
  loadCorpusFromDirectory,
  measureIndexPayload,
  ingestCorpusDirectory,
} from './corpus/ingester.ts';
export {
  CLOUDFLARE_PAGES_MAX_ASSET_BYTES,
  isSupportedMarkdownFileName,
  estimateGzipBytesFallback,
  measureBrowserIndexFootprint,
  parseBrowserMarkdownFiles,
  ingestBrowserMarkdownFiles,
} from './corpus/local-ingest.ts';
export {
  DEFAULT_MIN_MATCHING_TERMS,
  isCurrentPageQuestion,
  isShortTopicQuery,
  findExactTagLabel,
  searchBM25,
} from './retrieval/bm25.ts';
export {
  computeEmbedderFingerprint,
  normalizeL2,
  DeterministicBilingualEmbedder,
  PrecomputedJsonEmbedder,
  OllamaEmbedder,
  WorkersAIEmbedder,
  OpenAICompatibleEmbedder,
  FailingEmbedder,
} from './retrieval/embedders.ts';
export { cosineSimilarity, rankDenseArticles } from './retrieval/dense.ts';
export { reciprocalRankFusion } from './retrieval/hybrid.ts';
export { retrieveWithContracts } from './retrieval/router.ts';
export { CLOUDFLARE_FREE_LIMITS, simulateCloudflareBudget } from './bench/budget.ts';
export { computeBenchmarkMetrics, scoreEvalOutcome } from './bench/metrics.ts';
export { runRoutingContractSuite } from './bench/contracts.ts';
export { runBenchmarkMatrix, formatMatrixMarkdown } from './bench/runner.ts';
export {
  REAL_CORPUS_SEED,
  REAL_CORPUS_DIR,
  loadRealCorpusDocuments,
  REAL_CORPUS_EVAL_CASES,
} from './bench/real-corpus.ts';
export {
  SYNTHETIC_SEED,
  SYNTHETIC_DOCUMENTS,
  SYNTHETIC_EVAL_CASES,
} from './bench/synthetic.ts';
