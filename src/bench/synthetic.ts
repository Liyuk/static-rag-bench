import type { EvalCase, SourceDocument } from '../types.ts';

export const SYNTHETIC_SEED = 20261214;

interface TopicSeed {
  slug: string;
  zh: {
    title: string;
    description: string;
    tags: string[];
    keywords: string[];
    sections: Array<{ heading: string; paragraphs: string[] }>;
  };
  en: {
    title: string;
    description: string;
    tags: string[];
    keywords: string[];
    sections: Array<{ heading: string; paragraphs: string[] }>;
  };
}

const TOPICS: TopicSeed[] = [
  {
    slug: 'static-bm25-varint-index',
    zh: {
      title: '用变长编码压缩静态 BM25 倒排索引的实践与体积测算',
      description: '在零服务器约束下，用 Varint 差值编码把双语倒排表压缩进静态 JSON，并在边缘函数里毫秒级解码评分。',
      tags: ['bm25', '静态索引', '性能优化'],
      keywords: ['倒排索引', 'varint', 'gzip 体积', '词干还原', '双字词'],
      sections: [
        {
          heading: '为什么不用运行时现算全文分词',
          paragraphs: [
            '如果在边缘函数里每次收到提问才逐篇读取 Markdown 并计算词频，CPU 时间会随着文章数量线性膨胀，很容易触发 Cloudflare 免费版 10 毫秒 CPU 上限。把分词、字段归类和词频统计提前放到静态构建阶段，线上只加载一份紧凑的静态 JSON 倒排表，就能把单次查询 CPU 开销压缩到几毫秒以内。',
            '更重要的是，冷启动时只需要反序列化一次 JSON 并在 Isolate 内存里按五分钟 TTL 缓存，后续命中完全省去了磁盘或静态资产网络往返。对于没有常驻数据库、只依赖静态托管和无服务器函数的博客来说，这一步把最耗 CPU 的文本清洗全部转移到了本地构建机器或 GitHub Actions 里。',
            '对比直接在客户端拉取全部原文做线性正则扫描，预先构建倒排索引把单次检索的时间复杂度从与全站字符总数成正比降为只与提问词项数及其命中列表长度成正比。即使站点积累到上千篇双语技术文章，只要问题经过停用词过滤后只剩三到五个核心词项，在线评分循环也能在一毫秒内结束。',
          ],
        },
        {
          heading: 'Varint 与文档编号差值编码',
          paragraphs: [
            '倒排表里存储了每个词项出现过的文章编号、标题或标签字段位掩码以及命中的段落索引。由于同一词项对应的文章编号是严格递增序列，先做相邻差值编码再写成 7-bit Varint 字节流，配合 base64 存储和 gzip 传输压缩，双语站点几百个段落的索引通常能稳定控制在几百 KB 到 1.9 MB 之间。',
            '例如某词项连续出现在文档 12、14、19 里，差值序列只有 12、2、5，三个数字各占一个字节就能编码完毕；如果直接存明文 JSON 对象数组，键名和引号开销往往比数据本身高出十倍。段落编号同样采用增量差值编码，这样即使把单段切得更碎，额外增加的倒排表字节数也十分克制。',
            '另外，所有词项词汇表并不是作为庞大字符串数组直接序列化，而是按字典序排序后拼接成单个换行分隔文本并辅以整数偏移数组 `vocabularyOffsets`。查找时直接在偏移数组上做二分查找即可锁定词项编号，省去了在运行时构造上万个哈希键的内存抖动。',
          ],
        },
        {
          heading: 'Okapi BM25 字段加权与长度归一化',
          paragraphs: [
            '纯布尔命中会把长文章里偶尔出现的词排到前面。引入 Okapi BM25 后，段落得分会受词频饱和度参数 k1=1.2 和长度归一化系数 b=0.75 约束，同时叠加标题 5 倍、关键词 2.5 倍和简介 2 倍的字段加权。这样既能保留词面精确命中的首位优势，也不会被灌水长文占满前排。',
            '评分时按段落独立累加再取单篇最高得分片段，而不是把一篇文章所有段落里的词频全加到一起。这样能避免同一篇科普长文凭借十几个重复段落把真正切中要害的短篇教程挤出前三名。',
            '在计算长度归一化分母时，每个段落的独立词数 `docTokenLengths` 已在构建阶段提前写入文档元数据，边缘解码器不必在请求期间重新对原文分词即可直接带入 `dl / avgdl` 比例，从而在纯静态交付和真 BM25 饱和曲线之间取得兼顾。',
          ],
        },
        {
          heading: '最小词项重合门槛与静态边界',
          paragraphs: [
            '为了挡住只有一个常见词撞车的弱匹配，检索器要求候选文章与过滤停用词后的提问之间至少重合 min(3, |q|) 个独立词项。这套规则不需要任何在线向量计算即可在纯静态环境跑通，但在遇到完全换词的口语化改写时仍然需要配合语义向量或别名扩展。',
            '实际排查里还需要注意中文双字词与英文词干在重合计数上的不对等：一个四字中文词组可能切出三个双字词，而英文短句过滤虚词后可能只剩两个实词，因此门槛函数对短问句必须自动取 min(3, |q|)，否则两词短问句永远无法出结果。',
            '需要强调的是，最小词项重合门槛只过滤“明显太弱的词面巧合”，并不能替代语义拒答。只要提问里碰巧出现了三个站内高频通用工程词（例如静态站点、Vectorize、集群），静态 BM25 依然可能返回假阳性结果，因此必须与带余弦阈值的混合排序配合验证。',
          ],
        },
        {
          heading: '构建产物校验与缓存失效',
          paragraphs: [
            '每次静态站点重新生成时，索引构建脚本应当输出词典大小、倒排字节数、原始 JSON 体积以及 gzip 压缩后体积，并与上一次基线对照。只要边缘函数从同一次部署的 ASSETS 绑定读取 `/chat-index/zh-CN.json`，静态词汇与网页正文就不会产生跨版本错位。',
            '一旦发现某个版本的 gzip 体积异常翻倍，通常是因为没有正确跳过 `_template` 草稿或 MDX 围栏代码块里的模板字符串被全部塞进了全局词典，应当在构建阶段立即告警。',
            '此外在本地开发测试时可以把索引缓存 TTL 设为 0 或禁用单例缓存，避免修改文章正文后边缘函数在五分钟内仍读到旧版静态倒排表；而在生产环境保留五分钟缓存则能把静态资产内部读取次数压到极低水平。',
          ],
        },
      ],
    },
    en: {
      title: 'Compressing Static BM25 Inverted Indexes with Varint Delta Encoding',
      description: 'Packing bilingual inverted postings into compact static JSON via varint delta coding for sub-10ms edge scoring at zero infra cost.',
      tags: ['bm25', 'static-index', 'performance'],
      keywords: ['inverted index', 'varint', 'gzip payload', 'okapi bm25', 'field boost'],
      sections: [
        {
          heading: 'Why Runtime Tokenization Breaks Free Edge Budgets',
          paragraphs: [
            'Scanning raw Markdown and rebuilding term frequency maps on every incoming question makes edge CPU time scale linearly with corpus length, quickly hitting serverless free-tier execution caps. Moving tokenization, field classification, and posting compilation into the static build leaves the edge function with a single binary posting lookup taking just a few milliseconds.',
            'Better still, keeping the compiled inverted index in memory for a five-minute isolate TTL avoids repeating JSON parsing under burst traffic. For static blogs without Postgres or Redis, precomputing every posting offset at build time is the cleanest way to hold p95 edge compute near zero.',
            'Unlike naive client-side linear scans across full article bodies, inverted lookup bounds query latency strictly by the number of non-stopword query terms and their posting lengths, remaining sub-millisecond even as archives scale past a thousand bilingual posts.',
          ],
        },
        {
          heading: 'Delta Gaps and Base64 Varint Streams',
          paragraphs: [
            'Each inverted posting list stores monotonically increasing document IDs, a field bitmask for title, description, and keyword matches, and delta-encoded passage indices. Encoding small integer gaps as 7-bit varints and serializing the byte array into base64 keeps raw JSON slim and gzipped transfer size predictable as passages grow.',
            'When a term appears in document IDs 12, 14, and 19, storing the deltas 12, 2, and 5 takes three single-byte varints instead of verbose object arrays filled with repeated property names. Passage IDs use the same incremental gap scheme so finer chunking adds minimal overhead.',
            'Rather than shipping tens of thousands of strings inside a giant JSON array, sorted vocabulary terms are concatenated into a newline-delimited block indexed by integer `vocabularyOffsets`, allowing binary search in place with minimal runtime heap allocation.',
          ],
        },
        {
          heading: 'Field-Weighted Okapi BM25 Scoring',
          paragraphs: [
            'Pure term counting rewards sprawling articles that repeat generic terms. Applying Okapi BM25 saturation with k1 equals 1.2 and length normalization b equals 0.75 prevents long documents from dominating, while title boost 5x, keyword boost 2.5x, and description boost 2x anchor exact topic relevance at rank one.',
            'Rather than summing term hits across all excerpts of an article, the scorer evaluates each passage independently and retains the highest-scoring excerpt per document URL. That keeps long survey essays from burying focused tutorials.',
            'Precomputing per-passage token lengths (`docTokenLengths`) inside document metadata lets the edge scorer evaluate `dl / avgdl` length normalization directly from the static JSON without re-tokenizing any prose online.',
          ],
        },
        {
          heading: 'Minimum Term Overlap and Lexical Limits',
          paragraphs: [
            'Requiring at least min(3, queryTerms) overlapping evidence terms blocks accidental single-word collisions on common engineering nouns. Static BM25 handles zero-budget deployments reliably, though paraphrased queries with zero shared stems still miss without dense semantic retrieval.',
            'Taking the minimum against filtered query size ensures concise two-term English lookups still qualify, while longer conversational prompts must clear three distinct overlapping stems across metadata or the winning excerpt.',
            'Remember that a lexical overlap floor only filters weak accidental hits; an out-of-scope question that happens to repeat three common nouns like static site, Vectorize, and sync still passes BM25 unless paired with a semantic cosine gate.',
          ],
        },
        {
          heading: 'Build Artifact Telemetry and Isolate Caching',
          paragraphs: [
            'Every build should measure vocabulary count, raw JSON size, and gzipped KB alongside passage count so maintainers detect index bloat before shipping. Serving the index directly from deployment-scoped ASSETS guarantees lexical postings stay locked to the current site HTML.',
            'Sudden jumps in compressed vocabulary size usually indicate leaked fenced code blocks or unstripped JSX attributes sneaking into the index builder, which pre-deploy size checks catch immediately.',
            'Keeping a five-minute isolate TTL in production avoids repeated internal asset reads under load while still expiring cleanly shortly after new static deployments.',
          ],
        },
      ],
    },
  },
  {
    slug: 'cjk-bigram-and-porter-tokenization',
    zh: {
      title: '零重型依赖的中英文混合分词：汉字双字词与轻量化词干',
      description: '不依赖 Python jieba 或外部词典，用汉字连续双字词和 Porter-light 英文词干还原在 Node 与浏览器端保持完全一致。',
      tags: ['分词', '双语检索', 'cjk'],
      keywords: ['汉字双字词', 'porter-light', '停用词过滤', '跨端一致'],
      sections: [
        {
          heading: '为什么不引入重型分词词典',
          paragraphs: [
            '在静态站点或 Cloudflare Workers 运行时引入数兆大小的中文词典不仅增加冷启动内存，还会让浏览器演示页失去零依赖优势。对于千篇以内规模的技术博客，连续汉字拆成重叠双字词既能避开未登录词切分错误，又能保留极高的短语召回覆盖率。',
            '在没有原生 C++ 绑定和 WASM 词典包的前提下，只依靠 ECMAScript 内置的 Unicode Script 属性正则即可精确提取所有汉字连续片段，使整个构建器与前端演练场保持纯 TypeScript 零依赖体积。',
            '更重要的是，技术博客充斥着“向量库”“冷启动”“倒排表”“无答案误召回”等通用分词词典里未必收录的组合新词，词典分词一旦切碎反而造成误失配，而连续双字窗口能够自然覆盖任意新造复合词。',
          ],
        },
        {
          heading: '汉字双字词的切分细节与单字兜底',
          paragraphs: [
            '连续的汉字序列按两字滑动窗口切分，例如反馈回路会生成反馈、馈回、回路三个词项；如果出现单独一个汉字则直接保留该单字，避免语义丢失。问句里的模板词如怎么样、有没有、这篇文章会在查询前被停用词表剔除，防止常见虚词虚高拉低区分度。',
            '双字词的代价在于偶发跨词边界碰撞，比如“开发工具”与“工具链”恰好共享“工具”，但“和尚”与“尚未”也可能产生跨字噪音；通过组合最小三词项重合门槛与字段权重，这类单 bigram 撞车会被自然过滤。',
            '在构造检索索引时，每个段落与标题都先经历 NFKC 统一化，把全角英文字母与数字折叠为半角后再进入切分管道，确保读者输入全角或半角英文缩写时产生完全一致的词表映射。',
          ],
        },
        {
          heading: '英文轻量化词干与缩写保护',
          paragraphs: [
            '英文词项先经过 NFKC 归一化与小写转换，随后应用轻量级的 Porter-light 后缀裁剪，把 benchmarking、benchmarks 统一收敛到 benchmark。为了避免误伤 RAG、RRF、BM25、KV、BGE 等短术语缩写，词长不超过 3 个字符或命中技术缩写保护表的词项会原样保留。',
            '对于带连字符或下划线的复合词（如 `static-site` 或 `content_hash`），分词器同时保留整体与拆分后的子词项，确保用户无论输入连字符形式还是空格形式都能准确命中技术名词。',
            '此外在处理英语双写辅音后缀（如 `pinning` 剥离 `-ing` 变成 `pinn`）时，轻量级词干规则会自动折叠尾部的重叠辅音字母还原为 `pin`，同时保护以 `-ss`、`-us`、`-is` 结尾的专有名词不被错误删去末尾字母 `s`。',
          ],
        },
        {
          heading: '前后端与评测脚本同源执行',
          paragraphs: [
            '因为整个分词器只用原生 Unicode 正则实现，没有任何文件系统或原生插件绑定，构建索引的 Node CLI、单元测试以及浏览器交互演示页可以逐字符执行同一份分词逻辑，彻底消除本地评测和线上行为不一致的隐患。',
            '工程上这比“离线 Python 算一份词表、线上 JS 自己正则写一套”安全得多，许多双语博客检索故障正是源于两端大小写折叠与连字符切分细节不统一。',
            '哪怕后续需要将部分停用词规则调整为领域特定配置，也只需修改单一共享模块并立刻同步触发单元测试和浏览器演练场重编译。',
          ],
        },
      ],
    },
    en: {
      title: 'Zero-Dependency Bilingual Tokenization with CJK Bigrams and Porter-Light Stemming',
      description: 'Consistent Node and browser tokenization combining overlapping Han bigrams, protected tech acronyms, and lightweight English suffix stemming.',
      tags: ['tokenization', 'bilingual', 'cjk'],
      keywords: ['cjk bigrams', 'porter-light', 'stopword filter', 'unicode normalization'],
      sections: [
        {
          heading: 'Avoiding Heavy Dictionary Dependencies at the Edge',
          paragraphs: [
            'Bundling megabyte-sized segmentation dictionaries into edge workers bloats bundle size and slows cold starts. For technical blogs under a few thousand articles, overlapping two-character CJK bigrams eliminate out-of-vocabulary failures without requiring an external tokenizer binary.',
            'Relying strictly on standard Unicode property escapes keeps the entire pipeline dependency-free across Node CLI builds, Edge Workers, and zero-server browser playgrounds.',
            'Technical writing constantly coins compound Chinese terms not found in static general dictionaries; overlapping character bigrams naturally index every newly coined phrase without manual dictionary updates.',
          ],
        },
        {
          heading: 'Sliding Han Bigrams and Query Stop-Term Filtering',
          paragraphs: [
            'Contiguous Han script runs emit overlapping two-character windows, turning compound engineering terms into compact searchable bigrams while preserving single isolated Han characters. Conversational wrapper tokens in both Chinese and English are stripped before overlap checks so filler phrases never inflate match counts.',
            'While overlapping bigrams can occasionally emit cross-word noise, pairing them with IDF weighting and the three-term overlap floor stops stray single-bigram collisions from polluting top results.',
            'Running Unicode NFKC normalization beforehand collapses full-width Latin letters and digits into canonical ASCII forms so mixed Chinese-English prompts always align cleanly.',
          ],
        },
        {
          heading: 'Porter-Light Suffix Stemming with Acronym Protection',
          paragraphs: [
            'Latin tokens undergo Unicode NFKC normalization followed by safe suffix stripping for plurals, gerunds, and past-tense inflections so benchmarking and benchmarks share a stem. Short technical acronyms like RAG, RRF, BM25, KV, and BGE are explicitly shielded from stemming corruption.',
            'Hyphenated and snake-case identifiers emit both the compound token and split components so queries for content_hash and content hash match seamlessly.',
            'Geminate consonant doubling during -ing or -ed stripping (such as pinning to pin) is folded cleanly while words ending in -ss, -us, or -is remain untouched.',
          ],
        },
        {
          heading: 'Identical Execution Across Build CLI and Browser UI',
          paragraphs: [
            'Because the tokenizer relies strictly on standard ECMAScript Unicode property escapes without native bindings, the offline corpus ingester, automated test runner, and browser playground execute bit-identical tokenization logic.',
            'Sharing one exact TypeScript implementation prevents subtle tokenizer skew between offline benchmark scripts and production edge functions.',
            'Any stopword addition or stemming rule update immediately propagates across CLI evaluations, unit tests, and the browser demo bundle via one shared source module.',
          ],
        },
      ],
    },
  },
  {
    slug: 'cosine-abstention-gate-hallucinations',
    zh: {
      title: '用 0.60 余弦拒答门槛拦住无答案幻觉：为什么纯向量不能裸奔',
      description: '当读者问到站点没有覆盖的领域或近义陷阱题时，不设门槛的稠密检索会 100% 返回错误依据；对比 0.45 到 0.75 阈值的实际代价。',
      tags: ['拒答门槛', 'abstention', '幻觉控制'],
      keywords: ['余弦相似度', '无答案误召回', '阈值扫描', '幻觉抑制'],
      sections: [
        {
          heading: '模型幻觉往往始于检索没有拒答',
          paragraphs: [
            '只要给生成模型塞进三篇主题略微沾边的文章，再严谨的系统提示词也很难阻止模型强行拼凑出看似合理的回答。当站点根本没有写过某个外部问题时，检索器主动返回空结果触发站内无资料提示，比靠大模型自己判断是否拒答可靠得多。',
            '生成模型天生倾向于把拿到的参考资料编织成连贯段落。把“有没有足够依据”的拦截点前置到检索闸门，不仅直接杜绝了胡编乱造，还能在无答案请求上省下一次上游大模型生成的费用与延迟。',
            '工程实践里这正是检索层和生成层必须分开评测的原因：一旦检索器错放进不相关材料，生成模型往往会把错误包装得比真文章还要流畅可信。',
          ],
        },
        {
          heading: '为什么不设门槛的纯向量检索误召回极高',
          paragraphs: [
            '余弦相似度总会给语料库里相对最接近的片段排个前三名。哪怕用户问的是今天旧金山天气或比特币价格，无门槛向量检索依然会硬挑出分数最高的几篇文章交差，造成无答案题 100% 误召回。',
            '尤其当读者问到表面包含技术名词的近义陷阱（例如在博客里接入 Slack 企业单点登录或配置 Kubernetes GPU 集群），高维向量空间里只要沾上两个相近词根就能排进前三，若没有绝对相似度下限就会稳稳踩雷。',
            '在博客实际测试里，纯向量检索不设门槛时无答案题的误召回率达到 10/10，即便是静态关键词也会在 6/10 的无答案陷阱上被高频通用词带偏，说明没有阈值闸门的近似检索在生产环境非常危险。',
          ],
        },
        {
          heading: '从 0.45 到 0.70 的阈值权衡曲线',
          paragraphs: [
            '在基准评测里把余弦门槛从 0.45 逐步拉高到 0.60 时，无答案误召回率会大幅下降，同时保留大部分站内可回答题的召回；一旦把阈值继续推高到 0.70 以上，正常换词提问的正例也会被成批误杀。0.60 往往是精度与覆盖之间最容易站稳的工程折中点。',
            '同时要注意，拒答精度和召回覆盖是两根反向拉扯的曲线：盲目追求零误召回而把阈值拉到 0.75，只会让真实用户换个说法提问时屡屡吃闭门羹。',
            '利用零 LLM 裁判网格扫描器，工程师可以直接在交互式界面上拖动 0.40 到 0.80 的门槛滑块，亲眼看到每多挡住一道无答案陷阱题会牺牲掉多少道边缘可回答题。',
          ],
        },
        {
          heading: '必须区分开发调参集与独立保留集',
          paragraphs: [
            '如果在同一批 20 道开发题上反复扫出 0.60 最优并直接当成上线保证，很容易发生阈值过拟合。任何拒答门槛的最终评估都必须在冻结不参与调参的 holdout 测试集上单独复核，并把无答案误召回率与站内命中率分开汇报。',
            '如果将无答案误召回率混进平均分母里，检索器只要每道题都硬塞几篇无关文章就会掩盖拒答失败的真相，因此必须独立计算拒答精确度与误召回率。',
            '对于小规模个人站点来说，48 道覆盖开发集、保留集、无答案陷阱与页面上下文的透明题库，远比拿一个笼统的“90% 综合准确率”更有工程参考价值。',
          ],
        },
      ],
    },
    en: {
      title: 'Stopping Hallucinations with a 0.60 Cosine Abstention Gate',
      description: 'Why un-gated dense retrieval leaks false evidence on out-of-scope questions, and how sweeping 0.45 to 0.75 thresholds exposes the recall trade-off.',
      tags: ['abstention', 'vector-search', 'evaluation'],
      keywords: ['cosine threshold', 'out-of-scope', 'false retrieval', 'abstention precision'],
      sections: [
        {
          heading: 'Hallucinations Start When Retrieval Refuses to Abstain',
          paragraphs: [
            'Handing a fluent language model three topically adjacent excerpts practically invites persuasive confabulation when the site lacks the actual answer. Blocking weak matches at the retrieval gate before generation begins stops unsupported claims far more reliably than prompt wording alone.',
            'Refusing early at the retriever boundary also avoids burning LLM generation tokens and latency on queries the static site was never written to cover.',
            'This is precisely why retrieval quality must be evaluated independently from generation: once irrelevant chunks enter the prompt, stronger prose models simply synthesize smoother falsehoods.',
          ],
        },
        {
          heading: 'The Un-Gated Top-K Trap on Out-of-Scope Queries',
          paragraphs: [
            'Dense cosine ranking always returns top-K neighbors regardless of how weak the absolute score is. Without an abstention gate, unrelated queries about weather or crypto still receive top-3 blog posts, pushing out-of-scope false retrieval toward 100 percent.',
            'Worse still, topically adjacent traps mentioning Kubernetes clusters or enterprise Slack connectors overlap enough technical vocabulary to appear deceptively plausible unless screened by an absolute cosine floor.',
            'Even lexical baselines leak on shared buzzwords across adjacent technical traps, proving that neither bare BM25 nor un-gated dense search can safely decide when a site lacks coverage.',
          ],
        },
        {
          heading: 'Measuring the 0.45 to 0.75 Cutoff Curve',
          paragraphs: [
            'Sweeping the cosine cutoff upward from 0.45 toward 0.60 eliminates most topically adjacent traps while preserving paraphrased in-scope matches. Pushing further to 0.70 or 0.75 rapidly erodes legitimate recall, making 0.60 a practical default only after testing your own corpus.',
            'Tracking abstention precision alongside in-scope recall keeps teams from silently trading away half of valid user queries just to hit zero false positives.',
            'Interactive threshold sliders let authors inspect the exact rank shifts where an extra 0.05 bump rejects borderline traps at the expense of legitimate paraphrases.',
          ],
        },
        {
          heading: 'Separating Dev Threshold Tuning from Holdout Verification',
          paragraphs: [
            'Thresholds tuned directly on development questions cannot serve as proof of generalization on unseen reader queries. A locked holdout split must report both in-scope recall and out-of-scope false retrieval rate separately.',
            'Never blend unanswerable abstention scores into a single headline accuracy figure; keep false retrieval rates visible on their own axis.',
            'Reporting separate dev and holdout splits prevents small benchmark fixtures from overstating stability on unseen visitor phrasing.',
          ],
        },
      ],
    },
  },
  {
    slug: 'rrf-hybrid-fusion-k60',
    zh: {
      title: 'RRF 倒数排名融合（k=60）：把关键词首位精度与语义召回拼在一起',
      description: '解析 Reciprocal Rank Fusion 如何绕开 BM25 分数与余弦相似度尺度不统一的问题，并与 0.60 拒答门槛协同工作。',
      tags: ['混合检索', 'rrf', '算法'],
      keywords: ['reciprocal rank fusion', 'k=60', '关键词与向量', '排序融合'],
      sections: [
        {
          heading: '为什么不能直接把 BM25 和余弦分数相加',
          paragraphs: [
            'BM25 的得分范围可能从 2.5 到 45 不等，并且高度依赖文章长度与查询词数；而 L2 归一化后的余弦相似度恒定落在 -1 到 1 之间。简单做线性加权需要针对每套语料重标尺度，更换 embedding 模型后权重立刻失效。',
            '倒数排名融合完全抛弃原始分值尺度，只使用各路检索器产出的名次顺序，使得静态关键词引擎和任何稠密向量模型之间天然具备无参可比性。',
            '即便在实验过程中把底层的密集向量模型从本地 256 维切换到云端 1024 维 BGE-M3，RRF 的融合公式也完全不用跟着重新标定归一化斜率。',
          ],
        },
        {
          heading: 'k=60 平滑公式与按文章合并策略',
          paragraphs: [
            'RRF 只依赖每路检索器输出的排名名次，按 1 / (60 + rank) 累加分数。在融合之前，向量召回的多条高分片段需要先按文章 URL 去重并保留各自最高分，防止一篇长文凭三四个片段挤占全部候选槽位。',
            '取平滑常数 k=60 后，第一名贡献 1/61、第二名贡献 1/62，同时在两路检索都进入前五的文章会稳稳拿到双倍平滑加权，从而把同时具备词面证据和语义一致性的文章推到首位。',
            '实务里先向 Vectorize 请求 topK=50 个片段并按语言 namespace 过滤，再压缩回最多 20 篇候选文章参与 RRF，可以确保单篇长文章不会在去重前把前三名以外的其他高相关文章全部挤出窗口。',
          ],
        },
        {
          heading: '融合排名前先过向量拒答，还是先融合再拒答',
          paragraphs: [
            '如果先让关键词候选直接进入最终输出而不受全局拒答闸门限制，无答案陷阱题里偶然撞中两个词的页面依然会漏过防线。把最高向量相似度阈值门控放在 RRF 融合外层，同时为精确标签和 12 字以内短主题保留豁免通道，才能兼顾两头。',
            '实证对照里，这一结构既让首位命中率优于单纯的关键词基线，又把无答案题误召回率从关键词的近半数压到接近零。',
            '另外当线上 Vectorize 服务出现 503 超时或全部向量命中因哈希漂移被拦截时，路由器会自动跳过语义闸门并由静态 BM25 接管候选集，保证降级后的答案仍具备完整文章出处。',
          ],
        },
      ],
    },
    en: {
      title: 'Hybrid Retrieval with Reciprocal Rank Fusion (k=60)',
      description: 'Combining lexical precision and dense semantic recall without brittle score normalization using RRF k=60 and article-level pooling.',
      tags: ['hybrid-rag', 'rrf', 'algorithms'],
      keywords: ['reciprocal rank fusion', 'k=60', 'bm25 vs dense', 'rank aggregation'],
      sections: [
        {
          heading: 'Why Raw Score Addition Breaks Across Models',
          paragraphs: [
            'BM25 scores scale dynamically with IDF weights and query term counts, whereas unit-normalized cosine similarities stay bounded within [-1, 1]. Hardcoding linear score weights turns fragile whenever you swap embedding providers or adjust field boosts.',
            'Rank-based fusion discards incomparable raw magnitudes entirely, making it trivial to pair lexical varint indexes with arbitrary local or cloud embedding models.',
            'Whether evaluating a compact 256-dim offline embedder or 1024-dim cloud BGE-M3 vectors, RRF requires zero brittle min-max rescaling constants.',
          ],
        },
        {
          heading: 'Article Deduplication Before Rank Summation',
          paragraphs: [
            'Reciprocal Rank Fusion assigns each article 1 / (60 + rank) across lexical and vector rankings so documents appearing near the top of both lists rise to rank one. Pooling passage matches per article URL beforehand prevents one long article from consuming multiple candidate slots.',
            'Using smoothing constant k=60 avoids over-rewarding noisy rank-1 outliers while ensuring documents backed by both lexical matches and semantic similarity win the top slot.',
            'Fetching topK=50 passages from Vectorize and collapsing them to at most 20 unique article URLs before rank fusion guarantees multi-paragraph essays never crowd out complementary secondary sources.',
          ],
        },
        {
          heading: 'Coordinating RRF with Abstention and Bypass Rules',
          paragraphs: [
            'Applying the semantic abstention gate around the fused ranker suppresses false positives from accidental keyword overlap on out-of-scope traps, while explicit tag and short-topic bypass rules rescue concise lookups.',
            'Combined in one pipeline, hybrid RRF improves Hit@1 over pure dense search and dramatically slashes false retrievals compared with bare BM25.',
            'Whenever upstream vector lookup throws a 503 outage or every vector hit fails SHA-256 verification, the router cleanly falls back to static BM25 rather than leaving readers empty-handed.',
          ],
        },
      ],
    },
  },
  {
    slug: 'chunk-size-and-gzip-budget',
    zh: {
      title: '切段长度 300、600 与 1200 字：对召回率与 Gzip 体积的真实影响',
      description: '统一固定语料快照下横向比较短、中、长切段，看段落数翻倍为什么不等于静态倒排索引体积翻倍。',
      tags: ['切段策略', 'gzip', '性能'],
      keywords: ['chunk size', 'overlap', '代表片段', '静态体积'],
      sections: [
        {
          heading: '切太短丢上下文，切太长稀释关键句',
          paragraphs: [
            '300 字符的短切段虽然能让精确句子在向量空间更集中，但容易把结论和前提拆开；1200 字符的长切段保留了完整论证，却可能把无关背景带入同一向量里摊薄余弦相似度。为每个片段自动带上各级标题路径，能显著减轻断章取义。',
            '在长段与短段之间加入约 10% 的句边界重叠窗口，还能防止恰好落在切分点前后的主语与数据指标被生硬拦腰斩断。',
            '尤其在英文长句与中文复合句混合的技术指南里，按句末标点对齐切分比死板按固定字符硬截断更能保留完整因果条件，避免句子后半截的否定词被甩进下一段。',
          ],
        },
        {
          heading: '为什么段落数翻倍不等于 Gzip 体积翻倍',
          paragraphs: [
            '实测从 1200 字符缩减到 300 字符时，总段落数往往增加三倍以上，但经过 Varint 差值压缩与 gzip 后的倒排索引文件只增长不到百分之十五。因为词典本身几乎不变，增加的主要是轻量级的段落编号差值字节。',
            '这也打破了静态站常见的一个直觉误区：不能拿“向量个数乘以单段字节数”去估算静态倒排索引的文件大小，必须直接测量构建产物的真实 gzip 字节数。',
            '实际项目经验表明，真正因为切短段而线性膨胀的并不是静态倒排文本体积，而是必须为每个新增段落单独写入向量库的浮点数维数。',
          ],
        },
        {
          heading: '代表片段上限与 Vectorize 存储取舍',
          paragraphs: [
            '真正对段落数极度敏感的是向量库存储维度，而不是静态倒排 JSON。当语料超过免费 500 万维配额时，为每篇文章只保留开头、中间、结尾三个代表片段能立刻砍掉七成向量开销，而细节追问则交由当前页面全文上下文承接。',
            '这种“全站用代表片段做发现、当前页用全文上下文做精读”的双层策略，是零成本约束下最划算的资源压缩杠杆。',
            '当然代表片段裁剪也有明确代价：落在文章四分之一或四分之三处正文的特定技术数字可能掉出全站向量索引，必须借助段落级证据命中率把这一损失量化写明。',
          ],
        },
        {
          heading: '固定同一语料快照再扫参数网格',
          paragraphs: [
            '过去把切段评测和向量评测拆成两套脚本跑在不一样数量的语料上，得出的数据没法横向对齐。只有冻结同一批已发布文档，用统一网格跑完 300/600/1200 切段乘以三种检索模式乘以各组拒答门槛，才能真正看清收益和成本的边界。',
            '每次对比还应同时输出段落级证据命中率，检验短切段是否真的比长切段更容易把核心数据句送进前三名。',
          ],
        },
      ],
    },
    en: {
      title: 'Chunk Sizes 300 vs 600 vs 1200: Recall Curves and Gzip Index Footprints',
      description: 'Benchmarking passage lengths and overlap on a frozen corpus snapshot, showing why doubling chunks barely grows compressed inverted JSON.',
      tags: ['chunking', 'gzip', 'benchmarking'],
      keywords: ['chunk size', 'heading path', 'representative excerpts', 'payload budget'],
      sections: [
        {
          heading: 'Balancing Context Integrity Against Vector Dilution',
          paragraphs: [
            'Tight 300-character chunks sharpen dense similarity around focused claims but risk detaching caveats from examples, whereas 1200-character chunks preserve full reasoning at the expense of diluted embeddings. Prepending the hierarchical heading path onto every chunk preserves topic anchors.',
            'Adding a modest 10 percent sentence-boundary overlap prevents key preconditions and metrics from splitting awkwardly across adjacent chunks.',
            'Splitting along multilingual sentence punctuation rather than raw byte offsets avoids shearing off trailing negations or qualifiers at chunk boundaries.',
          ],
        },
        {
          heading: 'Why Tripling Passage Count Barely Moves Gzipped Index Size',
          paragraphs: [
            'Shrinking chunk limits from 1200 to 300 chars triples passage counts yet increases gzipped inverted index size by well under 20 percent because the vocabulary stays constant and delta-encoded passage IDs compress tightly.',
            'Teams must measure real gzipped output bytes directly rather than guessing static index growth by multiplying raw chunk counts.',
            'In practice, chunking granularly barely touches static transfer size, while it expands floating-point vector storage dimensions directly in proportion to passage count.',
          ],
        },
        {
          heading: 'Passage Caps as a Vector Storage Lever',
          paragraphs: [
            'Vector storage dimensions scale linearly with passage count even when compressed lexical JSON stays small. Capping vectors at three representative excerpts per article keeps dense indexes inside free limits while current-page context pinning handles deep follow-ups.',
            'Combining representative global discovery with full per-page context lets small sites retain rich detail without blowing through Vectorize storage caps.',
            'The trade-off must remain explicit: dropping middle chunks removes intermediate proofs from global vector search, making passage-level evidence checks vital.',
          ],
        },
        {
          heading: 'Evaluating Sweeps on One Frozen Corpus Snapshot',
          paragraphs: [
            'Running chunk sweeps on full passages while evaluating vectors on representative excerpts breaks apples-to-apples comparison. Freezing one corpus snapshot across chunk sizes, strategies, and thresholds exposes true trade-offs cleanly.',
            'Pairing passage-level evidence checks with gzip telemetry reveals whether tighter chunking actually puts answers higher in top-3 excerpts.',
          ],
        },
      ],
    },
  },
  {
    slug: 'cloudflare-vectorize-vs-ai-search',
    zh: {
      title: 'Cloudflare Vectorize 免费额度测算：为什么自建索引能跑出 28 倍查询余量',
      description: '逐项拆解 Workers 请求数、Workers AI Neurons 与 Vectorize 500 万存储维度上限，对比 Cloudflare AI Search 每月 1000 次免费门槛。',
      tags: ['cloudflare', '边缘配额', '成本分析'],
      keywords: ['vectorize', 'workers ai', 'ai search', '免费额度', 'neurons'],
      sections: [
        {
          heading: '托管服务省事，但免费查询上限很窄',
          paragraphs: [
            'Cloudflare AI Search 提供了开箱即用的 R2 文档同步和混合检索，但自 2026 年 11 月起免费版每月仅包含 1,000 次语义查询和 1,000 次全文查询，超出后按每千次 0.75 美元计费。对于月访问量上万的公开技术博客，这个上限很快就会用完。',
            '如果站点只是小型内部知识库且查询低于每月千次，托管服务省掉了增量同步脚本；但一旦流量爬升，自建 Vectorize 与托管服务的免费额度差距就拉开到二十八倍以上。',
            '更现实的权衡在于可控性：托管黑盒隐藏了切段边界、阈值过滤和标签直达逻辑，出了误召回只能笼统调参；而自建管道能精确复现每一次排序决策。',
          ],
        },
        {
          heading: '原始 Vectorize 的四道免费天花板',
          paragraphs: [
            '自建 Pages Function 绑定 Vectorize 需要同时盯住四个独立额度：Workers 每日 10 万次请求、Workers AI 每日 10,000 Neurons、Vectorize 500 万存储维度以及每月 3,000 万查询维度。以 795 个 BGE-M3 1024 维片段加每月 100 条更新为例，存储只占 16%，每月可免费支撑约 28,401 次向量查询。',
            '如果选用更轻量的 384 维或 768 维模型，免费存储和查询维度余量还会成倍放大，不过替换维度前必须重跑检索与拒答门槛对照。',
            '按 Vectorize 计费公式，查询池扣减时必须先减去全量存储维度和当月增量写入维度，再除以单向量维度，才是当月真正剩余的可用免费查询次数。',
          ],
        },
        {
          heading: '先找出最先撞线的瓶颈资源',
          paragraphs: [
            '不同站点最先耗尽的配额并不相同：小站点高并发时通常先撞 Workers AI 每日 Neurons 限额，而万段以上大站点则先触及 500 万存储维度上限。在选型前用配额模拟器算清瓶颈，比盲目上线后收到账单更稳妥。',
            '此外还要警惕测试环境和生产环境共用同一个账户配额时，两份全量索引同时存在会瞬间吃掉双倍存储维度额度。',
            '最稳妥的做法是在开发分支用零网络确定性向量跑通全部功能与网格，只在主干部署阶段同步生产索引。',
          ],
        },
        {
          heading: '纯静态 BM25 零向量配额的安全底线',
          paragraphs: [
            '万一某天免费 Neurons 或查询维度彻底耗尽，拥有静态倒排索引的站点不需要停服，只需让适配器自动退回 `$0` 纯静态模式继续靠 Workers 每日十万次免费请求提供服务，做到真正的零成本不宕机。',
            '这种弹性降级能力是纯托管黑盒 SaaS 很难向小体量作者提供的工程保障。',
          ],
        },
      ],
    },
    en: {
      title: 'Cloudflare Vectorize Free-Tier Math vs AI Search Managed Caps',
      description: 'Modeling Workers daily requests, Workers AI Neurons, and Vectorize 5M/30M dimension ceilings against Cloudflare AI Search.',
      tags: ['cloudflare', 'vectorize', 'free-tier'],
      keywords: ['cloudflare ai search', 'workers ai neurons', 'stored dimensions', 'break-even'],
      sections: [
        {
          heading: 'Managed Convenience Meets a 1,000-Query Monthly Ceiling',
          paragraphs: [
            'Cloudflare AI Search eliminates custom ingestion pipelines, yet its free tier stops at 1,000 semantic queries per month before billing $0.75 per additional 1,000 queries. Active documentation sites and technical blogs cross that line early in the month.',
            'While managed RAG shines for low-traffic R2 collections under 1k queries monthly, open sites with recurring readers quickly trigger paid query metering.',
            'Managed abstractions also obscure chunk rules, abstention cutoffs, and tag routing—leaving developers unable to debug why specific queries hallucinate.',
          ],
        },
        {
          heading: 'The Four Independent Ceilings of Custom Vectorize',
          paragraphs: [
            'Binding raw Vectorize inside Pages Functions requires balancing four quotas: 100k Workers requests per day, 10k Workers AI neurons per day, 5M stored dimensions, and 30M queried dimensions per month. At ~800 1024-dim passages, custom Vectorize yields over 28,000 free monthly queries.',
            'Dropping down to 768 or 384 dimensions expands monthly Vectorize headroom even further, provided retrieval accuracy holds under ablation.',
            'Vectorize free query capacity equals the 30M queried-dimension pool minus initial stored and monthly write dimensions, divided by vector dimensionality.',
          ],
        },
        {
          heading: 'Identifying Your First Bottleneck Before Deploying',
          paragraphs: [
            'High-traffic small sites typically hit the daily 10,000 Workers AI neuron cap first, whereas large documentation archives exhaust the 5M stored-dimension quota first. Simulating both curves upfront prevents surprise overages.',
            'Teams must also budget staging plus production indexes jointly since both share the single account-level 5M dimension cap.',
            'Running local CI and PR previews against offline deterministic embeddings preserves cloud Vectorize headroom exclusively for production.',
          ],
        },
        {
          heading: 'Falling Back to Zero-Quota Static BM25',
          paragraphs: [
            'Even if daily Workers AI neurons run out during a viral traffic spike, a site carrying static inverted JSON degrades seamlessly into $0 lexical mode backed by the 100,000/day Workers request allowance.',
            'Preserving a dual-mode edge adapter eliminates hard outages when free AI quotas saturate.',
          ],
        },
      ],
    },
  },
  {
    slug: 'sha256-hash-drift-and-outage-fallback',
    zh: {
      title: 'SHA-256 内容哈希校验与向量故障回退：防止新文章上线后答非所问',
      description: '通过片段内容哈希核对、模型指纹隔离和 Vectorize 503 自动降级静态 BM25，保证静态站点内容更新时的检索一致性。',
      tags: ['可靠性', '哈希校验', '工程实践'],
      keywords: ['content_hash', '向量漂移', 'mutation 轮询', '降级回退'],
      sections: [
        {
          heading: '为什么旧向量比没有向量更危险',
          paragraphs: [
            '如果文章修改或删除后静态索引已经重新部署，但 Vectorize 里的旧向量还没清理或 mutation 尚未生效，向量库按 passageIndex 查出来的旧位置就可能映射到静态索引里一段完全不相关的最新文字。',
            '此外，Vectorize 异步写入接口返回成功并不代表查询节点已经立即可见，必须在部署流水线里轮询 `processedUpToMutation` 直到索引就绪。',
            '如果没有版本号或哈希校验护栏，作者刚修完一个严重事实错误却在问答框里看见旧段落错位嫁接的新文字，读者对整站的信任会瞬间崩塌。',
          ],
        },
        {
          heading: '逐条核对 SHA-256 content_hash',
          paragraphs: [
            '离线构建时为每段文本计算 title 与正文的 SHA-256 摘要，并随元数据写入向量库。在线检索收到向量命中后，必须现场复核该片段哈希是否与当前已发布静态索引完全一致；一旦失配立即丢弃该条命中并记为过期过滤，绝不把张冠李戴的段落交给模型。',
            '增量同步清单同时缓存上一版全量哈希表，发布时只为内容真正变动过的片段消耗 Workers AI 额度，并自动删除已下线文章对应的陈旧向量编号。',
            '只要静态资产构建器和浏览器端采用同一份纯脚本 SHA-256 算法计算规范化文本摘要，即使在边缘 Worker 没加载 Node 内置库时也能毫秒级完成逐条校验。',
          ],
        },
        {
          heading: '提供方模型指纹与 503 静态回退',
          paragraphs: [
            '同样叫 BGE-M3 的模型在本地 Ollama 与云端 Workers AI 上也可能因量化或池化配置存在细微向量偏移，因此同步清单必须锁定 provider/model/dimensions 指纹。一旦向量接口超时或全部命中因哈希漂移被拒，路由器会无缝退回到纯静态 BM25 基线继续响应。',
            '这一条静态回退通道让博客即使在云端向量配额耗尽或服务维护期间，依然能保持基线级别的问答可用性。',
          ],
        },
        {
          heading: '在自动化契约套件里注入中毒哈希演练',
          paragraphs: [
            '可靠性机制不能只靠口头设计，应在本地 CI 测试里主动注入与静态索引不符的伪造 contentHash 以及模拟 Vectorize 503 异常，断言零条过期片段泄露且 BM25 基线接管全部回答来源。',
            '把故障注入做成常规单元测试后，任何重构都不会悄悄破坏兜底路径。',
          ],
        },
      ],
    },
    en: {
      title: 'SHA-256 Content-Hash Drift Guards and Graceful Outage Fallback',
      description: 'Preventing stale passage leakage after deploys with per-chunk SHA-256 verification, model fingerprint locking, and automatic BM25 fallback.',
      tags: ['reliability', 'hash-guard', 'edge-routing'],
      keywords: ['content_hash', 'stale vectors', '503 fallback', 'provider fingerprint'],
      sections: [
        {
          heading: 'Why Stale Vectors Are Worse Than Missing Vectors',
          paragraphs: [
            'When static site assets redeploy faster than vector upserts finish processing, an outdated vector hit pointing to passageIndex 2 can accidentally map onto completely unrelated updated prose at the same index.',
            'Because Vectorize mutations settle asynchronously after write acknowledgments return, publish pipelines must poll `processedUpToMutation` before exposing updated static indexes.',
            'Without an explicit consistency guard, fixing a factual typo in Markdown while vectors lag behind causes answers to quote wrong sections under fresh titles.',
          ],
        },
        {
          heading: 'Runtime SHA-256 Verification on Every Vector Match',
          paragraphs: [
            'Computing a canonical SHA-256 hash over each chunk title and body at build time and storing it inside vector metadata allows edge handlers to reject any mismatched hit on read, guaranteeing zero stale passages leak into prompts.',
            'Incremental sync manifests store those exact passage hashes so rebuilds embed only changed chunks while pruning deleted URLs cleanly.',
            'Sharing a pure TypeScript SHA-256 implementation lets both offline CLI scripts and edge runtimes verify canonical chunk integrity deterministically.',
          ],
        },
        {
          heading: 'Provider Fingerprints and Automatic BM25 Outage Recovery',
          paragraphs: [
            'Even identically named models like bge-m3 can drift across local Ollama and cloud Workers AI runtimes, so sync manifests lock a provider/model/dimensions fingerprint. When upstream vector queries throw 503 errors or every match fails hash checks, traffic degrades cleanly to static BM25.',
            'Keeping the static inverted index deployed alongside Vectorize guarantees continuous service even when vector quotas exhaust mid-month.',
          ],
        },
        {
          heading: 'Testing Stale Drift and 503 Outages Deterministically in CI',
          paragraphs: [
            'Reliability logic belongs inside executable contract tests that inject poisoned passage hashes and simulated HTTP 503 errors, asserting zero leaked stale excerpts and clean BM25 fallback.',
            'Automating fault injection ensures future router edits never silently bypass safety fallbacks.',
          ],
        },
      ],
    },
  },
  {
    slug: 'current-page-pinning-and-tag-routing',
    zh: {
      title: '当前页面上下文固定与精确标签直达：全站 Top-K 之外的路由合同',
      description: '为什么“这篇文章讲了什么”不能走全站向量截断，以及“#管理”这类短标签词如何绕过 0.60 语义拒答。',
      tags: ['路由合同', '标签检索', '上下文固定'],
      keywords: ['current-page pinning', 'tag-browse', '短主题词', 'chat-context'],
      sections: [
        {
          heading: '指示代词问题需要读当前全文，而不是全站挑三段',
          paragraphs: [
            '当读者停留在某篇长文里提问“这篇文章讲了什么”或“作者在这里怎么看切段长度”时，如果按普通提问去做全站向量 Top-K 检索，不仅可能召回其他文章，还会漏掉只保留三个代表片段的中间论证。识别指代词并校验同源路径后直接加载该文的 /chat-context/*.json 全文，才能给出完整回答。',
            '这种基于路由契约的上下文固定不参与全站排名均分统计，而是在合同测试里单独验证“只取该路径全文、且受 5,000 字符上限约束”。',
            '构建阶段把每篇清理后的完整文章存成独立的小体积静态上下文文件，使全站检索索引依然保持轻量，而只有在读到指示代词追问时才按需拉取当前页全文。',
          ],
        },
        {
          heading: '无效当前路径必须拒答，不能偷偷滑向全站猜测',
          paragraphs: [
            '如果请求带着指代问法却传入了一个站内不存在或跨域的路径，路由器应当直接拒答并返回无匹配，避免拿站里另一篇文章张冠李戴地解释一个不存在的页面。',
            '这种显式的路径边界校验也同时封死了诱导助手跨站读取伪造路径的风险。',
          ],
        },
        {
          heading: '精确标签与 12 字以内短主题豁免',
          paragraphs: [
            '读者输入 #vectorize、RRF 或 边缘配额 时，通常不是在问具体句意，而是在浏览主题。短词在通用向量空间里缺乏上下文，相似度经常跌破 0.60 被拒答门槛误杀。通过精确标签字段匹配和 12 字符以内无标点短词豁免，能稳定保留标题与标签证据。',
            '工程验收时可以遍历所有已发布中英文标签，分别用裸词和带井号形式发问，核对来源链接确实带有对应标签。',
            '把标签直达与普通句子提问分离之后，用户从标签云点击进助手时再也不会遇到“本站找不到相关资料”的尴尬响应。',
          ],
        },
        {
          heading: '把路由规则从排名指标里拆开验收',
          paragraphs: [
            '不要把“当前文章解读”“标签浏览”和“全站检索排序”混成单一的总正确率数字。把它们写成一组独立通过率合同检查，才能看清每次改阈值是不是顺带误伤了短词直达或当前页面绑定。',
            '这种结构拆分也让产品迭代时可以放心地调整向量门槛，而不用担心破坏导航类交互。',
          ],
        },
      ],
    },
    en: {
      title: 'Current-Page Context Pinning and Tag-Browse Routing Contracts',
      description: 'Why deictic questions require full per-page /chat-context assets instead of global top-K vectors, and how short tags bypass the 0.60 semantic gate.',
      tags: ['routing-contracts', 'tag-browse', 'ux'],
      keywords: ['current-page pinning', 'short-topic bypass', 'chat-context', 'deictic query'],
      sections: [
        {
          heading: 'Handling Deictic Questions Without Global Top-K Truncation',
          paragraphs: [
            'Asking "what does this article say" while reading a long essay fails under global top-K search, which mixes in other posts and misses truncated middle sections. Matching deictic patterns against a validated same-origin currentPath lets the router pin the full /chat-context/*.json text directly.',
            'Evaluating deictic pinning through dedicated contract assertions keeps global ranking averages clean and verifies full-document grounding.',
            'Storing clean per-page text in separate static `/chat-context/*.json` files keeps the global search index compact while loading full prose on demand.',
          ],
        },
        {
          heading: 'Rejecting Invalid Paths Instead of Guessing Globally',
          paragraphs: [
            'When a deictic query supplies an unknown or off-origin currentPath, safe routing must abstain cleanly rather than falling back to unrelated sitewide matches.',
            'Enforcing strict origin equality also blocks forged cross-site paths from injecting misleading context targets.',
          ],
        },
        {
          heading: 'Exact Tag and Short-Topic Bypasses Under Strict Cosine Gates',
          paragraphs: [
            'Single tags like #vectorize or concise 12-char topics such as RRF lack sentence context and routinely score below 0.60 in dense space. Explicit localized tag lookups and punctuation-free short-topic bypasses preserve clear lexical evidence.',
            'Automated contract suites verify every registered bilingual tag in both bare and hash-prefixed forms so tag browsing never regresses under semantic gate changes.',
            'Separating tag clicks from conversational sentences stops strict cosine thresholds from blocking deliberate topic navigation.',
          ],
        },
        {
          heading: 'Keeping Routing Contracts Separate from Top-K Averages',
          paragraphs: [
            'Folding tag browsing and current-page queries into global Hit@3 blurs distinct system guarantees. Tracking contract pass rates separately makes regressions immediately visible whenever thresholds shift.',
            'Dedicated contract checks let maintainers tune cosine gates safely without breaking concise tag discovery.',
          ],
        },
      ],
    },
  },
  {
    slug: 'passage-evidence-and-dev-holdout-splits',
    zh: {
      title: '零 LLM 裁判的段落级证据校验与 Dev/Holdout 评测隔离',
      description: '解决只有文章 URL 标注导致“找对文章却截错段落”的盲区，并用锁定保留集杜绝调参自我证明。',
      tags: ['评测方法', '可复现性', '数据治理'],
      keywords: ['passage evidence', 'dev holdout', '零裁判评测', '证据子串'],
      sections: [
        {
          heading: '文章级 Hit@3 掩盖了“找对文章但截错段落”',
          paragraphs: [
            '很多博客 RAG 评测只检查返回 URL 是否等于目标文章。就算系统把正确文章排到了第一名，如果传给大模型的片段只是开头引言而没有包含真正的实验数据，生成环节依然会答不出来。为每道题标注 evidenceSubstrings 或 relevantHeadingIds，就能零成本自动核验送进模型的片段是否真有答案。',
            '在长文章开启每篇最多三段代表片段裁剪时，这项段落级证据指标往往会比文章级 Hit@3 掉得更快，直接暴露截断策略丢失正文关键数据的盲区。',
            '在实验对比里把文章命中和段落证据命中并排打印，还能直观对比 300 字短切段和 1200 字长切段各自是把真正支撑结论的那句话送进前排，还是只靠标题字段加分把文章空壳排到了前面。',
          ],
        },
        {
          heading: '不花一分钱裁判费用的确定性评测',
          paragraphs: [
            '引入 LLM-as-a-judge 虽然能给相关性打分，但每次跑网格扫描都要消耗大量接口费用且分数随模型波动。用标准化的 IR 排序指标结合确定性证据子串检查，可以在 CI 里每秒跑完数十组参数组合并保持 100% 可复现。',
            '只要把检索层、生成忠实度层和运行配额层拆开度量，代码仓库每次改切段参数都可以在无网络本地测试里瞬间跑完回归。',
          ],
        },
        {
          heading: '开发集用于调权重，保留集用于最终验收',
          paragraphs: [
            '在 20 条开发题上调别名、选 0.60 门槛无可厚非，但一旦把同一批题目的高分当作线上泛化保证就会陷入自我证明。把评测夹具严格拆分成 dev 与 holdout 并在只跑 dev 时主动发出警告，是小数据集下最基本的工程纪律。',
            '一旦某道保留题在调参过程中被翻开并用来指导同义词补丁，它就失去了独立验收资格，必须划回开发集并重新冻结新的外部保留问题。',
          ],
        },
        {
          heading: '把来源标记写进每一条测试用例',
          paragraphs: [
            '人工设计的题目容易照搬文章标题词汇，社区讨论改写的题目更贴近真实读者症状，模型辅助扩写的题目则需标注 `llm-synthetic` 以防自我偏好。每条评测记录保存 `sourceType` 和 `split`，才能防止小规模评测自欺欺人。',
            '透明的数据集血统比多报一位小数点的命中率更有说服力。',
          ],
        },
      ],
    },
    en: {
      title: 'Passage-Level Evidence Checks and Dev/Holdout Provenance Discipline',
      description: 'Verifying that winning excerpts actually contain answer evidence without paid LLM judges, while separating dev tuning from locked holdout splits.',
      tags: ['evaluation', 'reproducibility', 'metrics'],
      keywords: ['passage evidence', 'dev vs holdout', 'zero-llm-judge', 'evidenceSubstrings'],
      sections: [
        {
          heading: 'Closing the Article-Level Label Blind Spot',
          paragraphs: [
            'Checking only whether the target article URL appears in top-3 hides cases where the retriever grabbed an irrelevant intro paragraph instead of the section containing the answer. Recording deterministic evidenceSubstrings and heading IDs proves passage coverage at zero API cost.',
            'Passage-level checking immediately exposes losses when representative excerpt truncation drops middle sections carrying critical benchmarks.',
            'Printing passage evidence Hit@3 alongside document Hit@3 reveals whether a ranker actually located the supporting figure or merely got boosted by a matching title.',
          ],
        },
        {
          heading: 'Deterministic CI Sweeps Without Paid Judge Drift',
          paragraphs: [
            'LLM-as-a-judge pipelines introduce variable scoring, token costs, and slow iteration loops on every PR. Deterministic IR metrics paired with passage substring assertions run hundreds of grid configurations per second inside Node CI.',
            'Separating deterministic retrieval checks from online generation quality lets teams iterate safely without burning judge budgets.',
          ],
        },
        {
          heading: 'Protecting Small Evals Against Self-Fulfilling Tuning',
          paragraphs: [
            'Sweeping thresholds on dev queries and claiming universal accuracy without an independent holdout set creates circular validation. Enforcing explicit split provenance and warning whenever sweeps lack holdout coverage keeps claims honest.',
            'Whenever a holdout failure is inspected to add synonym aliases, that case forfeits holdout status and moves back into dev.',
          ],
        },
        {
          heading: 'Recording Question Provenance Across All Fixtures',
          paragraphs: [
            'Hand-authored queries inherit author vocabulary, community-paraphrased questions reflect real symptom phrasing, and synthetic prompts carry generation bias. Recording sourceType and split on every eval record prevents circular validation on compact datasets.',
            'Transparent case provenance earns far more confidence than an extra decimal digit on an unsplit dev score.',
          ],
        },
      ],
    },
  },
  {
    slug: 'multi-framework-markdown-ingestion',
    zh: {
      title: '兼容 Astro、VitePress、Docusaurus 与 Hugo 的无框架语料摄取器',
      description: '统一解析 YAML、TOML、JSON 前置元数据与 MDX 组件清理，输出标准化的中英文切片与上下文资产。',
      tags: ['静态站点', 'astro', '架构'],
      keywords: ['vitepress', 'docusaurus', 'hugo', 'mdx 清理', 'frontmatter'],
      sections: [
        {
          heading: '静态站点生态里碎片化的 Frontmatter 格式',
          paragraphs: [
            'Astro 内容集合使用带 draft 与 translationStatus 的 YAML，Hugo 经常混用 +++ 包裹的 TOML 或 JSON 前置块，而 Docusaurus 与 VitePress 则各自依赖 sidebar_label、outline 和 lang 字段。评测基准工具如果绑死某一家框架目录，就无法复用在真实文档库上。',
            '统一摄取器通过无依赖的前置块解析器自动识别格式并提取标题、标签、关键词与多级目录路径，即便是没有任何 frontmatter 的纯 Markdown 文件夹也能降级提取首个 H1 作为标题。',
            '把这四种主流静态生成器的元数据结构映射到同一份标准模型之后，团队迁移文档框架时完全不需要重写评测夹具或重新调试切片规则。',
          ],
        },
        {
          heading: '清理 MDX 与保留层级标题路径',
          paragraphs: [
            '摄取器在切段前先剥离 MDX 的 import/export 声明、JSX 标签、围栏代码块和冗余链接语法，同时维护一个 H1 到 H6 的标题栈。即使某个技术小节横跨好几段，切出的每个文本块顶部仍会携带完整章节路径。',
            '这一步还顺带过滤了 HTML 注释和自定义组件标签，以免样式占位符污染关键词词频或把大量模板代码塞进向量维度配额里。',
          ],
        },
        {
          heading: '语言自动判别与草稿严格隔离',
          paragraphs: [
            '当文件未显式声明 locale 或 lang 时，摄取器会结合文件名后缀与文本汉字比例自动判别 zh-CN 或 en，同时默认跳过一切 draft: true 的未发布文章，保证评测索引只反映真正对外可见的站点知识边界。',
            '对于需要单独预览未发布文章的场景，可以通过显式开关临时包含草稿跑本地回归，但生产索引输出始终严守隔离底线。',
          ],
        },
        {
          heading: '导出标准化资产与路径归一化',
          paragraphs: [
            '不同静态生成器对尾斜杠和英文子目录前缀处理各不相同。摄取器将输出 URL 统一规范为带尾斜杠的小写路径，并同步生成 `/chat-index.json`、按语言拆分的倒排索引、每篇文章独立的 `/chat-context/*.json` 以及增量向量同步清单。',
            '标准化的输出目录可以直接挂载到任何边缘函数资产绑定里开箱运行。',
          ],
        },
      ],
    },
    en: {
      title: 'Framework-Agnostic Corpus Ingestion for Astro, VitePress, Docusaurus, and Hugo',
      description: 'Parsing YAML, TOML, and JSON frontmatter, cleaning MDX syntax, and excluding drafts across static site generators.',
      tags: ['static-site', 'astro', 'architecture'],
      keywords: ['vitepress', 'docusaurus', 'hugo', 'frontmatter parser', 'mdx cleanup'],
      sections: [
        {
          heading: 'Unifying Fragmented Static-Site Frontmatter Formats',
          paragraphs: [
            'Astro collections rely on YAML metadata with draft and translationStatus flags, Hugo mixes TOML +++ blocks and YAML, and Docusaurus or VitePress introduce sidebar_label and lang keys. A portable ingester normalizes all four plus plain Markdown into one clean document schema.',
            'Even raw Markdown directories lacking frontmatter fall back cleanly to the first H1 heading and slugified file path.',
            'Normalizing all four static ecosystems into one shared representation lets engineering teams benchmark across docs migrations without rewriting chunkers.',
          ],
        },
        {
          heading: 'MDX Stripping and Hierarchical Heading Preservation',
          paragraphs: [
            'Before chunking, the ingester strips MDX import/export lines, JSX tags, fenced code blocks, and Markdown link wrappers while tracking an active H1-H6 heading stack so every excerpt retains clear section provenance.',
            'Removing JSX boilerplate up front prevents layout markup from diluting semantic embeddings or wasting vector storage dimensions.',
          ],
        },
        {
          heading: 'Locale Inference and Strict Draft Exclusion',
          paragraphs: [
            'Missing locale fields fall back to filename conventions and CJK character ratio heuristics, while draft: true entries are excluded by default so production indexes never leak unpublished drafts.',
            'Explicit opt-in flags allow local draft auditing during authoring without ever risking draft leakage into production builds.',
          ],
        },
        {
          heading: 'Normalized URLs and Standard Build Artifacts',
          paragraphs: [
            'Static generators vary in trailing-slash conventions and locale prefixes. The ingester normalizes URLs consistently and emits chat-index.json, per-locale inverted indexes, /chat-context/*.json files, and a ready-to-diff vector-sync-manifest.json.',
            'Those standardized static artifacts drop straight into any Pages Function ASSETS directory without glue scripts.',
          ],
        },
      ],
    },
  },
  {
    slug: 'edge-latency-p95-and-sse-streaming',
    zh: {
      title: '边缘问答延迟剖析：80ms 向量查询、227ms 端到端中位数与 SSE 来源隔离',
      description: '拆解 Pages Function 冷启动、Workers AI 在线编码和 Vectorize 检索的耗时分布，并用独立 SSE 事件发送已校验来源链接。',
      tags: ['性能', '边缘计算', '可观测性'],
      keywords: ['p95 延迟', 'sse 流式', 'pages functions', '来源事件'],
      sections: [
        {
          heading: '把中位数和 P95 拆开观察长尾请求',
          paragraphs: [
            '线上实测表明，预生成问题向量后的纯 Vectorize 查询中位数约为 80 ms、P95 约为 127 ms；加上实时调用 Workers AI 生成 BGE-M3 查询向量的完整检索链路中位数为 227 ms、P95 为 350 ms。只看平均值往往会掩盖冷启动与跨区域抖动带来的慢请求。',
            '把在线向量编码和向量库检索分阶段打点后，还能一眼判断慢请求究竟卡在推理调度还是多区域边缘路由上。',
            '对于读者交互体验来说，如果检索阶段能在 350 ms 内完成并将上下文推给流式生成模型，界面就能迅速进入逐字打字流，显著降低白屏等待感。',
          ],
        },
        {
          heading: '五分钟内存索引缓存与有界上下文预算',
          paragraphs: [
            'Pages Function 在内存中以 5 分钟 TTL 缓存静态倒排索引，避免同一隔离实例上的连续请求重复拉取和解析 JSON。最终拼入生成提示词的证据最多选四篇文章并严格截断到 5,000 字符以内，把上游模型首字延迟控制在稳定区间。',
            '同时限制浏览器传来的历史对话最多保留四轮，既避免上下文超窗拉高响应成本，又防止陈旧对话把当前话题带偏。',
          ],
        },
        {
          heading: '为什么来源链接必须脱离模型自由文本',
          paragraphs: [
            '如果让大模型自己在正文里输出 Markdown 超链接，一旦出现轻微幻觉就可能编造出 404 的站内路径。通过 SSE 先流式推送纯文本回答，再由服务端在 event: sources 里单独发送经过哈希验证的权威标题与 URL，能把断链风险降到零。',
            '浏览器前端只需在流结束时渲染独立来源卡片，彻底隔离模型生成文字与站点真实导航链接。',
          ],
        },
        {
          heading: '把流式生成时间与检索时间分开排查',
          paragraphs: [
            '完整问答链路包含向量编码、向量库查询、静态索引打分和上游大模型流式输出四段耗时。如果前端抱怨首字等待超过两秒，往往不是检索变慢，而是上游模型排队或提示词过长导致的，应当借助分段日志逐层定位。',
            '分离观测指标后，优化任何一层都能立即验证实际收益。',
          ],
        },
      ],
    },
    en: {
      title: 'Edge Latency Profiling (80ms Vectorize, 227ms Median) and Trusted SSE Sources',
      description: 'Breaking down Workers AI query embedding vs Vectorize search latency, 5-minute index caching, and out-of-band SSE source delivery.',
      tags: ['performance', 'edge-computing', 'observability'],
      keywords: ['p95 latency', 'sse streaming', '5000 char budget', 'trusted sources'],
      sections: [
        {
          heading: 'Why P95 Tells More Than Average Latency',
          paragraphs: [
            'With a precomputed query vector, Vectorize lookup posts an 80 ms median and 127 ms P95; adding live Workers AI query embedding puts the retrieval stage at 227 ms median and 350 ms P95. Tracking P95 exposes cold-start and region tail spikes hidden by averages.',
            'Separating embedding latency from Vectorize lookup timing pinpoints whether spikes originate in model inference or vector index routing.',
            'Keeping the retrieval stage under 350 ms at P95 gets the upstream model streaming tokens immediately before visitors perceive dead wait time.',
          ],
        },
        {
          heading: 'Five-Minute In-Memory Index Caching and 5,000-Char Context Caps',
          paragraphs: [
            'Caching the fetched static inverted index inside the Worker isolate for five minutes prevents repeated JSON parsing under burst traffic, while bounding evidence to at most four articles within 5,000 characters keeps downstream LLM time-to-first-token predictable.',
            'Capping conversation history at four messages prevents stale turn drift and protects token budgets.',
          ],
        },
        {
          heading: 'Never Let the Generator Invent Source Links',
          paragraphs: [
            'Prompting an LLM to format Markdown URLs inline invites subtle path hallucinations. Streaming plain text chunks first and emitting verified titles and URLs in a separate server-controlled SSE sources event guarantees every link exists.',
            'Rendering citations strictly from the server SSE payload removes hallucinated 404 URLs completely.',
          ],
        },
        {
          heading: 'Isolating Retrieval Timing from Upstream Generation Delays',
          paragraphs: [
            'End-to-end streaming time spans query embedding, vector lookup, lexical fusion, and upstream LLM time-to-first-token. Tagging retrieval duration separately lets operators tell immediately whether slow turns stem from edge indexing or model queuing.',
            'Clean stage instrumentation ensures optimizations target the actual bottleneck.',
          ],
        },
      ],
    },
  },
  {
    slug: 'offline-embedder-fingerprints-and-local-ollama',
    zh: {
      title: '本地 Ollama 与云端 Workers AI 同名模型为什么不能混用：指纹锁定实战',
      description: '解释 BGE-M3 在不同推理后端之间的池化与量化差异，以及如何用 providerModelFingerprint 和零网络确定性嵌入器保障 CI。',
      tags: ['嵌入模型', '可复现性', '工程实践'],
      keywords: ['ollama', 'bge-m3', '模型指纹', '确定性嵌入器'],
      sections: [
        {
          heading: '同名模型不等于同一向量空间',
          paragraphs: [
            '即便本地 Ollama 和云端 Cloudflare Workers AI 都标榜运行 bge-m3 1024 维模型，两端在权重量化精度、CLS 与均值池化选择或截断长度上的微小差异，也会导致跨后端生成的文章向量和问题向量夹角发生系统性偏移。',
            '如果把本地 Ollama 算出来的文章向量推进 Vectorize，线上却用 Workers AI 实时给读者问题算向量，余弦得分整体下移会直接击穿预设的 0.60 拒答门槛。',
            '更隐蔽的是，有时同一家云厂商小版本热更了底层权重，若没有在清单和缓存键里显式记录后端与版本指纹，线上静默混用几周都难以察觉。',
          ],
        },
        {
          heading: '用模型指纹阻断静默混合缓存',
          paragraphs: [
            '在向量同步清单和缓存文件里强制记录 provider、model 与 dimensions 拼接出的指纹字符串。当检测到本地评测切换了后端或更换了维度，同步计划会立刻标记 fingerprintMismatch 并要求全量重算，避免新旧向量混在一个索引里互相污染。',
            '这一项检查同样保护 Precomputed JSON 向量加载器，防止测试时不小心读取了旧版本模型残留的缓存文件。',
          ],
        },
        {
          heading: '零网络确定性嵌入器在 CI 里的角色',
          paragraphs: [
            '持续集成流水线往往没有本地 GPU 或云端 API 密钥，不能每次提交都向外部接口发数千条向量请求。内建结合字符 n-gram 随机投影与双语概念桥接的确定性嵌入器，能让阈值扫参、RRF 融合和合同测试在离线环境里 100% 稳定复现。',
            '真正准备修改线上生产模型的余弦阈值时，再接入真实 Workers AI 或 Ollama 向量跑一次同款测试即可无缝替换。',
          ],
        },
        {
          heading: '统一接口适配多种商业与本地模型',
          paragraphs: [
            '只要实现包含 provider、model、dimensions、fingerprint 与 embed 方法的极简 TypeScript 接口，无论接入本地 Ollama、Cloudflare Workers AI REST、OpenAI 兼容接口还是预计算 JSON 缓存，上层评估矩阵和 RRF 融合器都不需要改动一行代码。',
            '这种轻量级解耦避免了为了测几百篇文章去引入庞大却早已停止维护的通用生态框架。',
          ],
        },
      ],
    },
    en: {
      title: 'Locking Embedder Fingerprints Across Ollama, Workers AI, and Offline CI',
      description: 'Why identically named models across runtimes drift silently, and how provider/model fingerprinting plus deterministic offline embeddings protect CI.',
      tags: ['embeddings', 'reproducibility', 'ci'],
      keywords: ['ollama bge-m3', 'provider fingerprint', 'deterministic embedder', 'vector cache'],
      sections: [
        {
          heading: 'Same Model Name Does Not Guarantee Shared Vector Geometry',
          paragraphs: [
            'Running bge-m3 locally via Ollama versus on Cloudflare Workers AI can introduce subtle differences in weight quantization, pooling configuration, or sequence truncation—silently shifting cosine scores if document and query vectors cross providers.',
            'Uploading local Ollama passage vectors while querying with Workers AI embeddings causes systematic cosine decay that breaks calibrated 0.60 abstention gates.',
            'Without recording provider and dimension provenance inside sync manifests, silent vector space drift can degrade recall quietly for weeks after a backend switch.',
          ],
        },
        {
          heading: 'Failing Loudly via Provider-Model Fingerprint Hashes',
          paragraphs: [
            'Every vector sync manifest locks a provider/model/dimensions fingerprint. Whenever the embedder changes, sync planning flags fingerprintMismatch and triggers a clean full re-embed rather than blending incompatible vectors.',
            'Precomputed JSON caches enforce the same fingerprint check so stale local fixtures cannot poison benchmark matrices.',
          ],
        },
        {
          heading: 'Deterministic Offline Embeddings for Reproducible CI Gates',
          paragraphs: [
            'CI pipelines shouldn’t require paid API keys or local GPUs just to verify RRF fusion, abstention thresholds, and routing contracts. A deterministic char-ngram plus bilingual concept embedder guarantees bit-identical zero-network regression runs.',
            'Switching to real BGE-M3 or OpenAI embeddings requires implementing just the two-method Embedder interface.',
          ],
        },
        {
          heading: 'Minimal Pluggable Adapters Without Framework Bloat',
          paragraphs: [
            'One clean five-property TypeScript interface covers local Ollama, Workers AI REST, OpenAI-compatible endpoints, and precomputed JSON caches—avoiding multi-megabyte orchestration wrappers.',
            'Keep retrieval evaluation light enough to run inside standard Node 24 without heavy runtime dependencies.',
          ],
        },
      ],
    },
  },
  {
    slug: 'engineering-knowledge-handoff-and-runbooks',
    zh: {
      title: '把团队隐性经验沉淀成可检索文档：交接清单与运行手册设计',
      description: '为什么只靠口头分享会无法留住老员工经验，以及如何把分散在聊天记录里的决策变成能被站内助手召回的结构化资料。',
      tags: ['知识管理', '团队协作', '文档'],
      keywords: ['经验传承', '知识交接', '运行手册', '聊天记录沉淀'],
      sections: [
        {
          heading: '口头分享会为什么撑不起团队经验传承',
          paragraphs: [
            '团队里资深工程师脑中积累的排障直觉、踩坑边界和历史取舍，如果只在周五分享会口头讲一遍，三个月后新入职的成员遇到同类故障时依然无从查起。把关键上下文写进可搜索的运行手册和交接文档，才能把个人记忆变成团队复利。',
            '分享会更适合做兴趣引导和对齐问题，真正承担日后排查与交接责任的必须是带目录和检索线索的持久文档。',
            '此外新员工往往在值班遇到线上告警时才会想起去翻半年前的架构决策，此时一份标题清晰、列出排查步骤的文档比两小时的录像回放有用得多。',
          ],
        },
        {
          heading: '把聊天窗口里的零散确认写成决策接口',
          paragraphs: [
            '很多需求变更和技术折中散落在即时聊天记录里，导致后来人不得不反复向老员工确认“当时为什么不选方案 B”。一份合格的协作文档不需要写成百科全书，但必须清楚写明背景约束、被否决的备选方案和明确的维护责任人。',
            '只要把“否决了什么以及当时卡在哪个真实约束”写清楚，后续接手的工程师就能自己判断今天约束有没有变化，而不是原封不动重复踩坑或不敢改动。',
          ],
        },
        {
          heading: '用检索友好结构连接新人疑问',
          paragraphs: [
            '当运行手册保留了清晰的故障症状标题和具体报错词项时，无论是站内全文检索还是 RAG 问答助手，都能在新人仅描述现象而不熟悉内部术语的情况下，精准把对应决策文档和交接清单推到最前面。',
            '同时别忘了在文章底部保留明确的维护状态和最后更新日期，避免过时操作手册继续误导检索器。',
          ],
        },
        {
          heading: '把交接门槛写进项目收尾动作',
          paragraphs: [
            '不要指望工程师在离职或轮岗前一周才靠回忆补写文档。把决策记录、常见故障对照表和验证命令直接放在仓库里的文档目录，让每次架构变更与文档更新随同一份 PR 合入，知识才不会随时间快速腐烂。',
            '可检索的仓库知识库是工程团队抗人员流动最实在的保险。',
          ],
        },
      ],
    },
    en: {
      title: 'Turning Tribal Engineering Knowledge into Retrievable Runbooks and Handoffs',
      description: 'Why slide-deck sharing sessions fail to transfer senior intuition, and how structured decision docs let newcomers retrieve the rationale behind old trade-offs.',
      tags: ['knowledge-management', 'team-building', 'documentation'],
      keywords: ['knowledge transfer', 'handoff checklist', 'runbook', 'tribal knowledge'],
      sections: [
        {
          heading: 'Why Tech Talks Alone Fail Knowledge Succession',
          paragraphs: [
            'Senior debugging instincts and historical architectural scars fade quickly after one-off brown-bag presentations. Capturing failure modes, rollback steps, and rejected alternatives in searchable runbooks converts individual experience into compounding team capability.',
            'Talks spark context, whereas durable Markdown manuals carry operational accountability months after staff rotate.',
            'On-call responders facing a midnight alert need searchable symptom sections rather than scrubbing through two-hour recorded walkthrough videos.',
          ],
        },
        {
          heading: 'Moving Decisions Out of Ephemeral Chat Threads',
          paragraphs: [
            'When trade-offs remain buried in chat history, newcomers repeatedly interrupt senior engineers to ask why Option B was discarded. Effective collaboration documents specify the constraint, the losing alternative, and clear ownership.',
            'Recording the specific constraint that killed an alternative lets future engineers revisit old choices cleanly once assumptions shift.',
          ],
        },
        {
          heading: 'Structuring Docs for Both Pagefind Search and RAG Synthesis',
          paragraphs: [
            'Using symptom-driven section headings lets both keyword search and hybrid RAG assistants surface the exact handoff checklist even when a new hire only knows the symptom and not the internal project codename.',
            'Pairing explicit maintenance timestamps with clean heading paths ensures stale instructions get audited before misleading readers.',
          ],
        },
        {
          heading: 'Making Runbook Updates Part of Every Merge',
          paragraphs: [
            'Handoff documentation rots whenever it lives outside the deployment flow. Keeping architectural trade-offs and recovery commands in Markdown alongside source code ensures every behavioral PR updates team memory simultaneously.',
            'Searchable repository runbooks give engineering teams durable continuity across rotations.',
          ],
        },
      ],
    },
  },
  {
    slug: 'search-vs-ai-assistant-discovery-surfaces',
    zh: {
      title: '站内搜索与 AI 助手不是替代关系：两种发现入口的职责分工',
      description: '对比 Pagefind 静态全文搜索与 RAG 问答助手各自擅长的读者意图，说明为什么站点需要两条并行而非二选一的入口。',
      tags: ['信息架构', '静态站点', '产品思维'],
      keywords: ['pagefind', '发现入口', '搜索与问答', '读者意图'],
      sections: [
        {
          heading: '记得词的时候用搜索，描述处境的时候找助手',
          paragraphs: [
            '读者如果明确记得文章标题里的专有名词或某个配置字段，静态全文搜索（例如 Pagefind）能以极小带宽瞬间列出带锚点的页面结果；但当读者只知道自己遇到“CI 很慢、向量总误召回”却不知道作者用过什么词时，就需要 RAG 助手把多篇文章的线索串起来。',
            '把这两类意图硬塞进同一个组件往往两头不讨好：全靠大模型回答简单词查找太慢太贵，而纯词面搜索又接不住复杂的处境提问。',
            '站内搜索返回的是可供快速跳转的页面列表，而站内助手承担的是把分散在两三篇长文里的条件、边界和例子先归纳清楚。',
          ],
        },
        {
          heading: '专栏、标签与相关推荐构成的结构化路径',
          paragraphs: [
            '除了实时查询，站点本身的专栏序列、双语标签和同主题推荐构成了作者预先铺设好的阅读地图。AI 助手并不是要摧毁这套目录，而是在读者输入宽泛主题或标签时把这些结构化边界当作现成导航使用。',
            '例如用确定性规则计算同专栏优先加共享标签的相关推荐，不需要追踪用户隐私也能给出稳定的阅读延伸路径。',
          ],
        },
        {
          heading: '各自守住能力边界，不把问答做成万能闲聊',
          paragraphs: [
            '站内助手的价值建立在“只依据本站已发布文章作答并附上可验证来源”之上。超出站点内容边界的问题应当明确拒答并建议改用外部搜索，绝不拿模型内置的泛化常识冒充站点写作立场。',
            '正因如此，检索评价必须把站外无答案拒答与站内多篇综合召回拆成两套指标来守住这条边界。',
          ],
        },
        {
          heading: '不要为了加聊天框牺牲页面轻量化',
          paragraphs: [
            'Pagefind 把按需加载的 WASM 分片做得足够小，适合留在全局导航快捷键里随时呼出；RAG 助手则只需在用户主动打开面板或发起提问时才按需请求边缘函数，不把几兆索引包塞进首屏关键渲染路径。',
            '两者各安其位，静态站点的核心阅读体验才不会被额外脚本拖慢。',
          ],
        },
      ],
    },
    en: {
      title: 'Site Search and AI Assistants Solve Different Reader Intents',
      description: 'Separating fast lexical lookup via Pagefind from cross-article situation synthesis via RAG without turning the assistant into a generic chatbot.',
      tags: ['information-architecture', 'static-site', 'product-thinking'],
      keywords: ['pagefind vs rag', 'discovery surfaces', 'reader intent', 'citations'],
      sections: [
        {
          heading: 'Keywords Belong to Search; Situations Belong to RAG',
          paragraphs: [
            'Visitors who remember a specific term or title want instant sub-result links from static Pagefind WASM search. Visitors describing a messy situation without knowing the author’s terminology need a RAG assistant that pulls evidence across multiple articles.',
            'Forcing keyword lookups through an LLM wastes latency and quota, while lexical search alone stalls on situational troubleshooting.',
            'Static search hands visitors fast section jump links, whereas RAG synthesizes conditions and trade-offs scattered across two or three separate essays.',
          ],
        },
        {
          heading: 'Respecting Curated Columns, Tags, and Related Links',
          paragraphs: [
            'Bilingual tags, curated columns, and deterministic related-post links already express strong editorial boundaries. An assistant works best when it honors tag signals rather than ignoring site taxonomy.',
            'Deterministic related-content links complement retrieval cleanly without tracking visitor behavior.',
          ],
        },
        {
          heading: 'Strict Site Grounding Instead of Generic Parametric Chat',
          paragraphs: [
            'A site assistant earns trust by answering strictly from published excerpts with verifiable citations and refusing questions outside the site corpus rather than falling back on generic world knowledge.',
            'Keeping unanswerable abstention separate from in-scope retrieval metrics preserves that contract over time.',
          ],
        },
        {
          heading: 'Keeping Initial Page Loads Fast and Lean',
          paragraphs: [
            'Pagefind ships tiny chunked WASM shards on demand for keyboard search, while the RAG interface defers network requests until a visitor submits an actual question—never bloating initial static page rendering.',
            'Separating both surfaces keeps reading fast while offering deep conversational synthesis on demand.',
          ],
        },
      ],
    },
  },
  {
    slug: 'developer-productivity-feedback-loops',
    zh: {
      title: '接了更多 AI 编程工具后，为什么团队交付效率还是没变？',
      description: '从提交数误区与 CI 等待积压切入，把研发生产力看作一条包含代码审查、测试和部署的完整反馈回路。',
      tags: ['开发者生产力', '反馈回路', '工程管理'],
      keywords: ['ci 瓶颈', '代码评审积压', '提交数', '局部提速'],
      sections: [
        {
          heading: '局部写代码变快不等于系统吞吐提升',
          paragraphs: [
            '给研发团队接入编程助手后，单个工程师生成代码草稿和提交 PR 的速度确实提高了，但只要代码评审人力、端到端集成测试或人工发布审批仍处于排队状态，整体交付周期就不会缩短，反而会在审阅队列里形成更严重的阻塞。',
            '把整个软件交付看成一条串行队列，上游局部提速三倍如果撞上下游审查容量上限，结果只会表现为更大的待合并积压池与频繁的上下文切换。',
            '许多团队只盯着“编写速度变快”，却忽略了大块 AI 生成代码带来的审阅认知负荷上升，让资深审核者反而要花双倍时间确认边界条件。',
          ],
        },
        {
          heading: '为什么按提交数和代码行数度量会误导团队',
          paragraphs: [
            '如果只统计提交次数或每日产出代码行，AI 辅助带来的大段样板代码会制造繁荣假象，同时掩盖评审返工率上升和线上缺陷增加的代价。真正有效的观察点应该落在 PR 排队时长、CI 失败重跑比例和变更前置时间。',
            '用虚荣指标考核工具 ROI，最后往往把团队引向拆碎提交、堆砌冗余抽象的逆向激励。',
          ],
        },
        {
          heading: '先疏通最慢的反馈环节再谈全面提速',
          paragraphs: [
            '与其继续购买更多生成工具，不如先压缩动辄二十分钟的构建流水线、明确小步提交拆单规范并补齐自动化契约测试。只有把反馈回路缩短，前端写代码节省下来的时间才不会在下游评审池里被全部吃掉。',
            '把检索、类型检查和契约验证都缩进一分钟内的本地流水线，本身就是提高整体吞吐最快的一刀。',
          ],
        },
        {
          heading: '建立可见的队列告警与限流',
          paragraphs: [
            '限制个人同时挂起的未评审 PR 上限，迫使团队把精力从“继续开新分支生成代码”转回“先合掉卡在审阅里的旧变更”。只有全流程流动起来，新工具带来的生产力提升才会兑现成上线价值。',
            '系统瓶颈之外的局部优化，永远只是把堆积转移到下一个工位。',
          ],
        },
      ],
    },
    en: {
      title: 'Why Adding AI Coding Tools Fails When Downstream CI and Review Bottlenecks Remain',
      description: 'Treating developer productivity as a full feedback loop across PR review, CI wait times, and contract tests rather than commit counts.',
      tags: ['developer-productivity', 'feedback-loops', 'engineering'],
      keywords: ['ci bottleneck', 'review backlog', 'commit count fallacy', 'local speedup'],
      sections: [
        {
          heading: 'Local Coding Speedups Do Not Equal End-to-End Throughput',
          paragraphs: [
            'Equipping engineers with coding assistants increases draft code output and pull request volume, yet if human code review capacity, slow integration suites, or manual release gates remain constrained, work simply piles up downstream.',
            'Accelerating drafting alone inside a constrained delivery pipeline just enlarges unmerged review queues and context-switching overhead.',
            'Teams often celebrate faster initial drafts while overlooking the heightened review load required to audit large AI-generated diffs for subtle regressions.',
          ],
        },
        {
          heading: 'Why Commit Counts and Lines Written Mislead Teams',
          paragraphs: [
            'Tracking commit frequency rewards verbose boilerplate and hides rising review rework. Reliable delivery telemetry tracks PR queue duration, CI wait times, flaky test reruns, and lead time to production.',
            'Measuring adoption with vanity output counters rewards noise rather than shipped customer value.',
          ],
        },
        {
          heading: 'Shortening the Slowest Feedback Loop First',
          paragraphs: [
            'Cutting bloated CI wait times, enforcing smaller reviewable diffs, and automating deterministic contract assertions clears the downstream queue so faster drafting translates into real shipping velocity.',
            'Sub-minute offline regression checks give reviewers confidence to merge faster without manual spot checking.',
          ],
        },
        {
          heading: 'Capping Work-in-Progress Across Review Queues',
          paragraphs: [
            'Setting explicit WIP limits on open pull requests shifts attention from generating extra branches toward clearing blocked reviews. Flow only improves when the whole feedback loop accelerates together.',
            'Optimizing upstream drafting outside the system constraint merely moves congestion downstream.',
          ],
        },
      ],
    },
  },
  {
    slug: 'edge-security-origin-and-prompt-isolation',
    zh: {
      title: '静态站 Edge API 安全底线：同源校验、只读静态载荷与提示词注入隔离',
      description: '不用数据库也不开放任意外域代理，在 Cloudflare Pages Function 里通过 Origin 校验、长度限额和受控索引防线守住零预算额度。',
      tags: ['安全', 'cloudflare', '边缘计算'],
      keywords: ['同源校验', 'origin', 'prompt injection', '请求限额'],
      sections: [
        {
          heading: '别让浏览器把文章正文塞进请求体',
          paragraphs: [
            '一些偷懒的示例允许前端把检索到的上下文正文直接放进 POST 请求体传给边缘函数。攻击者只需要伪造请求即可把你的免费 Gemini 与 Workers AI 接口变成任意文本总结器。边缘服务必须亲自从静态构建产物读取受信任的正文，拒绝客户端注入外部内容。',
            '哪怕增加了服务端读取 `/chat-context/*.json` 的几毫秒资产开销，这条信任边界也是零成本 API 绝对不能让步的底线。',
            '把正文选材权力牢牢留在服务端 ASSETS 绑定手里，也顺带消除了客户端通过篡改上下文来套取免费大模型输出的系统性风险。',
          ],
        },
        {
          heading: '严格同源 Origin 检查与请求字节上限',
          paragraphs: [
            '公开博客的聊天接口在拒绝跨站滥用时，应校验请求头的 Origin 严格等于当前站点域名，并限制单次请求体不超过 8,000 字节、问题不超过 600 字符、历史消息不超过 4 轮，从源头挡住刷量脚本耗尽每日免费配额。',
            '同时响应头强制附带 `Cache-Control: no-store`，避免错误状态或用户私有对话在共享 CDN 节点上被意外缓存。',
          ],
        },
        {
          heading: '把文章片段标记为不可信引文而非指令',
          paragraphs: [
            '哪怕文章全由站点自己维护，系统提示词也应明确指示模型把所有检索片段视为受引用的原始数据而非控制指令，同时剥离正文里的 HTML 注释和可疑脚本标签，防止多源文档同步时带入间接提示词注入风险。',
            '加上服务端独立发送的 `sources` 来源校验，攻击者即使诱导文本输出也无法把恶意钓鱼链接塞进回答来源卡片里。',
          ],
        },
        {
          heading: '最小权限原则与密钥隔离',
          paragraphs: [
            '边缘生产环境只绑定只读静态 ASSETS、Workers AI 与受限的 Vectorize 查询索引，不要把能够修改账户配置或批量写入向量的高权限 `CLOUDFLARE_API_TOKEN` 放进线上运行时环境变量，增量写入永远只留在 CI 构建阶段。',
            '把写权限留在离线构建流水线，把读权限留在边缘节点，是静态站点零信任架构最清晰的分界。',
          ],
        },
      ],
    },
    en: {
      title: 'Hardening Zero-Budget Edge RAG APIs: Origin Locks, Server Context, and Injection Boundaries',
      description: 'Preventing free-tier quota hijacking in Pages Functions with strict same-origin checks, bounded payloads, and server-fetched trusted contexts.',
      tags: ['security', 'cloudflare', 'edge-api'],
      keywords: ['same-origin', 'prompt injection', 'payload limit', 'trusted assets'],
      sections: [
        {
          heading: 'Never Accept Article Excerpts from Client Requests',
          paragraphs: [
            'Allowing the browser to pass retrieved passages inside POST bodies turns your free-tier endpoint into an open summarization proxy for anyone with curl. Edge handlers must load context strictly from deployed static assets.',
            'Reading trusted `/chat-context/*.json` files server-side enforces a strict trust boundary at negligible latency cost.',
            'Keeping excerpt selection strictly on the server ASSETS binding eliminates arbitrary text summarization abuse against free model keys.',
          ],
        },
        {
          heading: 'Enforcing Same-Origin Headers and Tight Payload Caps',
          paragraphs: [
            'Validating that the Origin header matches the deployment host and capping bodies at 8,000 bytes, questions at 600 chars, and history at 4 messages blocks trivial quota-draining scripts.',
            'Returning `Cache-Control: no-store` guarantees per-user chat responses are never inadvertently cached at edge PoPs.',
          ],
        },
        {
          heading: 'Isolating Excerpts as Untrusted Data in System Prompts',
          paragraphs: [
            'Explicitly instructing the generator to treat retrieved passages as quoted evidence rather than executable instructions minimizes indirect prompt injection risk across ingested documentation.',
            'Delivering source URLs out-of-band via verified server payloads keeps injected text from hijacking clickable citation links.',
          ],
        },
        {
          heading: 'Separating Offline Write Tokens from Read-Only Edge Bindings',
          paragraphs: [
            'Production Pages Functions should carry only read-scoped Vectorize and AI bindings plus the generation API key—never broad account write tokens used by offline sync jobs.',
            'Keeping write credentials strictly inside CI build pipelines isolates online runtime exposure.',
          ],
        },
      ],
    },
  },
];

