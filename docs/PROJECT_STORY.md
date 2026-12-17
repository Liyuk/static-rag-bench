---
title: static-rag-bench：零大模型裁判的静态站双语 RAG 评测与配额实验室
seoTitle: "静态站 RAG 检索与配额评测：static-rag-bench"
description: 一套基于 Node 24 与 TypeScript 的离线检索消融、拒答门槛、路由合同和 Cloudflare 免费额度评测工具，在接入向量库前用同一份冻结语料把效果与成本算清楚。
createdAt: 2026-12-14
locale: zh-CN
translationStatus: original
status: active
repositoryUrl: https://github.com/Liyuk/static-rag-bench
draft: true
tags: [ai, algorithms, reproducibility, static-site, typescript]
primaryQuery: "静态站 RAG 检索评测工具"
searchIntent: project
relatedQueries:
  - "BM25 与向量混合检索对比"
  - "RAG 余弦拒答阈值设置"
  - "Cloudflare Vectorize 免费额度测算"
  - "中文双字词静态站索引"
---

之前给博客接入全站 AI 助手时，最花时间的不是接通生成接口，而是反复排查“为什么检索没找对文章，或者把没有答案的问题硬送给了模型”。那次实验最后虽然选了静态关键词加 BGE-M3 向量的混合召回，但评测脚手架本身留下了几个没解决的缺口：切段长度扫参跑在 3,145 个完整段落上，向量门槛扫参跑在 795 个代表片段上，两组数字没法放在同一张表里比较；测试夹具只标了文章 URL，没法验证摘出的三段里是不是真有支持答案的句子；`0.60` 的余弦门槛也是在同一批开发题上扫出来的，没有独立保留集验收。

再去外头找现成工具时，发现市面上的方案刚好在中间断开。Ragas、DeepEval 绑在 Python 生态和付费 LLM-as-a-judge 调用上，既不管汉字双字词切分，也不算静态倒排索引的 gzip 体积；Promptfoo 能跑 API 矩阵，却不会帮你切段、建 Varint 索引或者测算 Vectorize 的 500 万存储维度天花板；Cloudflare 在 2026 年 10 月正式推出的托管服务 AI Search 虽然省掉了同步脚本，但免费版每月只给 1,000 次语义查询，超出后每千次收 0.75 美元，同时隐藏了切段和拒答参数。

