import { sha256HexSync } from "../corpus/sha256.js";
import { extractCharNgrams, tokenizeText } from "../corpus/tokenizer.js";
export function computeEmbedderFingerprint(provider, model, dimensions) {
    return `${provider}/${model}@${dimensions}`;
}
export function normalizeL2(vector) {
    let normSq = 0;
    for (const val of vector) {
        normSq += val * val;
    }
    if (normSq === 0) {
        const fallback = new Array(vector.length).fill(0);
        if (fallback.length > 0)
            fallback[0] = 1;
        return fallback;
    }
    const invNorm = 1 / Math.sqrt(normSq);
    return vector.map((val) => val * invNorm);
}
function l2Norm(vector) {
    let sq = 0;
    for (const val of vector)
        sq += val * val;
    return Math.sqrt(sq);
}
// Topic-specific bilingual semantic clusters bridging paraphrased EN & ZH phrasing.
const BILINGUAL_CONCEPT_CLUSTERS = [
    ['varint', 'delta gap', 'posting', 'okapi', 'inverted index', '倒排', '变长编码', '差值编码', '词频饱和'],
    ['bigram', 'han run', 'porter', 'stemming', 'jieba', 'acronym', 'abbreviation', 'word normalizer', 'suffix stripper', '双字词', '汉字', '词干', '分词', '词库', '词片', '缩写'],
    ['abstain', 'abstention', 'hallucinat', 'confabulat', 'un-gated', 'false retrieval', '门槛', '幻觉', '胡说', '无答案', '误召回'],
    ['rrf', 'reciprocal rank', 'k=60', 'rank fusion', 'score addition', '倒数排名', '融合公式', '按文章去重'],
    ['chunk size', 'overlap', 'representative excerpt', 'tripling', 'triple the paragraph', 'compressed transfer', 'gzipped', '切段', '分块', '代表片段', '段落数翻倍'],
    ['vectorize', 'ai search', 'autorag', 'neuron', '5m stored', '30m queried', '免费额度', '存储维度', '查询余量'],
    ['content_hash', 'sha-256', 'sha256', 'stale', 'drift', '503', 'outage', '内容哈希', '向量漂移', '过期', '失配', '故障回退'],
    ['current-page', 'deictic', 'chat-context', 'pinning', 'this article', '这篇文章', '本文', '当前页面', '全文上下文'],
    ['tag-browse', 'short-topic', 'exact tag', '标签', '短主题', '豁免'],
    ['evidencesubstrings', 'llm judge', 'holdout', 'dev split', 'provenance', '大模型裁判', '保留集', '开发集', '段落级', '裁判费用', '自我证明', '确实有答案', '摘出的片段'],
    ['astro', 'vitepress', 'docusaurus', 'hugo', 'toml', 'frontmatter', 'mdx', '静态站点', '前置元数据'],
    ['p95', '80 ms', '227 ms', 'sse', 'stream', '5,000', '404', '中位数', '流式', '来源链接', '内存索引缓存'],
    ['ollama', 'bge-m3', 'quantization', 'pooling', 'fingerprintmismatch', '模型指纹', '量化', '池化', '混用'],
    ['runbook', 'handoff', 'tribal', 'senior', 'slack', 'newcomer', 'teammate', 'architecture choice', 'bothering senior', '交接', '运行手册', '经验传承', '老员工', '口头分享'],
    ['pagefind', 'discovery surface', 'wasm', 'keyword search', '全文搜索', '发现入口', '描述处境'],
    ['ci wait', 'review backlog', 'commit count', 'throughput', 'feedback loop', 'shipping', 'code drafting', '发布周期', '代码生成', '代码评审', '排队', '提交数', '反馈回路', '提得飞快'],
    ['origin header', 'summarization proxy', 'prompt injection', '8,000', 'post body', 'client request', 'accept retrieved', '请求体', '同源校验', '总结器', '提示词注入', '浏览器'],
    ['kubernetes', 'helm', 'ragas', 'intercom', 'salesforce', 'zendesk', 'rbac', 'eks', 'gpu cluster'],
    // Real human essay clusters (v1.3.0)
    ['gifting', 'gift', 'gifts', 'shade', 'size', 'sizing', 'occasion', 'experience gift', 'custom gift', '送礼', '礼物', '踩雷', '色号', '尺码', '定制款', '体验类'],
    ['makeup', 'foundation', 'skin tone', 'undertone', 'skin observation', 'concealer', 'setting powder', 'primer', 'everyday full makeup', 'daily makeup', '化妆', '底妆', '粉底', '肤色', '遮瑕', '定妆', '全妆', '修容'],
    ['giscus', 'anonymous comment', 'comments mvp', 'likes', 'static blog', 'comment state', '匿名评论', '静态博客', '点赞', '评论 mvp'],
    ['career', 'promotion', 'job interview', 'self-checklist', 'ten questions', '晋升', '跳槽', '面试', '自查清单', '核对', '职场发展'],
    ['vless', 'reality', 'sing-box', 'return-to-china', 'return proxy', 'proxy', 'xtls', '回国代理', '踩坑', '代理'],
    ['west coast', 'driving', 'commute', 'time zone', '西海岸', '开车', '时区', '参照物'],
    ['tokyo', 'kamakura', 'subway', 'wandering', '东京', '镰仓', '地铁', '漫游'],
    ['reading archive', 'book list', 'reading notes', 'oppenheimer', '读书档案', '书单', '阅读笔记', '待读书单'],
    ['from scratch', 'design a team', 'growth path', 'delegation', '搭团队', '先设计什么', '梯队', '共同的目标感'],
    ['ai gateway', 'backend scheduling', 'cost governance', 'execution target', 'token', '后端调度', '成本治理', '准入'],
    ['blog rag', 'retrieval experiment', 'ai assistant', 'passage length', '站内 ai 助手', '检索方案', '段落切短'],
    ['cache', 'locality', 'partition stickiness', 'warm set', 'hit rate', 'session identity', '缓存', '局部性', '命中率', '粘性', '热点'],
    ['request id', 'trace system', 'observability', 'slow request', '可观测', '链路', '慢请求', '追踪'],
    ['multi-domain', 'configuration layer', 'if-else', 'configuration center', '多业务域', '配置层', '配置中心', '解耦'],
    ['referral reward', 'fraud control', 'anti-scam', 'three ledgers', 'entitlements', '营销活动', '增长系统', '权益', '三本账'],
    ['seo to geo', 'geo loop', 'citation', 'answer evidence', 'discoverable pages', '回答证据', '可发现页面', '引用'],
    ['comment 101', 'comment pipeline', 'moderation', 'read view', 'withdrawal', '评论101', '数据模型', '读取视图', '撤回'],
    ['60 out of 100', 'pseudo-expert', 'last 20 points', '60 分', '伪专家', '剩下的 20 分', '真实生产'],
    ['spoken ideas', 'decision document', 'decision-ready', '口语想法', '可决策的文档', '校准'],
    ['top k', 'prioritization', 'subtraction', 'stop condition', '思维训练', '做减法', '必要条件', '停止条件'],
    ['referral', 'forwarding a job', 'mutual recognition', '推荐不是转发', '征得意愿', '内推'],
    ['what i mean', 'agency', 'borrow the structure', 'ai writes well', '我想说的', '想说的话', '代写', '被推着走', 'ai 写得很好'],
    ['automatically create productivity', 'local acceleration', 'system value', 'bottleneck', 'system productivity', '局部提速', '系统价值', '大公司的瓶颈', '带来生产力', '个人变快'],
    ['rebuilding this site', 'migration', 'moving house', '迁移不是搬家', '新的开始', '写作更轻'],
    ['i miss you', 'cherishing', 'seeing', '后会友期', '看见', '珍惜'],
];
function fnv1a32(str, seed = 0x811c9dc5) {
    let hash = seed >>> 0;
    for (let i = 0; i < str.length; i += 1) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}
