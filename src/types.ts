export type Locale = 'zh-CN' | 'en';

export type FrameworkFlavor = 'astro' | 'vitepress' | 'docusaurus' | 'hugo' | 'markdown';

export type ChunkMode = 'heading' | 'fixed' | 'sliding';

export interface SourceDocument {
  id: string;
  url: string;
  title: string;
  description: string;
  locale: Locale;
  framework: FrameworkFlavor;
  draft?: boolean;
  tags?: string[];
  tagLabels?: string[];
  keywords?: string[];
  body: string;
  createdAt?: string;
  filePath?: string;
}

export interface ParsedFrontmatter {
  data: Record<string, unknown>;
  body: string;
  format: 'yaml' | 'toml' | 'json' | 'none';
}

export interface PassageRecord {
  id: string;
  documentUrl: string;
  documentTitle: string;
  locale: Locale;
  passageIndex: number;
  headingId: string;
  headingPath: string[];
  text: string;
  canonicalText: string;
  contentHash: string;
  charLength: number;
  tokenCount: number;
}

export interface CleanContextDocument {
  url: string;
  title: string;
  description: string;
  locale: Locale;
  tags: string[];
  tagLabels: string[];
  keywords: string[];
  text: string;
  contentHash: string;
  charLength: number;
}

export interface IndexedDocumentRecord {
  url: string;
  title: string;
  description: string;
  locale: Locale;
  tags: string[];
  tagLabels: string[];
  keywords: string[];
  excerpts: string[];
  passageHashes: string[];
  headingIds: string[];
  headingPaths: string[][];
  docTokenLengths: number[];
}

export interface CompactChatIndex {
  version: number;
  locale: Locale | 'multi';
  generatedAt: string;
  chunkConfig: {
    chunkSize: number;
    overlap: number;
    maxPassagesPerDoc: number;
    chunkMode?: ChunkMode;
  };
  vocabulary: string;
  vocabularyOffsets: number[];
  postingOffsets: number[];
  postings: string;
  documents: IndexedDocumentRecord[];
}

export interface VectorSyncPassageEntry {
  url: string;
  locale: Locale;
  passageIndex: number;
  contentHash: string;
}

export interface VectorSyncManifest {
  version: number;
  provider: string;
  model: string;
  dimensions: number;
  providerModelFingerprint: string;
  indexName?: string;
  passages: Record<string, VectorSyncPassageEntry>;
}

export interface Embedder {
  readonly provider: string;
  readonly model: string;
  readonly dimensions: number;
  readonly fingerprint: string;
  embed(texts: string[]): Promise<number[][]>;
  embedQuery?(text: string): Promise<number[]>;
}

export type RetrievalStrategy = 'bm25' | 'dense' | 'hybrid-rrf';

export type RoutingDecision =
  | 'current-page-pinning'
  | 'tag-browse-bypass'
  | 'short-topic-bypass'
  | 'vector-outage-fallback'
  | 'stale-hash-fallback'
  | 'standard-retrieval'
  | 'abstained';

export interface SearchResultItem {
  url: string;
  title: string;
  locale: Locale;
  score: number;
  bm25Score?: number;
  bm25Rank?: number;
  vectorScore?: number;
  vectorRank?: number;
  rrfScore?: number;
  bestPassageIndex: number;
  headingId: string;
  headingPath: string[];
  matchedPassage: string;
  contentHash: string;
  matchedTerms: string[];
  matchReason: string;
}

export interface RetrievalResponse {
  query: string;
  locale: Locale;
  strategy: RetrievalStrategy;
  decision: RoutingDecision;
  abstained: boolean;
  bestVectorScore: number | null;
  staleDroppedCount: number;
  matchedTagLabel?: string;
  sources: SearchResultItem[];
  diagnostics: {
    queryTerms: string[];
    isCurrentPageQuestion: boolean;
    isShortTopic: boolean;
    bm25CandidateCount: number;
    denseCandidateCount: number;
    rrfK: number;
    abstentionThreshold: number;
  };
}

export type EvalCaseKind =
  | 'in-scope'
  | 'out-of-scope'
  | 'current-page'
  | 'tag-browse'
  | 'short-topic';

export type EvalCaseSplit = 'dev' | 'holdout';

export type EvalCaseSourceType = 'manual' | 'community-paraphrase' | 'llm-synthetic';

export interface EvalCase {
  id: string;
  kind: EvalCaseKind;
  split: EvalCaseSplit;
  sourceType: EvalCaseSourceType;
  locale: Locale;
  question: string;
  relevantUrls: string[];
  relevantHeadingIds?: string[];
  evidenceSubstrings?: string[];
  currentPath?: string;
  expectedUrl?: string | null;
  expectedTag?: string;
}

export interface BenchmarkMetrics {
  totalCases: number;
  inScopeCount: number;
  outOfScopeCount: number;
  hitAt1Count: number;
  hitAt1Rate: number;
  hitAt3Count: number;
  hitAt3Rate: number;
  recallAt3: number;
  recallAt5: number;
  mrrAt5: number;
  ndcgAt5: number;
  passageEvidenceChecked: number;
  passageEvidenceHits: number;
  passageEvidenceHitAt3: number;
  outOfScopeFalseRetrievals: number;
  outOfScopeFalseRetrievalRate: number;
  abstentionPrecision: number;
  abstentionSpecificity: number;
  inScopeAbstentions: number;
  provenanceWarnings: string[];
}

export interface CloudflareBudgetInput {
  passages: number;
  dimensions: number;
  monthlyNewPassages: number;
  expectedMonthlyQueries: number;
  neuronsPerQuery?: number;
  neuronsPerPassageSync?: number;
  freeWorkersRequestsPerDay?: number;
  freeNeuronsPerDay?: number;
  freeStoredDimensions?: number;
  freeQueriedDimensionsPerMonth?: number;
}

export interface CloudflareBudgetReport {
  input: Required<CloudflareBudgetInput>;
  storedDimensions: number;
  projectedStoredDimensions: number;
  storageUtilizationPct: number;
  withinFreeStorage: boolean;
  float32StorageMiB: number;
  dailyWorkersRequests: number;
  dailyWorkersRequestPct: number;
  dailyWorkersAiNeurons: number;
  dailyNeuronsPct: number;
  maxMonthlyQueriesByVectorize: number;
  maxMonthlyQueriesByNeurons: number;
  maxMonthlyQueriesByWorkers: number;
  effectiveMaxFreeMonthlyQueries: number;
  limitingFactor:
    | 'vectorize-storage'
    | 'vectorize-queried-dims'
    | 'workers-ai-neurons'
    | 'workers-requests';
  withinAllFreeLimits: boolean;
  aiSearchFreeSemanticCap: number;
  customVsAiSearchMultiplier: number;
  estimatedAiSearchMonthlyCostUsd: number;
  estimatedCustomMonthlyCostUsd: number;
}

export interface MatrixRow {
  chunkSize: number;
  overlap: number;
  maxPassagesPerDoc: number;
  strategy: RetrievalStrategy;
  abstentionThreshold: number;
  split: 'all' | EvalCaseSplit;
  passages: number;
  rawBytes: number;
  gzipBytes: number;
  gzipKB: number;
  metrics: BenchmarkMetrics;
  budget: CloudflareBudgetReport;
}

export interface ContractCheckResult {
  name: 'current-page' | 'tag-browse' | 'short-topic' | 'hash-drift-fallback';
  passed: boolean;
  totalAssertions: number;
  passedAssertions: number;
  details: string[];
}