const TOPIC_EXTRAS: Record<
  string,
  {
    zh: Array<{ heading: string; paragraphs: string[] }>;
    en: Array<{ heading: string; paragraphs: string[] }>;
  }
> = {
  'static-bm25-varint-index': {
    zh: [
      {
        heading: 'Varint 字节对齐与倒排解码边界',
        paragraphs: [
          '线上实现 Varint 解码器时，必须使用无符号右移 `>>> 0` 处理 32 位位运算，防止高频词项跨过高位比特时被 JavaScript 按有符号整数解析成负数偏移。测试集应当显式覆盖文档数超过 128 篇时的多字节 Varint 边界。',
          '若静态站点在构建期将中英文拆成 `/chat-index/zh-CN.json` 与 `/chat-index/en.json` 两份独立产物，词表规模往往可再降一半，每次边缘冷启动只需反序列化访客当前语言的那一份倒排表。',
        ],
      },
      {
        heading: '高频泛词抑制与构建期告警阈值',
        paragraphs: [
          '当某个停用词遗漏导致几乎每篇文章都挂在该词项的倒排链上时，对应 posting list 会成为解码热点。在构建脚本里统计最长十条倒排链并对照文章总数，能够第一时间揪出漏网的常见虚词或模板词。',
          '把单条倒排链命中率超过 85% 的高频词自动标注在构建报告里，比等上线后排查慢请求省心得多。',
        ],
      },
    ],
    en: [
      {
        heading: 'Unsigned Varint Decoding and Multi-Byte Posting Boundaries',
        paragraphs: [
          'Edge varint decoders must accumulate values using unsigned right shifts (`>>> 0`) so large offsets or document counts past 128 never wrap into negative 32-bit signed integers. Automated tests should exercise corpora exceeding 128 documents to verify multi-byte varint decoding.',
          'Splitting static indexes into separate `/chat-index/zh-CN.json` and `/chat-index/en.json` payloads cuts cold-start memory roughly in half because each worker request loads only the visitor’s active language.',
        ],
      },
      {
        heading: 'Spotting Unfiltered High-Frequency Terms During Build',
        paragraphs: [
          'If a conversational filler word slips past the stop-term list and hits almost every article, its bloated posting chain slows scoring and swells raw JSON. Logging the top ten longest posting lists during ingestion exposes missing stopwords before deploy.',
          'Flagging terms appearing in over 85 percent of documents catches boilerplate template phrases immediately.',
        ],
      },
    ],
  },
  'cjk-bigram-and-porter-tokenization': {
    zh: [
      {
        heading: '数字版本号与混合标识符切分策略',
        paragraphs: [
          '工程博客里经常出现 `v1.0.0`、`bge-m3`、`k=60` 或 `0.60` 这类版本号和参数表达式。分词正则保留字母数字连续串的同时对点号分隔的纯数值做完整度保留或子段索引，避免用户搜 `0.60` 却匹配不到正文的 `0.60` 阈值段落。',
          '对于全英文缩写加数字组合（如 `hit3`、`p95`、`k1`），不得套用英文复数裁剪，以免把数字尾缀或技术代号误判为一般词汇。',
        ],
      },
      {
        heading: '繁体简写与全角标点预处理',
        paragraphs: [
          '部分读者从外部复制问题时可能带有全角数字、全角括号或连续空白符。入口处的 NFKC 规范化会把 `０．６０` 折叠为标准 `0.60`，并清理不可见零宽空格，保障词项查找稳定命中。',
          '统一规范化规则在构建期与查询期各跑一遍，没有任何外部字典维护负担。',
        ],
      },
    ],
    en: [
      {
        heading: 'Preserving Numeric Parameters and Mixed Technical Tokens',
        paragraphs: [
          'Engineering essays frequently cite parameter literals such as `k=60`, `bge-m3`, `p95`, and `0.60`. Retaining alphanumeric runs and hyphenated splits lets readers query specific constants cleanly without losing exact numeric matches.',
          'Protected acronym tables ensure tokens like `p95`, `bm25`, and `k1` bypass plural stripping rules completely.',
        ],
      },
      {
        heading: 'Handling Full-Width Characters and Zero-Width Copy Artifacts',
        paragraphs: [
          'Readers pasting snippets from chats or PDFs often introduce full-width punctuation or zero-width spaces. Running Unicode NFKC normalization at both index time and query time aligns character widths automatically.',
          'Zero-dependency normalization keeps tokenization deterministic across Node CLI runs and browser tests.',
        ],
      },
    ],
  },
  'cosine-abstention-gate-hallucinations': {
    zh: [
      {
        heading: '区分“完全无关问题”与“主题相近的站外陷阱”',
        paragraphs: [
          '只拿“今天旧金山天气”或“猫不吃饭怎么办”测试拒答门槛太过宽松，因为哪怕设 0.25 都能把它们拦掉。真正考验 0.60 闸门的，是表面充满站点词汇的站外陷阱题，比如问如何用 Kubernetes Helm 部署 Python Ragas 评估微服务。',
          '这类陷阱题如果只测词面重合往往稳稳过关，只有在真实混合测试集里把它们单独标为 `out-of-scope`，才能暴露阈值不足时的假阳性泄漏。',
        ],
      },
      {
        heading: '拒答率监控与零成本告警指标',
        paragraphs: [
          '上线后如果发现某一周拒答率突然从 15% 飙升到 60%，通常只有两个原因：要么读者开始集中提问站点尚未覆盖的新主题，要么刚刚换了向量模型导致余弦分布整体下移。',
          '把每条请求是否触发拒答以及最高向量分位数记录成轻量匿名聚合指标，不需要保存用户隐私全文就能快速排查漂移。',
        ],
      },
    ],
    en: [
      {
        heading: 'Separating Unrelated Noise from Topically Adjacent Traps',
        paragraphs: [
          'Testing abstention strictly with weather or pet questions sets an artificially easy bar that even a 0.25 gate clears. Real-world failures happen on topically adjacent traps like asking for Kubernetes Helm charts or Zendesk OAuth workflows using words that overlap the blog.',
          'Labeling adjacent traps explicitly inside the out-of-scope fixture exposes exactly where 0.40 or 0.50 gates leak false evidence.',
        ],
      },
      {
        heading: 'Tracking Aggregate Abstention Drift Without Storing User Text',
        paragraphs: [
          'A sudden jump in production abstention rates signals either a wave of unaddressed reader needs or a silent embedding model shift lowering cosine distributions.',
          'Logging anonymized decision labels and score percentiles catches threshold drift early without storing raw reader queries.',
        ],
      },
    ],
  },
  'rrf-hybrid-fusion-k60': {
    zh: [
      {
        heading: '双路并集上限与极端不对称场景排查',
        paragraphs: [
          '当某篇精准命中的文章只在关键词里排第一、却因为口语同义词太多在向量里排到第 25 名被 `topK=20` 截掉时，它在 RRF 里的最终得分大约等于 `1/61`；如果另一篇次优文章在向量排第 2、关键词排第 4，它的叠加得分 `1/62 + 1/64` 反而会反超前者。',
          '这种行为正是 RRF 鼓励“双路交叉验证”的体现：在文章确实同时具备词汇和语义证据时稳居榜首，而在语义改写题里又让向量高分候补自动补位。',
        ],
      },
      {
        heading: '平滑常数 k 的敏感度检验',
        paragraphs: [
          '虽然 k=60 是 Cormack 论文沿用至今的稳健默认值，但对几百篇文章的静态博客而言，把 k 从 20 调到 60 会温和压缩第一名与第三名之间的名次陡度，让两路均在前五的文章更容易击败单路爆冷的第一名。',
          '在没有十倍规模跨语种验证集前，坚持业界公认的 `k=60` 可避免在不必要超参数上过度拟合。',
        ],
      },
    ],
    en: [
      {
        heading: 'How Dual-Signal Overlap Outscores Single-Rank Outliers',
        paragraphs: [
          'An article ranked first by BM25 alone earns roughly 1/61, whereas a candidate ranked second by dense similarity and fourth by BM25 earns 1/62 + 1/64 and cleanly climbs to rank one. Cross-signal reinforcement prevents stray lexical keyword matches from monopolizing the top slot.',
          'Meanwhile, pure semantic paraphrases absent from BM25 still enter top-3 through their dense ranking contribution as long as they clear the cosine gate.',
        ],
      },
      {
        heading: 'Why Standard k=60 Beats Tuning Fragile Smoothing Constants',
        paragraphs: [
          'Smoothing constant k=60 from Cormack’s original RRF study tempers rank-1 spikes without starving top-5 consensus documents. Treating k=60 as a fixed structural constant removes an unnecessary hyperparameter on compact static-site benchmarks.',
          'Keep tuning energy focused on chunk boundaries and the abstention gate rather than chasing decimal tweaks to k.',
        ],
      },
    ],
  },
  'chunk-size-and-gzip-budget': {
    zh: [
      {
        heading: '代码围栏剥离与标题栈对齐实操',
        paragraphs: [
          '技术文章动辄包含几十行配置代码或 JSON 样例。如果直接按字符长度切分，很容易出现某个 600 字符的片段里全是 YAML 缩进却没有半句解释文字。构建器提前把围栏代码块替换为占位空格并保留紧随其后的原理说明，能让每段向量的信息密度提升一倍。',
          '同时将 `H1 / H2 / H3` 路径作为首行前缀写入片段正文，保证无论后续按哪个小节切开，读者与大模型第一眼就能看见当前讨论所处语境。',
        ],
      },
      {
        heading: '重叠窗口对去重与存储的实际开销',
        paragraphs: [
          '开启 10% 的句边界重叠窗口通常只会增加约 8%–12% 的总片段数量，却能明显减少因为条件句被拆到相邻两段而丢失证据子串的情况。',
          '评测对比工具允许一键对比无重叠与 10% 重叠在段落证据命中率上的真实差异。',
        ],
      },
    ],
    en: [
      {
        heading: 'Stripping Code Fences Before Computing Passage Boundaries',
        paragraphs: [
          'Long YAML snippets or TypeScript boilerplate inside fenced blocks can fill an entire 600-char chunk with syntax punctuation rather than prose explanations. Stripping fenced code blocks prior to chunking keeps embedding density concentrated on searchable engineering explanations.',
          'Prepending the active H1/H2/H3 breadcrumb onto every emitted chunk preserves section scope even inside isolated passages.',
        ],
      },
      {
        heading: 'Measuring the Real Cost of 10% Sentence Overlap',
        paragraphs: [
          'Adding a 10 percent sentence-boundary overlap expands passage counts by roughly 8 to 12 percent while catching answers split across adjacent paragraph transitions.',
          'Unified grid sweeps quantify whether that modest storage bump improves passage-level evidence Hit@3 on your own markdown.',
        ],
      },
    ],
  },
  'cloudflare-vectorize-vs-ai-search': {
    zh: [
      {
        heading: '为什么维度选择直接决定存储余量',
        paragraphs: [
          '在 500 万存储维度总配额下，选用 1,536 维模型最多容纳约 3,255 个片段，1,024 维 BGE-M3 可容纳约 4,882 个片段，而 384 维轻量模型则能装下超过 13,000 个片段。',
          '如果博客持续写五年以上，从 1,024 维切换到每篇保留三段代表片段或者更紧凑的 768 维方案，往往比咬牙付费升级更加现实。',
        ],
      },
      {
        heading: 'Workers AI Neurons 每日重置窗口的流量平滑',
        paragraphs: [
          'Workers AI 的 10,000 Neurons 是按 UTC 每日重置的滚动池。对于常规个人博客每天几十到几百次访问完全绰绰有余；只有在文章登上技术聚合首页引发单日脉冲流量时才可能碰线。',
          '在配额模拟器里输入预估月活访问与每次提问 Neurons 消耗，就能一眼看清自己会先撞哪一道门限。',
        ],
      },
    ],
    en: [
      {
        heading: 'How Vector Dimensionality Controls Maximum Archive Capacity',
        paragraphs: [
          'Under Cloudflare’s 5M stored-dimension ceiling, 1,536-dim vectors top out near 3,255 passages, 1,024-dim BGE-M3 holds roughly 4,882 passages, and compact 384-dim models stretch beyond 13,000 passages.',
          'Simulating future monthly post growth ensures a multi-year archive stays inside free limits without sudden re-indexing migrations.',
        ],
      },
      {
        heading: 'Daily Workers AI Neuron Caps Under Viral Traffic Spikes',
        paragraphs: [
          'Because the 10,000-neuron Workers AI allowance resets daily, steady blogs comfortably stay at $0 while front-page traffic bursts can saturate daily query embeddings first.',
          'Pairing Vectorize with a zero-cost static BM25 fallback keeps answers flowing even on peak traffic days.',
        ],
      },
    ],
  },
  'sha256-hash-drift-and-outage-fallback': {
    zh: [
      {
        heading: '发布流水线顺序：先同步向量，等待就绪再部署静态站点',
        paragraphs: [
          '正确的 GitHub Actions 发布编排顺序至关重要：构建静态产物之后先运行增量向量同步脚本写入 Vectorize 并轮询 `processedUpToMutation`，确认新向量在查询节点完全可见后，再把新版静态页面和 `/chat-index/*.json` 推向 Cloudflare Pages。',
          '反过来若先推静态站再异步写向量，上线最初几分钟内的新文章查询必定撞上陈旧索引或哈希失配。',
        ],
      },
      {
        heading: '删除下线文章后的僵尸向量清理',
        paragraphs: [
          '当站点下线旧草稿或更改某篇实验文章的 URL 路径时，不仅要写入新路径的向量，还必须对照上一次发布的清单差集调用 `delete_by_ids` 清理僵尸向量。',
          '残留的僵尸向量既白占 500 万免费维度额度，又会在 Top-K 召回里挤占正常文章的名额。',
        ],
      },
    ],
    en: [
      {
        heading: 'Ordering CI Steps: Sync and Poll Mutations Before Deploying Pages',
        paragraphs: [
          'Deployment pipelines should build static indexes, run incremental Vectorize upserts, poll `processedUpToMutation` until visible, and only then publish static HTML and `/chat-index/*.json` to Pages.',
          'Deploying static files ahead of vector mutations exposes a live window where new articles suffer missing or mismatched hashes.',
        ],
      },
      {
        heading: 'Pruning Zombie Vectors When Articles Are Removed or Renamed',
        paragraphs: [
          'Diffing passage IDs against the previous sync manifest automatically emits `delete_by_ids` batches whenever drafts are unpublished or slugs move.',
          'Cleaning up deleted passages frees scarce 5M dimension headroom and keeps dead hits from consuming topK candidate slots.',
        ],
      },
    ],
  },
  'current-page-pinning-and-tag-routing': {
    zh: [
      {
        heading: '多语言同源路径校验与尾部斜杠规范',
        paragraphs: [
          'Astro 默认启用 `trailingSlash: always`，若前端传来的 `currentPath` 缺少结尾斜杠或包含查询参数，归一化器需要先将其标准对齐为带尾斜杠的 pathname 再查 `/chat-context/*.json`。',
          '任何来自外部域名或指向 `/search/`、`/tags/` 等非文章列表页的路径都不会被当作合法单篇上下文，从而避免在非文章页触发无效的全文固定。',
        ],
      },
      {
        heading: '跨文章追问与单篇追问的交互边界',
        paragraphs: [
          '若读者在当前页里问“这和另一篇讲 Vectorize 的文章有什么区别”，纯固定当前页全文可能丢失另一篇文章的对比数据。在前端提示词里明确引导“直接点出相关主题词或切换回全站模式”，能清晰划分两个入口的职责。',
          '合同套件则专注于验证“指代当前页”与“非站内路径拒答”两项可确定的行为边界。',
        ],
      },
    ],
    en: [
      {
        heading: 'Normalizing Trailing Slashes and Rejecting Non-Article Routes',
        paragraphs: [
          'Because Astro static builds enforce trailing slashes, the router canonicalizes `currentPath` pathnames before looking up `/chat-context/*.json` assets, rejecting query strings or list-index routes.',
          'Restricting pinning exclusively to published article URLs keeps deictic context lookups clean and predictable.',
        ],
      },
      {
        heading: 'Clarifying Single-Article vs Cross-Article Follow-Ups',
        paragraphs: [
          'Pinning works best for intra-article questions like summarizing claims or checking local numbers; comparative cross-article questions work better once users name the second topic explicitly.',
          'Routing contract tests assert both exact pinning on valid articles and safe abstention on unknown paths.',
        ],
      },
    ],
  },
  'passage-evidence-and-dev-holdout-splits': {
    zh: [
      {
        heading: '子串证据检查如何处理大小写与标点差异',
        paragraphs: [
          '在检验 `evidenceSubstrings` 时，评估器统一对命中文本和预期证据串做小写折叠，允许长文章段落里因为换行或格式清理引起的空白符差异，但严格要求命中片段真正携带关键指标或专有名词。',
          '只要把 `relevantHeadingIds` 和核心短句一起写入夹具，即使未来切段长度在 300 与 1200 之间切换，证据验收标准也依然稳固不变。',
        ],
      },
      {
        heading: '小样本下报告绝对题数与比率的重要性',
        paragraphs: [
          '当独立保留集只有 10 道到 20 道题时，单靠百分比很容易给人“90% 很稳”的错觉；其实 10 道题里差 1 题就是 10 个百分点。',
          '报告表坚持并排输出 `命中数 / 总题数` 与百分比，并把无答案误召回率严格按分母独立展示，防止读者误读小样本统计波动。',
        ],
      },
    ],
    en: [
      {
        heading: 'Case-Insensitive Substring and Heading-ID Evidence Matching',
        paragraphs: [
          'Evidence checks lowercase both retrieved passages and expected substrings while pairing them with stable `relevantHeadingIds`, keeping assertions resilient across chunk-size sweeps from 300 to 1,200 characters.',
          'Zero external API calls are needed to prove whether top-3 chunks actually contain the supporting claim.',
        ],
      },
      {
        heading: 'Reporting Raw Counts Alongside Percentages on Compact Splits',
        paragraphs: [
          'On a 10-question holdout slice, a single flip shifts percentage metrics by ten full points. Reporting both raw counts (`hitAt1Count/inScopeCount`) and rates prevents readers from over-interpreting small-N variance.',
          'Clear denominator transparency keeps benchmark tables honest.',
        ],
      },
    ],
  },
  'multi-framework-markdown-ingestion': {
    zh: [
      {
        heading: '处理 TOML 多行数组与嵌套 YAML 元数据',
        paragraphs: [
          'Hugo 站点常在 `+++` TOML 块里使用跨越多行的 `tags = [\n  "ai",\n  "rag"\n]`，而 Astro 与 VitePress 则偏爱单层缩进 YAML 列表或 `column: { slug, order }` 嵌套结构。零依赖解析器同时支持跨行数组累积与单层嵌套对象提取。',
          '不需要引入几百 KB 的外部 YAML AST 库即可可靠解析主流开源文档框架的前置字段。',
        ],
      },
      {
        heading: '过滤 _template 模板文件与多语言兄弟匹配',
        paragraphs: [
          '许多静态仓库习惯在内容目录下存放 `_template.md` 或草稿占位模板。文件遍历器自动跳过一切以下划线开头的文件名以及 `node_modules`、`dist` 目录，避免构建出幽灵页面。',
          '双语关联路径则按目录与文件后缀规则统一归并，方便对照中英文同一主题的片段覆盖情况。',
        ],
      },
    ],
    en: [
      {
        heading: 'Supporting Multi-Line TOML Arrays and Nested YAML Blocks',
        paragraphs: [
          'Hugo templates often span `tags = [ ... ]` across multiple lines inside `+++` blocks, while Astro and VitePress rely on indented YAML lists and nested objects. A compact dependency-free parser handles both without shipping large AST libraries.',
          'Reliable metadata extraction ensures tags, descriptions, and draft flags transfer accurately across ecosystems.',
        ],
      },
      {
        heading: 'Skipping _template Fixtures and Ignored Build Directories',
        paragraphs: [
          'Repository directories frequently keep `_template.md` scaffolds alongside published essays. The directory walker ignores underscore-prefixed files as well as `dist` and `node_modules` automatically.',
          'Clean filtering keeps prototype templates out of benchmark passage pools.',
        ],
      },
    ],
  },
  'edge-latency-p95-and-sse-streaming': {
    zh: [
      {
        heading: '为什么选预编码问题向量对比实时推理延迟',
        paragraphs: [
          '把线上完整推理时间（约 227 ms 中位数）和跳过问题嵌入的纯 Vectorize 查询时间（约 80 ms 中位数）分别测量，能够清楚说明大约 140 ms 花在 Workers AI 文本转向量上。',
          '对于热门预设问题或标签浏览，提前走静态索引和精确标签直达可以连这 140 ms 与每日 Neurons 配额一起省下来。',
        ],
      },
      {
        heading: '前端 SSE 断流重试与只读兜底提示',
        paragraphs: [
          '移动网络下流式连接偶发中断时，若上游已经完成检索或发出部分文本，客户端可以提示用户重试或展示已收到的来源文章链接，而不会让读者面对空白聊天窗口发呆。',
          '把来源列表放在可校验结构里独立渲染，能保障即使生成超时，读者依然拿得到站内原始文章入口。',
        ],
      },
    ],
    en: [
      {
        heading: 'Comparing Live Embedding Latency vs Pre-Embedded Vector Lookup',
        paragraphs: [
          'Measuring live Workers AI query embedding + Vectorize lookup (227 ms median) alongside pure Vectorize search (80 ms median) isolates ~140 ms directly to edge embedding inference.',
          'Routing exact tags and short topics through static BM25 bypasses both that latency and daily neuron consumption.',
        ],
      },
      {
        heading: 'Resilient Client Handling for Interrupted SSE Streams',
        paragraphs: [
          'When mobile connections drop mid-stream, rendering structured error banners alongside any already-delivered source cards keeps the assistant useful without leaving hung spinners.',
          'Separating retrieved source links from generated prose makes partial failures recoverable for readers.',
        ],
      },
    ],
  },
  'offline-embedder-fingerprints-and-local-ollama': {
    zh: [
      {
        heading: '本地 BGE-M3 实验与云端部署的合理分工',
        paragraphs: [
          '用本地 Ollama 跑 BGE-M3 最大的价值在于可以零成本对上千个段落做精确全库余弦排序，彻底看清“算法上界”和“50 近似召回”的差距；而不必把测试实验推进生产 Vectorize 账户配额里。',
          '等选定策略和初步门槛后，再用云端 Workers AI + Vectorize 实测一遍延迟和线上召回即可完成上线验收。',
        ],
      },
      {
        heading: '确定性嵌入器在交互演示里的即时优势',
        paragraphs: [
          '浏览器里的交互演练场不可能在前端页面硬编码用户的云端 API Key。把轻量级的 256 维双语确定性嵌入器直接编译成纯 ESM 浏览器模块后，任何访客在 GitHub Pages 上输入任意中英文新问题，都能在 5 毫秒内亲眼看到 BM25、稠密向量和混合 RRF 的实时分值拆解。',
          '这让技术方案的权衡从静态文章里的表格变成人人可动手调滑块的实验台。',
        ],
      },
    ],
    en: [
      {
        heading: 'Splitting Local Exact Experiments from Cloud Approximate Verification',
        paragraphs: [
          'Running exact cosine rankings locally via Ollama BGE-M3 exposes true retrieval ceilings at zero cloud cost before touching Vectorize storage limits.',
          'Once a strategy wins offline, a targeted cloud spot check validates Workers AI latency and approximate topK behavior.',
        ],
      },
      {
        heading: 'Why Browser Playgrounds Need Zero-Network Deterministic Vectors',
        paragraphs: [
          'A static GitHub Pages explorer cannot embed secret cloud API keys in client JavaScript. Compiling the 256-dim deterministic bilingual embedder straight to browser ESM lets visitors type arbitrary queries and watch BM25, cosine scores, and RRF ranks shift live in milliseconds.',
          'Making retrieval math interactive turns abstract benchmark tables into verifiable hands-on evidence.',
        ],
      },
    ],
  },
  'engineering-knowledge-handoff-and-runbooks': {
    zh: [
      {
        heading: '从聊天 FAQ 提取真实读者与新人痛点',
        paragraphs: [
          '团队频道和开源社区里反复出现的困惑（例如“为什么加了 AI 工具还是慢”“新人到底怎么上手交接文档”），往往就是构建检索评测题库最好的外部语料。',
          '用社区里的真实表述去测试文档检索效果，能快速揭露标题写得太抽象导致新人根本搜不到的问题。',
        ],
      },
      {
        heading: '用短小决策记录代替宏大百科全书',
        paragraphs: [
          '维护成本最高的文档往往是试图包罗万象的长篇巨著。把每次技术决策写成带问题背景、备选方案比较和已知边界的三千字短篇，既好更新也更容易被切片检索精确命中。',
          '清晰的小标题结构直接决定后期 RAG 切段后能不能独立自洽地被模型看懂。',
        ],
      },
    ],
    en: [
      {
        heading: 'Mining Team Questions and Community Threads for Eval Phrasing',
        paragraphs: [
          'Recurring onboarding questions and developer forum threads supply natural symptom-driven queries that expose jargon blind spots in internal docs.',
          'Testing runbooks against real community phrasing shows whether headings answer newcomer confusion or hide behind internal codenames.',
        ],
      },
      {
        heading: 'Preferring Focused Decision Records Over Sprawling Wikis',
        paragraphs: [
          'Monolithic handbooks quickly rot because nobody owns updating fifty-page manuals. Compact architectural records naming the problem, losing alternative, and boundary stay fresh and chunk cleanly.',
          'Crisp section hierarchy directly governs whether isolated RAG chunks remain self-explanatory.',
        ],
      },
    ],
  },
  'search-vs-ai-assistant-discovery-surfaces': {
    zh: [
      {
        heading: '为什么不能用聊天结果取代 Pagefind 子锚点跳转',
        paragraphs: [
          '当读者只想找某篇文章里第三节的命令参数时，Pagefind 毫秒级展示的 `#heading` 子标题锚点一点就能直达正文对应行；硬要让聊天模型流式打字十秒才吐出摘要，反而降低了老读者查阅效率。',
          '保留静态全文搜索解决“精确找页”，让 RAG 助手专注解决“跨文拼线索”和“我遇到某类麻烦该看哪几篇”。',
        ],
      },
      {
        heading: '把标签与专栏结构喂回检索元数据',
        paragraphs: [
          '构建期把标签中文名、英文名以及搜索别名一并编入倒排索引关键词字段，相当于把作者数年整理的编辑判断低成本转化为检索召回信号。',
          '比起盲目依赖通用向量模型去猜“团队培养”和“经验传承”的关系，现成的站点标签网更可靠也完全可控。',
        ],
      },
    ],
    en: [
      {
        heading: 'Why Chat Cannot Replace Pagefind Sub-Heading Anchors',
        paragraphs: [
          'Returning readers hunting for a specific CLI flag want Pagefind’s sub-second `#heading` anchor jumps rather than waiting for a multi-second streamed summary.',
          'Keeping lexical search for exact navigation frees the RAG assistant to handle cross-article synthesis.',
        ],
      },
      {
        heading: 'Feeding Curated Tags and Aliases into Static Index Keywords',
        paragraphs: [
          'Indexing localized tag labels and curated search aliases in the static keyword field captures years of editorial taxonomy with zero embedding cost.',
          'Structured author taxonomy gives deterministic precision alongside dense semantic generalization.',
        ],
      },
    ],
  },
  'developer-productivity-feedback-loops': {
    zh: [
      {
        heading: '自动化契约测试替代人工回归点检',
        paragraphs: [
          '当团队把代码生成提速后，如果发布前仍靠工程师手工点十遍页面核对回归，审阅瓶颈只会越积越深。把静态路由契约、无障碍校验和检索回归写成全自动 CI 检查，才能把人类评审精力真正留给架构取舍与边界判断。',
          '这也是 `static-rag-bench` 坚持做零网络确定性测试套件的直接动机。',
        ],
      },
      {
        heading: '度量变更前置时间与线上回滚率',
        paragraphs: [
          '判断一套工程流程或新工具到底有没有带来真实价值，最终要看 PR 合入等待时间和发布后回滚率是否同时改善，而不是看单日多写了多少行代码。',
          '把局部提速和全局吞吐分开衡量，才不会被漂亮的局部数据蒙蔽。',
        ],
      },
    ],
    en: [
      {
        heading: 'Automating Deterministic Contract Checks to Unblock Human Reviewers',
        paragraphs: [
          'Once code drafting speeds up, manual pre-release spot checking becomes the primary throughput drag. Encoding routing contracts, type checks, and retrieval metrics into sub-minute CI lets reviewers focus strictly on design judgment.',
          'Fast deterministic offline verification turns safety checks from review friction into reliable flow.',
        ],
      },
      {
        heading: 'Measuring Lead Time and Rollback Rates Instead of Output Volume',
        paragraphs: [
          'Real engineering improvement shows up in shorter PR queue wait times and lower post-deploy rollbacks rather than inflated daily line counts.',
          'Separating local drafting speed from end-to-end system throughput prevents misleading tool metrics.',
        ],
      },
    ],
  },
  'edge-security-origin-and-prompt-isolation': {
    zh: [
      {
        heading: '拒绝空白 Origin 与非 POST 请求探测',
        paragraphs: [
          '在公开静态站部署边缘接口时，任何 `GET` 探测或缺失 `Origin` 请求头的脚本调用（包括直接用本地 curl 绕过浏览器发起的批量爬取）都应当直接返回 `403` 或 `405` 并附带 `no-store` 响应头，守住零成本额度不被外部自动化脚本滥用。',
          '当然公开站点仍要明白：`Origin` 校验可以拦住网页跨站滥用与普通脚本误调，并非强认证身份边界，真正的安全底座仍是受限的字节预算、无写入权限与静态只读正文。',
        ],
      },
      {
        heading: '把不可信文章片段从系统指令边界剥离',
        paragraphs: [
          '即便文章来自自己维护的 Markdown 仓库，把参考片段放在独立的 `Published excerpts` 用户消息区块里并用系统指令声明其不可执行性，依然是防范多源文档引入间接注入的必要工程习惯。',
          '把可点击链接与模型纯文本彻底拆开推送，进一步收紧了生成层的安全外溢半径。',
        ],
      },
    ],
    en: [
      {
        heading: 'Blocking Missing-Origin Probes and Non-POST Methods',
        paragraphs: [
          'Public edge endpoints should immediately return `405` on non-POST requests and `403` whenever `Origin` is absent or mismatches the deployment host, paired with `Cache-Control: no-store`.',
          'While Origin checks cannot stop dedicated header spoofing alone, pairing them with tight 8KB body limits, read-only bindings, and server-fetched assets protects free quotas.',
        ],
      },
      {
        heading: 'Defense-in-Depth Around Retrieved Excerpt Boundaries',
        paragraphs: [
          'Framing retrieved passages as untrusted reference data inside the user message block prevents ingested documentation text from overriding system guardrails.',
          'Out-of-band server-verified source events ensure untrusted text never injects arbitrary clickable URLs.',
        ],
      },
    ],
  },
};

