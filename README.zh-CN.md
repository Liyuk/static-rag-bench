# static-rag-bench

[English README](./README.md) · [在线交互演示 (中文)](https://liyuk.github.io/static-rag-bench/?lang=zh) · [Live Playground (EN)](https://liyuk.github.io/static-rag-bench/?lang=en) · [竞品对比矩阵](./docs/COMPETITIVE_LANDSCAPE.md) · [项目故事](./docs/PROJECT_STORY.md)

**面向静态站点与边缘函数的零 LLM 裁判双语检索、拒答门槛、路由合同与 Cloudflare 免费额度评测工具（`v1.2.0`）。**

静态搜索工具（Pagefind、MiniSearch）只解决词面查找；Python RAG 评测库（Ragas、DeepEval）需要付费调用大模型裁判，且对汉字双字词切分、静态索引 gzip 体积以及 Cloudflare Vectorize 的 500 万存储维度上限一无所知。`static-rag-bench` 让你在开通向量库之前先在本地跑清答案：

> **你的双语静态站点到底需不需要在静态 BM25 之外接入向量或混合检索？余弦拒答门槛设多少才能压住无答案幻觉？索引和访问量能否留在 `$0` 免费边缘额度内？**

![实时对比静态 BM25、稠密向量与混合 RRF 检索的中文交互演示](./docs/screenshots/hero-zh.webp)

*交互演示页采用技术实验笔记本视觉风格，支持右上角 `中文 / EN` 一键切换与 `?lang=zh|en` 直达，新增 **100% 浏览器本地 BYO-Markdown 语料导入**（直接拖入 `.md` / `.mdx` / `.txt` 切换 `heading` / `fixed` / `sliding` 切段、实时核算 Cloudflare Pages `25 MiB` 静态资源上限并支持一键「恢复示例语料」），以及内置「**3 步快速接入**」抽屉（直达 [Liyuk/astro-fourfold](https://github.com/Liyuk/astro-fourfold) 与 [liyuk.com 工程笔记](https://liyuk.com)）。*

---

## 核心能力

1. **无框架依赖的双语语料摄取与浏览器本地导入工作台（`src/corpus/`）**
   - 统一解析 **Astro** YAML、**Hugo** TOML（`+++`）/ JSON、**Docusaurus**、**VitePress** 与纯 Markdown / `.txt`，CLI 构建默认隔离 `draft: true` 与 `_template*` 文件。
   - **双语分词器**：汉字连续双字词（零外部词库）+ **Porter-light 英文轻量化词干**（保护 `rag`、`rrf`、`bm25`、`kv` 等缩写）+ 中英文停用词过滤。
   - 支持 **`heading`（标题感知）**、**`fixed`（定长窗口）** 与 **`sliding`（滑动重叠）** 三种切段模式与 `300` / `600` / `1200` 字符窗口，逐段计算纯 TypeScript **SHA-256 `content_hash`**，输出 varint+差值压缩 `chat-index.json`、单篇 `/chat-context/*.json`、`vector-sync-manifest.json` 与 Cloudflare Pages **`25 MiB`** 上限占比测算。
   - **零上传本地 BYO-Markdown 评测**：在演练场直接拖入本地 `.md` / `.mdx` / `.txt` 文件，实时在浏览器内构建 BM25 + 256 维混合 RRF 索引并查看 Top-3 / Top-5 命中与得分，随时点击「恢复示例语料」切回基准。
2. **多策略检索与路由合同保护（`src/retrieval/`）**
   - **静态 Okapi BM25 + 字段加权**（标题 `×5`、关键词 `×2.5`、简介 `×2`、`min(3, |q|)` 重合门槛），内置精确 `#标签` 与 `<=12` 字符短主题直达豁免。
   - **可插拔向量检索接口**：支持 `Ollama`、`Workers AI`、`OpenAI 兼容`、`Precomputed JSON` 与零网络确定性双语嵌入器（`DeterministicBilingualEmbedder`），强制校验 `provider/model@dimensions` 指纹防混用。
   - **混合 RRF（`k=60`）**：支持可调**余弦拒答门槛**（默认 `0.60`）、**当前页面全文固定**（按需加载 `/chat-context/*.json`）以及 **SHA-256 哈希漂移 / 503 故障自动回退静态 BM25**。
3. **零大模型裁判评测矩阵与 Cloudflare 配额模拟器（`src/bench/`）**
   - 在同一固定语料快照上运行网格扫参（`切段大小 × 策略 × 拒答门槛`），计算 `Hit@1`、`Recall@3/5`、`MRR@5`、`nDCG@5`、确定性 **`Passage Evidence Hit@3`**（段落证据子串校验）、**无答案误召回率**与**拒答精确度**。
   - 强制标记 `dev` 与锁定 `holdout` 数据集来源，仅跑开发集时自动发出防过拟合警告。
   - 模拟 **Workers 10万次/天**、**Workers AI 1万 Neurons/天**、**Vectorize 500万存储维度 / 3000万查询维度/月**，并横向对比 **Cloudflare AI Search**（每月 1,000 次免费语义查询上限）。
4. **即插即用 Cloudflare Pages 边缘适配器（`adapters/cloudflare-pages/chat.ts`）**
   - 同时支持 `$0` 纯静态模式与 Vectorize + Workers AI 混合模式，内置同源校验、8KB 载荷限制、哈希一致性检查与独立 `sources` 返回。

---

## 实测基线（`Seed = 20261214`）

冻结语料：**32 篇双语工程文章**（16 中文 + 16 英文）、**48 道标注测试题**（20 dev 可回答、10 holdout 保留集、8 无答案陷阱、5 当前页面、5 标签/短主题）。

- **300 字切段（487 片段，217.4 KB gzip）下对比：**
  - **Static BM25**：`Hit@1 = 94.3%` · `Evid Hit@3 = 86.7%` · **`OOS 误召回 = 50.0%`**
  - **Dense（无门槛 0.00）**：`Hit@1 = 94.3%` · `Evid Hit@3 = 56.7%` · **`OOS 误召回 = 100.0%`**
  - **Hybrid RRF（k=60 @ 0.60 拒答门槛）**：**`Hit@1 = 100.0%`** · `MRR@5 = 1.000` · **`Evid Hit@3 = 90.0%`** · **`OOS 误召回 = 0.0%`** · **`拒答精确度 = 100.0%`**
- **路由合同全量通过**：`current-page` **6/6** · `tag-browse` **3/3** · `short-topic` **2/2** · `hash-drift-fallback` **2/2**。

![消融实验矩阵与阈值权衡图表](./docs/screenshots/ablation-matrix.webp)

![Cloudflare 免费额度配额模拟器](./docs/screenshots/budget-estimator.webp)

---

## 快速开始（Node >= 24）

```bash
git clone https://github.com/Liyuk/static-rag-bench.git
cd static-rag-bench
npm ci
npm run check       # tsc --noEmit + 21 项单元与集成测试
npm run build:demo  # 重新编译 docs/lib 与 docs/data/ 演示数据包
```

### 常用 CLI 命令

```bash
# 解析本地 Markdown/MDX 目录并输出静态索引与 gzip 报告
node ./bin/static-rag-bench.mjs ingest --corpus ./src/content --out ./dist/rag --chunk-size 600 --overlap 60

# 在锁定保留集上运行评测
node ./bin/static-rag-bench.mjs eval --split holdout --strategy hybrid-rrf --threshold 0.60 --chunk-size 300

# 统一快照网格对照（切段 × 策略 × 拒答门槛）
node ./bin/static-rag-bench.mjs compare --chunk-sizes 300,600,1200 --thresholds 0.45,0.55,0.60,0.65,0.70

# 测算 Cloudflare 免费额度与 AI Search 盈亏平衡点
node ./bin/static-rag-bench.mjs budget --passages 487 --dims 1024 --monthly-new 100 --monthly-queries 10000
```

---

## 开源许可

MIT © 2026 [Liyuk](https://github.com/Liyuk)