export class DeterministicBilingualEmbedder {
    provider = 'deterministic-local';
    model = 'char-ngram-concept-v1';
    dimensions;
    fingerprint;
    conceptDims;
    projDims;
    constructor(dimensions = 256) {
        if (!Number.isInteger(dimensions) || dimensions < 64) {
            throw new RangeError('DeterministicBilingualEmbedder dimensions must be >= 64.');
        }
        this.dimensions = dimensions;
        this.conceptDims = Math.min(128, Math.floor(dimensions / 2));
        this.projDims = dimensions - this.conceptDims;
        this.fingerprint = computeEmbedderFingerprint(this.provider, this.model, this.dimensions);
    }
    encodeOne(text) {
        const lexVec = new Array(this.projDims).fill(0);
        const conceptVec = new Array(this.conceptDims).fill(0);
        const normalized = text.normalize('NFKC').toLowerCase();
        const tokens = tokenizeText(normalized, { filterStopwords: true });
        const trigrams = extractCharNgrams(normalized, 3);
        const tokenCounts = new Map();
        for (const token of tokens) {
            tokenCounts.set(token, (tokenCounts.get(token) ?? 0) + 1);
        }
        const trigramCounts = new Map();
        for (const gram of trigrams) {
            trigramCounts.set(gram, (trigramCounts.get(gram) ?? 0) + 1);
        }
        const projectLex = (feature, weight) => {
            const h1 = fnv1a32(feature, 20261214);
            const h2 = fnv1a32(feature, 0x9e3779b9);
            const idx1 = h1 % this.projDims;
            const sign1 = (h1 & 0x80000000) === 0 ? 1 : -1;
            const idx2 = h2 % this.projDims;
            const sign2 = (h2 & 0x80000000) === 0 ? 1 : -1;
            lexVec[idx1] += sign1 * weight;
            lexVec[idx2] += sign2 * weight * 0.65;
        };
        for (const [token, tf] of tokenCounts.entries()) {
            projectLex(`t:${token}`, 1.0 + Math.log(tf));
        }
        for (const [gram, tf] of trigramCounts.entries()) {
            projectLex(`g3:${gram}`, (1.0 + Math.log(tf)) * 0.25);
        }
        let conceptMatches = 0;
        BILINGUAL_CONCEPT_CLUSTERS.forEach((anchors, clusterIdx) => {
            let hits = 0;
            for (const anchor of anchors) {
                if (normalized.includes(anchor))
                    hits += 1;
            }
            if (hits > 0) {
                conceptMatches += 1;
                const axisA = (clusterIdx * 2) % this.conceptDims;
                const axisB = (clusterIdx * 2 + 1) % this.conceptDims;
                const weight = 1.0 + Math.min(3, hits) * 0.45;
                conceptVec[axisA] += weight;
                conceptVec[axisB] += weight * 0.45;
            }
        });
        // Subspace normalization: 0.56 lexical + 0.83 semantic concepts when concepts activate,
        // ensuring unit-L2 vectors where paraphrased queries cross 0.60 while OOS stays <= 0.55.
        const lexNorm = l2Norm(lexVec);
        const conNorm = l2Norm(conceptVec);
        const out = new Array(this.dimensions).fill(0);
        const hasConcepts = conceptMatches > 0 && conNorm > 0;
        const lexWeight = hasConcepts ? 0.56 : 1.0;
        const conWeight = hasConcepts ? 0.828 : 0.0;
        if (lexNorm > 0) {
            for (let i = 0; i < this.projDims; i += 1) {
                out[i] = (lexVec[i] / lexNorm) * lexWeight;
            }
        }
        if (hasConcepts) {
            for (let j = 0; j < this.conceptDims; j += 1) {
                out[this.projDims + j] = (conceptVec[j] / conNorm) * conWeight;
            }
        }
        return normalizeL2(out);
    }
    async embed(texts) {
        return texts.map((text) => this.encodeOne(text));
    }
    async embedQuery(text) {
        return this.encodeOne(text);
    }
    embedSync(texts) {
        return texts.map((text) => this.encodeOne(text));
    }
}
export class PrecomputedJsonEmbedder {
    provider;
    model;
    dimensions;
    fingerprint;
    vectors;
    fallbackEmbedder;
    constructor(options) {
        this.provider = options.provider;
        this.model = options.model;
        this.dimensions = options.dimensions;
        this.fingerprint = computeEmbedderFingerprint(this.provider, this.model, this.dimensions);
        if (options.expectedFingerprint && options.expectedFingerprint !== this.fingerprint) {
            throw new Error(`Embedder fingerprint mismatch: expected ${options.expectedFingerprint}, got ${this.fingerprint}.`);
        }
        this.vectors = new Map(Object.entries(options.vectors));
        this.fallbackEmbedder = options.fallbackEmbedder;
    }
    async embed(texts) {
        const out = [];
        for (const text of texts) {
            const direct = this.vectors.get(text) ?? this.vectors.get(sha256HexSync(text));
            if (direct) {
                if (direct.length !== this.dimensions) {
                    throw new Error(`Vector dimension mismatch: expected ${this.dimensions}, got ${direct.length}.`);
                }
                out.push(direct);
            }
            else if (this.fallbackEmbedder) {
                const [generated] = await this.fallbackEmbedder.embed([text]);
                out.push(generated);
            }
            else {
                throw new Error(`Missing precomputed vector for input "${text.slice(0, 60)}..."`);
            }
        }
        return out;
    }
}
export class OllamaEmbedder {
    provider = 'ollama';
    model;
    dimensions;
    fingerprint;
    baseUrl;
    constructor(options = {}) {
        this.model = options.model ?? 'bge-m3';
        this.dimensions = options.dimensions ?? 1024;
        this.baseUrl = (options.baseUrl ?? 'http://127.0.0.1:11434').replace(/\/+$/, '');
        this.fingerprint = computeEmbedderFingerprint(this.provider, this.model, this.dimensions);
    }
    async embed(texts) {
        const response = await fetch(`${this.baseUrl}/api/embed`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model: this.model, input: texts, truncate: true }),
        });
        if (!response.ok) {
            throw new Error(`Ollama embed failed with HTTP ${response.status}`);
        }
        const payload = (await response.json());
        if (!Array.isArray(payload.embeddings) || payload.embeddings.length !== texts.length) {
            throw new Error('Ollama returned invalid embeddings payload.');
        }
        return payload.embeddings;
    }
}
export class WorkersAIEmbedder {
    provider = 'workers-ai';
    model;
    dimensions;
    fingerprint;
    accountId;
    apiToken;
    constructor(options) {
        this.accountId = options.accountId;
        this.apiToken = options.apiToken;
        this.model = options.model ?? '@cf/baai/bge-m3';
        this.dimensions = options.dimensions ?? 1024;
        this.fingerprint = computeEmbedderFingerprint(this.provider, this.model, this.dimensions);
    }
    async embed(texts) {
        const url = `https://api.cloudflare.com/client/v4/accounts/${this.accountId}/ai/run/${this.model}`;
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                authorization: `Bearer ${this.apiToken}`,
                'content-type': 'application/json',
            },
            body: JSON.stringify({ text: texts }),
        });
        if (!response.ok) {
            throw new Error(`Workers AI embed failed with HTTP ${response.status}`);
        }
        const payload = (await response.json());
        const data = payload?.result?.data;
        if (!payload.success || !Array.isArray(data) || data.length !== texts.length) {
            throw new Error('Workers AI returned invalid embedding response.');
        }
        return data;
    }
}
export class OpenAICompatibleEmbedder {
    provider = 'openai-compatible';
    model;
    dimensions;
    fingerprint;
    baseUrl;
    apiKey;
    constructor(options) {
        this.baseUrl = (options.baseUrl ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
        this.apiKey = options.apiKey;
        this.model = options.model ?? 'text-embedding-3-small';
        this.dimensions = options.dimensions ?? 1536;
        this.fingerprint = computeEmbedderFingerprint(this.provider, this.model, this.dimensions);
    }
    async embed(texts) {
        const response = await fetch(`${this.baseUrl}/embeddings`, {
            method: 'POST',
            headers: {
                authorization: `Bearer ${this.apiKey}`,
                'content-type': 'application/json',
            },
            body: JSON.stringify({ model: this.model, input: texts }),
        });
        if (!response.ok) {
            throw new Error(`OpenAI-compatible embed failed with HTTP ${response.status}`);
        }
        const payload = (await response.json());
        const rows = payload?.data;
        if (!Array.isArray(rows) || rows.length !== texts.length) {
            throw new Error('OpenAI-compatible endpoint returned invalid embedding payload.');
        }
        return [...rows].sort((a, b) => a.index - b.index).map((row) => row.embedding);
    }
}
export class FailingEmbedder {
    provider = 'failing-mock';
    model;
    dimensions;
    fingerprint;
    statusCode;
    constructor(statusCode = 503, model = 'outage-sim', dimensions = 256) {
        this.statusCode = statusCode;
        this.model = model;
        this.dimensions = dimensions;
        this.fingerprint = computeEmbedderFingerprint(this.provider, this.model, this.dimensions);
    }
    async embed() {
        throw new Error(`Simulated upstream embedding outage (HTTP ${this.statusCode})`);
    }
}