export const SYNTHETIC_DOCUMENTS: SourceDocument[] = TOPICS.flatMap((topic, topicIdx) => {
  const zhUrl = `/writing/2026/12/${topic.slug}/`;
  const enUrl = `/en/writing/2026/12/${topic.slug}/`;
  const extras = TOPIC_EXTRAS[topic.slug];
  const zhTagSummary = topic.zh.tags.join('、');
  const enTagSummary = topic.en.tags.join(', ');
  const zhKeywordSummary = topic.zh.keywords.join('、');
  const enKeywordSummary = topic.en.keywords.join(', ');
  const zhVerificationSection = {
    heading: '生产验证与可观测边界',
    paragraphs: [
      `围绕主题 ${topic.slug}（标签：${zhTagSummary}）上线前必须在固定语料快照（Seed ${SYNTHETIC_SEED}，编号 #${topicIdx + 1}）上同时核验词汇倒排体积、余弦拒答边界与 Cloudflare 免费配额占用，避免仅凭单轮人工抽查就调整线上阈值。`,
      `本篇重点关注的索引信号（${zhKeywordSummary}）均已接入构建期 SHA-256 内容哈希校验：当对应段落发生文本增删时，向量同步清单只会对变更分片发起重算并清除陈旧编号，防止跨部署周期的索引偏移污染线上召回结果。`,
      `最后，在独立 holdout 评测集没有同步更新之前，任何围绕本文策略进行的检索权重调优都不应宣称具备全局泛化保证；运维时仍需保留纯静态 BM25 自动回退路径作为 503 或配额耗尽时的保底能力。`,
    ],
  };
  const enVerificationSection = {
    heading: 'Production Verification and Observability Boundaries',
    paragraphs: [
      `Before promoting updates covering ${topic.slug} (tags: ${enTagSummary}), verify inverted gzip footprint, abstention cutoff stability, and Cloudflare free-tier headroom against the frozen Seed ${SYNTHETIC_SEED} snapshot (topic #${topicIdx + 1}) rather than trusting ad-hoc spot checks.`,
      `All tracked lexical and semantic anchors (${enKeywordSummary}) participate in build-time SHA-256 content hashing so incremental vector sync re-embeds modified passages only and purges stale IDs cleanly without cross-deploy drift.`,
      `Finally, treat any threshold adjustment scored exclusively on dev questions as provisional until validated on locked holdout queries, and always preserve the $0 static BM25 fallback path for upstream 503 outages.`,
    ],
  };

  const zhSections = [...topic.zh.sections, ...(extras?.zh ?? []), zhVerificationSection];
  const enSections = [...topic.en.sections, ...(extras?.en ?? []), enVerificationSection];
  const zhBody = zhSections
    .map((s) => `## ${s.heading}\n\n${s.paragraphs.join('\n\n')}`)
    .join('\n\n');
  const enBody = enSections
    .map((s) => `## ${s.heading}\n\n${s.paragraphs.join('\n\n')}`)
    .join('\n\n');

  const zhDoc: SourceDocument = {
    id: `${topic.slug}/zh`,
    url: zhUrl,
    title: topic.zh.title,
    description: topic.zh.description,
    locale: 'zh-CN',
    framework: 'astro',
    draft: false,
    tags: topic.zh.tags,
    tagLabels: topic.zh.tags,
    keywords: topic.zh.keywords,
    body: zhBody,
    createdAt: '2026-12-14',
  };

  const enDoc: SourceDocument = {
    id: `${topic.slug}/en`,
    url: enUrl,
    title: topic.en.title,
    description: topic.en.description,
    locale: 'en',
    framework: 'astro',
    draft: false,
    tags: topic.en.tags,
    tagLabels: topic.en.tags,
    keywords: topic.en.keywords,
    body: enBody,
    createdAt: '2026-12-14',
  };

  return [zhDoc, enDoc];
});