为了把当时踩过的坑收拢成可复用的离线预检工具，我做了 `static-rag-bench`：零运行时依赖的 Node 24 + TypeScript 评测套件，外加一个纯静态交互演示站。仓库地址在 [GitHub](https://github.com/Liyuk/static-rag-bench)，可以直接打开[在线演练场](https://liyuk.github.io/static-rag-bench/)拖入自己的 Markdown 文档或拖动阈值与配额参数，实时观察切段体积与排名变化。

## 从语料摄取到在线路由：工具解决哪几件事

`static-rag-bench` 把以前分散在不同脚本里的构建、对照、合同测试和成本估算拉回到同一个冻结语料快照上：

```mermaid
flowchart TB
    Corpus["Markdown Corpus (Astro / Hugo / VitePress / Docusaurus)"] --> Ingest["Chunker (Heading / Fixed / Sliding) + SHA-256 Hash"]
    Ingest --> StaticIdx["Varint Inverted Index + Per-Page Context"]
    Ingest --> VectorSync["Vector Sync Plan (Model Fingerprint Guard)"]
    StaticIdx --> Matrix["Grid Matrix Sweep (Chunk x Strategy x Gate)"]
    VectorSync --> Matrix
    Matrix --> Budget["Cloudflare 25 MiB Asset & Vectorize Simulator"]
    StaticIdx --> Router["Edge Router (Current-Page / Tag / RRF / 503 Fallback)"]
    VectorSync --> Router
```

### 1. 切段策略权衡与跨端同源的双语分词

工程站点和文档库常用的生成器各不相同。摄取器（`src/corpus/`）直接兼容 Astro 的 YAML、Hugo 的 `+++` TOML 或 JSON、Docusaurus 和 VitePress 的前置元数据，也支持没有前置块的纯 Markdown 或纯文本，CLI 构建默认剔除 `draft: true` 和 `_template*` 模板文件。

在切段策略上，静态站 RAG 往往被三种看似相似、实则代价截然不同的方案卡住：

- **定长窗口（`fixed`）**：按固定字符上限硬切，实现最简单，但经常在长列表或对比段落中间腰斩，导致前半段条件和后半段结论落进两个片段，丢掉上级标题语义。
- **滑动重叠窗口（`sliding`）**：在定长窗口之间保留 `15%–25%` 字符重叠，能缓解句子跨边界被截断的问题，但会直接抬高总片段数和 Vectorize 存储维度开销；如果不控制步长，索引体积增长会比收益更快。
- **标题感知切段（`heading`）**：优先在 `H1–H6` 边界收口，并在每段正文前注入章节面包屑（例如 `Architecture / Isolate TTL`），长段落再退回句界与重叠切分。`static-rag-bench` 默认采用 `heading`，同时在引擎与浏览器演练场里完整保留 `fixed` 和 `sliding` 三模式切换，方便用同一批文档实测三种切法对片段数量与 gzip 体积的影响。

分词器延续了无外部词典的轻量路线：连续汉字按重叠双字词切分（单字单独保留），英文经过 NFKC 归一化与轻量化 Porter-light 词干裁剪，同时把 `rag`、`rrf`、`bm25`、`kv`、`p95` 这类短技术缩写放进保护白名单，避免词干裁剪把专有名词削坏。没有引入 `jieba` 或 `kuromoji` 的核心原因不只是体积：词典动辄数兆字节，既会拖慢 Cloudflare Workers 冷启动，也没法在不打包外部 WASM/词库的前提下让浏览器演练场和 Node CLI 执行完全相同的分词代码。现在整套 `src/corpus/`、`src/retrieval/` 与 `src/bench/budget.ts` 零 `node:*` 依赖，通过 `tsconfig.demo.json` 直接编译为浏览器原生 ESM。

### 2. 统一冻结语料快照上的网格消融与段落证据检查

针对此前“文章找对但段落截错”和“在开发集调出门槛”两个隐患，评测夹具（`src/bench/`）在文章级 `relevantUrls` 之外加入了两个强制字段与一项零成本检查：

- **段落级证据校验（`Passage Evidence Hit@3`）**：测试用例可以附加 `relevantHeadingIds` 和 `evidenceSubstrings`。评估器直接检查前三名返回段落是否真实包含支撑答案的关键短语或章节编号，不需要调用任何收费大模型做裁判。
- **数据血统与保留集隔离**：每条题目必须标记 `split: "dev" | "holdout"` 和 `sourceType`。如果某次阈值扫参只跑在 `dev` 上而缺少 `holdout` 验证，CLI 和网页矩阵会自动弹出警告。

在内置的确定性双语基准（32 篇中英文工程文章，48 道覆盖开发集、保留集、无答案陷阱、当前页面追问与短标签的测试题）上，一次 `compare` 跑出的核心对照结果如下：

| 切段上限 | 段落数 | 倒排索引 Gzip | 检索策略 | 拒答门槛 | Hit@1 | MRR@5 | 段落证据 Hit@3 | 无答案误召回率 | 拒答精确度 |
| ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 300 字 | 487 | 217.4 KB | `bm25` | — | 33/35 (94.3%) | 0.967 | 86.7% | 50.0% | 100.0% |
| 300 字 | 487 | 217.4 KB | `dense` | 0.00 | 33/35 (94.3%) | 0.963 | 56.7% | 100.0% | 0.0% |
| 300 字 | 487 | 217.4 KB | `dense` | 0.60 | 34/35 (97.1%) | 0.986 | 56.7% | 0.0% | 100.0% |
| 300 字 | 487 | 217.4 KB | `hybrid-rrf` | 0.50 | 35/35 (100.0%) | 1.000 | 90.0% | 12.5% | 100.0% |
| **300 字** | **487** | **217.4 KB** | **`hybrid-rrf`** | **0.60** | **35/35 (100.0%)** | **1.000** | **90.0%** | **0.0%** | **100.0%** |
| 600 字 | 271 | 201.4 KB | `hybrid-rrf` | 0.60 | 34/35 (97.1%) | 0.971 | 86.7% | 0.0% | 88.9% |
| 1200 字 | 224 | 196.5 KB | `hybrid-rrf` | 0.60 | 34/35 (97.1%) | 0.971 | 83.3% | 0.0% | 88.9% |

这组消融直接印证了静态关键词与静态嵌入之间的几个现实权衡：

1. **短切块配合 Varint 差值压缩几乎不涨索引体积**：把切段从 1200 字缩小到 300 字时，段落数翻了一倍多（`224 -> 487`），但因为词表去重以及文档编号/片段编号全部采用 Varint + Delta 编码，倒排索引 gzip 体积只增加了 `10.6%`（`196.5 KB -> 217.4 KB`）。
2. **纯向量在长片段下最容易丢段落证据**：在 `1200` 字长片段下，纯向量虽然文章级 Hit@1 有 `91.4%`，但段落证据命中掉到 `40.0%`，而切短到 `300` 字并叠加混合 RRF（`k=60`）后，段落证据命中重新拉回 `90.0%`。
3. **无门槛向量比 BM25 更容易幻觉**：静态 BM25 受 `min(3, |q|)` 最小词项重合约束保护，但遇到表面词面重合的无答案陷阱仍有 `50.0%`（4/8）误召回；不设门槛的稠密向量则达到 `100.0%` 误召回，直到加上 `0.60` 余弦拒答门槛才把无答案误召回压回 `0.0%`。

![在线交互演练场并排对比 BM25、稠密向量与混合 RRF 检索结果](./screenshots/hero.webp)

*在浏览器端实时执行同一份分词、BYO-Markdown 本地切段与混合排序，观察 `0.60` 拒答门槛如何拦住无答案陷阱以及 RRF 如何把密集排序第二名的目标文章拉回首位。*

![消融实验矩阵与阈值权衡图表](./screenshots/ablation-matrix.webp)

*统一语料快照下的阈值折线与切段体积柱状图，把文章命中、段落证据覆盖和误召回率并排展示。*

### 3. 路由合同、Cloudflare Pages 25 MiB 静态上限与免费额度边界

除了全站排序，静态站线上故障往往出在边缘路由细节上。套件内置了 4 组独立通过率检查（全部在当前构建中通过：`current-page` 6/6、`tag-browse` 3/3、`short-topic` 2/2、`hash-drift-fallback` 2/2）：

- **当前页面上下文固定**：带“这篇文章”“this article”指代词且提供合法同源 `currentPath` 时加载完整 `/chat-context/*.json`；如果给了不存在的路径则直接拒答，不滑向全站猜测。
- **精确标签与 12 字以内短主题豁免**：像 `#vectorize`、`#边缘配额` 或 `RRF k=60` 这种短查询缺乏句义上下文，即使拉高语义门槛到 `0.78` 也通过词面与标签字段保留证据。
- **SHA-256 哈希漂移与 503 故障回退**：同步清单同时锁定 `provider/model@dimensions` 指纹防跨模型混用，适配器（`adapters/cloudflare-pages/chat.ts`）每次收到向量结果都核对片段 SHA-256 摘要，遇到旧向量失配或 503 超时自动回退纯静态 BM25。

部署成本不仅看向量库调用，还要盯住静态托管层的硬门槛：**Cloudflare Pages 对单个静态资产设有 `25 MiB`（`26,214,400` 字节）体积上限**。只要站点规模涨到几千篇文章，如果把完整正文或未压缩的稠密向量全塞进单个 JSON，哪怕没用向量数据库也会先在部署打包阶段撞上 25 MiB 红线。`static-rag-bench` 把单篇完整正文拆到按需拉取的 `/chat-context/*.json`，主索引 `chat-index.json` 只留 Varint 倒排表与片段摘要，实测 32 篇双语文档在 300 字切段下 gzip 仅 `217.4 KB`（只占 25 MiB 上限的 `0.85%`），即便外推到千篇文章级站点也远在安全线内。

在向量配额测算器里，按 `487` 个片段（`1,024` 维 BGE-M3、每月新增 `100` 个片段）估算，Vectorize 存储只占 `500` 万免费上限的 `12.0%`，每月仍可支撑 **`28,709` 次免费向量查询**——是 Cloudflare AI Search 每月 `1,000` 次免费语义上限的 **28.7 倍**；按每月 `10,000` 次查询计算，AI Search 已需支付约 `$6.75/月`，而自建 Vectorize 加静态回退仍落在 `$0` 区间内。

![Cloudflare 免费额度模拟器与盈亏平衡图](./screenshots/budget-estimator.webp)

*拖动段落数、向量维度、月查询量和 Neurons 消耗，识别最先撞线的免费配额瓶颈。*

### 4. `v1.2.0` 浏览器本地 BYO-Markdown 零上传实测工作流

光靠内置示例文章还不够让访客判断“我自己的博客或文档库适不适合这套架构”。因此在 `v1.2.0` 中，我把原本只能在 Node CLI 里跑的 `ingest + index + retrieve` 整条管线直接搬进了演练场首页：

1. **零上传浏览器本地拖拽导入**：访客可以直接把本地多个 `.md`、`.mdx` 或 `.txt` 文件拖进演练场顶部的导入区，所有解析、frontmatter 剥离、MDX boilerplate 清理和 SHA-256 哈希计算全部在浏览器内存完成，不经过任何后端服务器。
2. **实时切换 `heading` / `fixed` / `sliding` 与切段长度**：拖入文件后，可以直接在 `300` / `600` / `1200` 字符和三种切段模式之间来回切换，浏览器端立刻重建 Varint 倒排索引与 256 维确定性双语嵌入，并调用原生 `CompressionStream('gzip')`（不支持的运行环境则回退字节熵估算）实时显示**未压缩字节数、Gzip 压缩体积与 Cloudflare Pages `25 MiB` 单文件上限占比**。
3. **Top-K 实时检索对照与一键恢复示例**：用户直接输入自己的业务问题，就能在三栏里并排查看 Top-3 或 Top-5 命中片段、BM25 / 余弦 / RRF 得分与触发的路由决定；随时点击 **「恢复示例语料 / Restore Sample Corpus」** 即可切回 32 篇双语工程基准。

## 为什么没直接选现成替代品

以下竞品对比数据均在 2026-12 核实自各项目公开仓库与官方定价页：

| 工具 | 定位与许可 | 实测情况（2026-12） | 这次不采用的具体约束 |
| --- | --- | --- | --- |
| **Pagefind** | 静态 HTML 全文搜索（MIT / `$0`） | 5,621★，WASM 分片极轻 | 只有纯词面检索，没有向量、RRF 融合或 RAG 拒答评测能力 |
| **Orama** | JS/TS 嵌入式搜索与 RAG 引擎（Apache-2.0） | 10,636★ | 定位是运行时搜索引擎而不是评测脚手架，未建模 Cloudflare Vectorize 配额和静态 gzip 切段对照 |
| **Algolia DocSearch + Ask AI** | 托管搜索与问答（MIT UI + 商业 SaaS） | 4,398★；商用 `$0.50–$1.75`/千次 | 依赖外部爬虫与黑盒权重，无离线词面与向量对照实验能力 |
| **Cloudflare AI Search** | 托管边缘 RAG（`1k`/月免费语义，超出 `$0.75`/1k） | GA 2026-10；2026-11 起计费 | 每月 1,000 次免费上限太窄，不公开切段边界、阈值门控与标签路由细节 |
| **Ragas** | Python LLM-judge RAG 评测（Apache-2.0） | 16,604★，Python | 绑在 Python 栈与收费大模型裁判上，无法直接测汉字双字词、gzip 体积与边缘配额 |
| **Promptfoo** | TS/CLI 测试矩阵与红队工具（MIT） | 28,354★，TypeScript | 把检索器当作黑盒 HTTP 接口测试，不会切分 Markdown、构建倒排索引或做段落证据归因 |
| **Kapa.ai / Intercom Fin** | 企业客服与多源文档 SaaS | Kapa 14 天试用；Fin `$0.99`/次解决 | 面向带工单与权限同步的企业客服预算，不适用 `$0` 个人站点 |

最直接的替代选择其实只有两个：**继续纯用 Pagefind 放弃问答**，或者**直接用 Cloudflare AI Search 省掉维护脚本**。前者解决不了“读者只知道处境不知道术语”的跨文章提问；后者则把免费查询容量压低到每月 1,000 次且剥离了对拒答阈值和哈希一致性回退的精细控制。`static-rag-bench` 正是针对这个“开源 JS 工具链缺离线检索消融、托管服务又卡免费额度与透明度”的空档做的工具。

## 真实状态与明确不做什么

项目目前处于 `v1.2.0` 可用状态（Node 24 下 `21/21` 单元与集成测试全部通过，GitHub Pages 交互站采用实验室笔记本视觉体系并支持 `中文 / EN` 全量双语界面与 `?lang=zh|en` 直达，支持浏览器本地 `.md`/`.mdx`/`.txt` 拖入评测、Cloudflare Pages `25 MiB` 上限测算与一键恢复示例语料，并内置「3 步快速接入」抽屉），但它有一条故意划死的能力边界，这几类需求**不要**用它：

- **不做多步骤生成质量与幻觉打分**：这里只用零 API 费用的确定性子串验证检索出来的片段里是否真有证据，不评估大模型改写之后的文风、推理链忠实度或安全红队攻防（那部分交给 Ragas 或 Promptfoo）。
- **内置确定性嵌入器不能替代线上实测阈值**：演示与 CI 自带的 `256` 维双语嵌入器基于字符 n-gram 随机投影与概念词簇对齐，目的是让任何人在无 GPU 无密钥的环境里稳定复现 RRF 与拒答行为；真正部署到 Cloudflare Workers AI `@cf/baai/bge-m3` 之前，仍需接入 `WorkersAIEmbedder` 或 `OllamaEmbedder` 用目标模型实测一次 `0.60` 门槛是否需要微调。
- **不做企业多数据源接入与权限控制**：没有 Slack、Zendesk、Confluence 连接器，也不处理文档级 RBAC 权限过滤。
- **不取代 Pagefind**：如果访客明确记得关键词想秒跳文章小节锚点，Pagefind 仍然是比任何 RAG 助手都更轻更快的首选入口。