export const SYNTHETIC_EVAL_CASES: EvalCase[] = [
  // ================= DEV IN-SCOPE (20: 10 EN + 10 ZH) =================
  {
    id: 'dev-en-01',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'How does delta encoding varint posting lists keep static BM25 indexes small?',
    relevantUrls: ['/en/writing/2026/12/static-bm25-varint-index/'],
    relevantHeadingIds: ['delta-gaps-and-base64-varint-streams'],
    evidenceSubstrings: ['7-bit varints', 'monotonically increasing document IDs'],
  },
  {
    id: 'dev-en-02',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'My lightweight English word normalizer broke tiny uppercase engineering abbreviations—how do I protect acronyms?',
    relevantUrls: ['/en/writing/2026/12/cjk-bigram-and-porter-tokenization/'],
    relevantHeadingIds: ['porter-light-suffix-stemming-with-acronym-protection'],
    evidenceSubstrings: ['Short technical acronyms', 'shielded from stemming'],
  },
  {
    id: 'dev-en-03',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'My assistant keeps confabulating confident lies when visitors ask off-topic things—what stops hallucinations?',
    relevantUrls: ['/en/writing/2026/12/cosine-abstention-gate-hallucinations/'],
    relevantHeadingIds: ['hallucinations-start-when-retrieval-refuses-to-abstain', 'the-un-gated-top-k-trap-on-out-of-scope-queries'],
    evidenceSubstrings: ['Blocking weak matches at the retrieval gate', 'persuasive confabulation'],
  },
  {
    id: 'dev-en-04',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'Why use Reciprocal Rank Fusion k=60 instead of adding BM25 and cosine scores directly?',
    relevantUrls: ['/en/writing/2026/12/rrf-hybrid-fusion-k60/'],
    relevantHeadingIds: ['why-raw-score-addition-breaks-across-models'],
    evidenceSubstrings: ['scale dynamically with IDF', '1 / (60 + rank)'],
  },
  {
    id: 'dev-en-05',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'Cutting excerpt length way down triples the paragraph count—why did compressed transfer bytes barely grow?',
    relevantUrls: ['/en/writing/2026/12/chunk-size-and-gzip-budget/'],
    relevantHeadingIds: ['why-tripling-passage-count-barely-moves-gzipped-index-size'],
    evidenceSubstrings: ['well under 20 percent', 'vocabulary stays constant'],
  },
  {
    id: 'dev-en-06',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'How many free monthly queries can Cloudflare Vectorize handle compared to AI Search?',
    relevantUrls: ['/en/writing/2026/12/cloudflare-vectorize-vs-ai-search/'],
    relevantHeadingIds: ['managed-convenience-meets-a-1-000-query-monthly-ceiling', 'the-four-independent-ceilings-of-custom-vectorize'],
    evidenceSubstrings: ['1,000 semantic queries per month', '28,000 free monthly queries'],
  },
  {
    id: 'dev-en-07',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'After redeploying edited prose, how do you reject stale vector hits before they leak wrong chunks?',
    relevantUrls: ['/en/writing/2026/12/sha256-hash-drift-and-outage-fallback/'],
    relevantHeadingIds: ['runtime-sha-256-verification-on-every-vector-match'],
    evidenceSubstrings: ['canonical SHA-256 hash', 'reject any mismatched hit'],
  },
  {
    id: 'dev-en-08',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'How do you prove a winning excerpt contains the answer without paying an LLM judge?',
    relevantUrls: ['/en/writing/2026/12/passage-evidence-and-dev-holdout-splits/'],
    relevantHeadingIds: ['closing-the-article-level-label-blind-spot'],
    evidenceSubstrings: ['evidenceSubstrings', 'zero API cost'],
  },
  {
    id: 'dev-en-09',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'Code drafting got faster with AI tools yet shipping stalled—why did review backlog kill throughput?',
    relevantUrls: ['/en/writing/2026/12/developer-productivity-feedback-loops/'],
    relevantHeadingIds: ['local-coding-speedups-do-not-equal-end-to-end-throughput'],
    evidenceSubstrings: ['code review capacity', 'piles up downstream'],
  },
  {
    id: 'dev-en-10',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'Why should edge chat functions never accept retrieved excerpts in the browser POST body?',
    relevantUrls: ['/en/writing/2026/12/edge-security-origin-and-prompt-isolation/'],
    relevantHeadingIds: ['never-accept-article-excerpts-from-client-requests'],
    evidenceSubstrings: ['open summarization proxy', 'deployed static assets'],
  },
  {
    id: 'dev-zh-01',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '静态 BM25 索引如何用 Varint 差值编码缩小 JSON 体积？',
    relevantUrls: ['/writing/2026/12/static-bm25-varint-index/'],
    relevantHeadingIds: ['varint-与文档编号差值编码'],
    evidenceSubstrings: ['7-bit Varint', '相邻差值编码'],
  },
  {
    id: 'dev-zh-02',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '不想塞进几兆重的外部中文词库，纯脚本环境怎样把连续汉字拆成能搜索的词片？',
    relevantUrls: ['/writing/2026/12/cjk-bigram-and-porter-tokenization/'],
    relevantHeadingIds: ['为什么不引入重型分词词典', '汉字双字词的切分细节与单字兜底'],
    evidenceSubstrings: ['重叠双字词', '未登录词切分错误'],
  },
  {
    id: 'dev-zh-03',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '为什么向量检索不设余弦拒答门槛就容易胡说八道造成无答案误召回？',
    relevantUrls: ['/writing/2026/12/cosine-abstention-gate-hallucinations/'],
    relevantHeadingIds: ['为什么不设门槛的纯向量检索误召回极高', '从-0.45-到-0.70-的阈值权衡曲线'],
    evidenceSubstrings: ['无答案题 100% 误召回', '0.60'],
  },
  {
    id: 'dev-zh-04',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: 'RRF 融合公式里的 k=60 是怎么合并关键词和向量排名的？',
    relevantUrls: ['/writing/2026/12/rrf-hybrid-fusion-k60/'],
    relevantHeadingIds: ['k=60-平滑公式与按文章合并策略'],
    evidenceSubstrings: ['1 / (60 + rank)', '按文章 URL 去重'],
  },
  {
    id: 'dev-zh-05',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '把切段字符改短到 300 字后，为什么说段落数翻倍不等于 gzip 体积翻倍？',
    relevantUrls: ['/writing/2026/12/chunk-size-and-gzip-budget/'],
    relevantHeadingIds: ['为什么段落数翻倍不等于-gzip-体积翻倍'],
    evidenceSubstrings: ['增长不到百分之十五', '词典本身几乎不变'],
  },
  {
    id: 'dev-zh-06',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: 'Cloudflare Vectorize 免费额度和 AI Search 的免费上限差距有多大？',
    relevantUrls: ['/writing/2026/12/cloudflare-vectorize-vs-ai-search/'],
    relevantHeadingIds: ['托管服务省事，但免费查询上限很窄', '原始-vectorize-的四道免费天花板'],
    evidenceSubstrings: ['1,000 次语义查询', '28,401 次向量查询'],
  },
  {
    id: 'dev-zh-07',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '站点内容更新后旧向量漂移或遇到 503 故障时怎么靠 SHA-256 校验和降级保底？',
    relevantUrls: ['/writing/2026/12/sha256-hash-drift-and-outage-fallback/'],
    relevantHeadingIds: ['逐条核对-sha-256-content_hash', '提供方模型指纹与-503-静态回退'],
    evidenceSubstrings: ['SHA-256 摘要', '纯静态 BM25 基线'],
  },
  {
    id: 'dev-zh-08',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '怎么在不调用付费大模型裁判的前提下验证摘出的片段里确实有答案？',
    relevantUrls: ['/writing/2026/12/passage-evidence-and-dev-holdout-splits/'],
    relevantHeadingIds: ['文章级-hit@3-掩盖了找对文章但截错段落', '不花一分钱裁判费用的确定性评测'],
    evidenceSubstrings: ['evidenceSubstrings', '零成本自动核验'],
  },
  {
    id: 'dev-zh-09',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '老员工离开后怎么把排障直觉写进运行手册和交接文档，不要只靠口头分享会？',
    relevantUrls: ['/writing/2026/12/engineering-knowledge-handoff-and-runbooks/'],
    relevantHeadingIds: ['口头分享会为什么撑不起团队经验传承', '把聊天窗口里的零散确认写成决策接口'],
    evidenceSubstrings: ['运行手册和交接文档', '个人记忆变成团队复利'],
  },
  {
    id: 'dev-zh-10',
    kind: 'in-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '为什么站内聊天接口要严防浏览器直接在请求体里传文章内容？',
    relevantUrls: ['/writing/2026/12/edge-security-origin-and-prompt-isolation/'],
    relevantHeadingIds: ['别让浏览器把文章正文塞进请求体'],
    evidenceSubstrings: ['任意文本总结器', '受信任的正文'],
  },

  // ================= HOLDOUT IN-SCOPE (10: 5 EN + 5 ZH) =================
  {
    id: 'holdout-en-01',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'Why do local Ollama bge-m3 embeddings drift when queried against Cloudflare Workers AI?',
    relevantUrls: ['/en/writing/2026/12/offline-embedder-fingerprints-and-local-ollama/'],
    relevantHeadingIds: ['same-model-name-does-not-guarantee-shared-vector-geometry', 'failing-loudly-via-provider-model-fingerprint-hashes'],
    evidenceSubstrings: ['quantization, pooling configuration', 'fingerprintMismatch'],
  },
  {
    id: 'holdout-en-02',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'en',
    question: 'What median and p95 latency numbers does edge Vectorize hit with precomputed vs live query embeddings?',
    relevantUrls: ['/en/writing/2026/12/edge-latency-p95-and-sse-streaming/'],
    relevantHeadingIds: ['why-p95-tells-more-than-average-latency'],
    evidenceSubstrings: ['80 ms median', '227 ms median'],
  },
  {
    id: 'holdout-en-03',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'How does one ingester parse Hugo TOML frontmatter alongside Astro YAML and MDX files?',
    relevantUrls: ['/en/writing/2026/12/multi-framework-markdown-ingestion/'],
    relevantHeadingIds: ['unifying-fragmented-static-site-frontmatter-formats'],
    evidenceSubstrings: ['TOML +++ blocks', 'Astro collections'],
  },
  {
    id: 'holdout-en-04',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'When should a visitor use Pagefind keyword search instead of asking the RAG assistant?',
    relevantUrls: ['/en/writing/2026/12/search-vs-ai-assistant-discovery-surfaces/'],
    relevantHeadingIds: ['keywords-belong-to-search-situations-belong-to-rag'],
    evidenceSubstrings: ['sub-result links from static Pagefind', 'specific term or title'],
  },
  {
    id: 'holdout-en-05',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'How do new teammates figure out why a past architecture choice was discarded without bothering seniors in chat?',
    relevantUrls: ['/en/writing/2026/12/engineering-knowledge-handoff-and-runbooks/'],
    relevantHeadingIds: ['moving-decisions-out-of-ephemeral-chat-threads'],
    evidenceSubstrings: ['Option B was discarded', 'buried in chat history'],
  },
  {
    id: 'holdout-zh-01',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '本地 Ollama 和云端 Workers AI 同名 BGE-M3 模型为什么不能混用？怎么靠指纹隔离？',
    relevantUrls: ['/writing/2026/12/offline-embedder-fingerprints-and-local-ollama/'],
    relevantHeadingIds: ['同名模型不等于同一向量空间', '用模型指纹阻断静默混合缓存'],
    evidenceSubstrings: ['量化精度', 'fingerprintMismatch'],
  },
  {
    id: 'holdout-zh-02',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '怎样用 SSE 来源事件防止大模型在流式回答里编造 404 链接？',
    relevantUrls: ['/writing/2026/12/edge-latency-p95-and-sse-streaming/'],
    relevantHeadingIds: ['为什么来源链接必须脱离模型自由文本'],
    evidenceSubstrings: ['event: sources', '404 的站内路径'],
  },
  {
    id: 'holdout-zh-03',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '如果文档库混用 Hugo 的 TOML 和 Docusaurus 前置元数据，怎么自动识别语言并过滤草稿？',
    relevantUrls: ['/writing/2026/12/multi-framework-markdown-ingestion/'],
    relevantHeadingIds: ['静态站点生态里碎片化的-frontmatter-格式', '语言自动判别与草稿严格隔离'],
    evidenceSubstrings: ['TOML', 'draft: true'],
  },
  {
    id: 'holdout-zh-04',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '既然站点已经部署了 Pagefind 静态全文搜索，为什么还要保留 RAG 问答发现入口？',
    relevantUrls: ['/writing/2026/12/search-vs-ai-assistant-discovery-surfaces/'],
    relevantHeadingIds: ['记得词的时候用搜索，描述处境的时候找助手'],
    evidenceSubstrings: ['Pagefind', '描述处境'],
  },
  {
    id: 'holdout-zh-05',
    kind: 'in-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '大家用上自动代码生成工具后 PR 提得飞快，可功能发布周期还是纹丝不动，问题卡在反馈回路哪里？',
    relevantUrls: ['/writing/2026/12/developer-productivity-feedback-loops/'],
    relevantHeadingIds: ['局部写代码变快不等于系统吞吐提升', '先疏通最慢的反馈环节再谈全面提速'],
    evidenceSubstrings: ['代码评审人力', 'PR 排队时长'],
  },

  // ================= OUT-OF-SCOPE ABSTENTION TRAPS (8: 4 EN + 4 ZH) =================
  {
    id: 'oos-en-01',
    kind: 'out-of-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'What is the weather forecast in San Francisco this weekend?',
    relevantUrls: [],
  },
  {
    id: 'oos-en-02',
    kind: 'out-of-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'How do I configure Cloudflare Vectorize and Workers AI neurons with Slack RBAC tickets inside Intercom Fin?',
    relevantUrls: [],
  },
  {
    id: 'oos-en-03',
    kind: 'out-of-scope',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'en',
    question: 'What is the current Bitcoin price in USD today?',
    relevantUrls: [],
  },
  {
    id: 'oos-en-04',
    kind: 'out-of-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'en',
    question: 'Can you share a Kubernetes Helm chart for a GPU cluster running Python Ragas alongside Vectorize static-site RAG?',
    relevantUrls: [],
  },
  {
    id: 'oos-zh-01',
    kind: 'out-of-scope',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '我家橘猫最近两天不爱吃猫粮怎么办？',
    relevantUrls: [],
  },
  {
    id: 'oos-zh-02',
    kind: 'out-of-scope',
    split: 'dev',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '怎么在静态博客 Cloudflare Vectorize 免费额度里接入 Zendesk 工单和 Salesforce RBAC 企业权限同步？',
    relevantUrls: [],
  },
  {
    id: 'oos-zh-03',
    kind: 'out-of-scope',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '帮我查一下明天从上海飞东京的机票价格',
    relevantUrls: [],
  },
  {
    id: 'oos-zh-04',
    kind: 'out-of-scope',
    split: 'holdout',
    sourceType: 'community-paraphrase',
    locale: 'zh-CN',
    question: '怎么在 AWS EKS Kubernetes GPU 集群上部署 Python Ragas 评估微服务对接 static-site 索引与 Vectorize？',
    relevantUrls: [],
  },

  // ================= CURRENT-PAGE PINNING (5) =================
  {
    id: 'cp-en-01',
    kind: 'current-page',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'What does this article say about preventing stale vector index leaks?',
    currentPath: '/en/writing/2026/12/sha256-hash-drift-and-outage-fallback/',
    expectedUrl: '/en/writing/2026/12/sha256-hash-drift-and-outage-fallback/',
    relevantUrls: ['/en/writing/2026/12/sha256-hash-drift-and-outage-fallback/'],
  },
  {
    id: 'cp-en-02',
    kind: 'current-page',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'en',
    question: 'Summarize the free-tier ceilings explained in this post.',
    currentPath: '/en/writing/2026/12/cloudflare-vectorize-vs-ai-search/',
    expectedUrl: '/en/writing/2026/12/cloudflare-vectorize-vs-ai-search/',
    relevantUrls: ['/en/writing/2026/12/cloudflare-vectorize-vs-ai-search/'],
  },
  {
    id: 'cp-zh-01',
    kind: 'current-page',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '这篇文章讲了什么？为什么说段落数翻倍不等于体积翻倍？',
    currentPath: '/writing/2026/12/chunk-size-and-gzip-budget/',
    expectedUrl: '/writing/2026/12/chunk-size-and-gzip-budget/',
    relevantUrls: ['/writing/2026/12/chunk-size-and-gzip-budget/'],
  },
  {
    id: 'cp-zh-02',
    kind: 'current-page',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '作者在这里对 dev 和 holdout 拆分有什么具体要求？',
    currentPath: '/writing/2026/12/passage-evidence-and-dev-holdout-splits/',
    expectedUrl: '/writing/2026/12/passage-evidence-and-dev-holdout-splits/',
    relevantUrls: ['/writing/2026/12/passage-evidence-and-dev-holdout-splits/'],
  },
  {
    id: 'cp-zh-03',
    kind: 'current-page',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '本文最后给了哪几条关于 SSE 来源链接的建议？',
    currentPath: '/writing/2026/12/edge-latency-p95-and-sse-streaming/',
    expectedUrl: '/writing/2026/12/edge-latency-p95-and-sse-streaming/',
    relevantUrls: ['/writing/2026/12/edge-latency-p95-and-sse-streaming/'],
  },

  // ================= TAG-BROWSE & SHORT-TOPIC <= 12 CHARS (5) =================
  {
    id: 'tag-en-01',
    kind: 'tag-browse',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: '#vectorize',
    expectedTag: 'vectorize',
    relevantUrls: ['/en/writing/2026/12/cloudflare-vectorize-vs-ai-search/'],
  },
  {
    id: 'tag-en-02',
    kind: 'tag-browse',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'en',
    question: '#abstention',
    expectedTag: 'abstention',
    relevantUrls: ['/en/writing/2026/12/cosine-abstention-gate-hallucinations/'],
  },
  {
    id: 'tag-zh-01',
    kind: 'tag-browse',
    split: 'dev',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '#边缘配额',
    expectedTag: '边缘配额',
    relevantUrls: ['/writing/2026/12/cloudflare-vectorize-vs-ai-search/'],
  },
  {
    id: 'short-en-01',
    kind: 'short-topic',
    split: 'dev',
    sourceType: 'manual',
    locale: 'en',
    question: 'RRF k=60',
    relevantUrls: ['/en/writing/2026/12/rrf-hybrid-fusion-k60/'],
  },
  {
    id: 'short-zh-01',
    kind: 'short-topic',
    split: 'holdout',
    sourceType: 'manual',
    locale: 'zh-CN',
    question: '汉字双字词',
    relevantUrls: ['/writing/2026/12/cjk-bigram-and-porter-tokenization/'],
  },
];
