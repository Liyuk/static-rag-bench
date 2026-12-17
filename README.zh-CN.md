# static-rag-bench

[English README](./README.md) · [在线交互演示 (中文)](https://liyuk.github.io/static-rag-bench/?lang=zh) · [Live Playground (EN)](https://liyuk.github.io/static-rag-bench/?lang=en) · [方案对比](./docs/COMPETITIVE_LANDSCAPE.md) · [开发故事](./docs/PROJECT_STORY.md)

**在真实中英文博客里直观对比「关键词搜索 (BM25)」「语义向量搜索」和「混合搜索 + 防胡编拒答」，并在 `$0/月` 免费额度内算清上限（`v1.3.0`）。**

静态搜索工具（Pagefind、MiniSearch）只解决词面查找；Python RAG 评测库（Ragas、DeepEval）需要付费调用大模型裁判，且对汉字双字词切分、静态索引 gzip 体积以及 Cloudflare Vectorize 的 500 万存储维度上限一无所知。`static-rag-bench` 让你在开通向量库之前先看清真实答案：

> **真实博客里哪些日常提问纯靠关键词就够了、哪些必须靠向量或混合搜索？防胡编拒答门槛设多少才能拦住站外问题？全站索引和搜索量能不能留在 Cloudflare `$0` 免费额度里？**

![在真实博客上对比关键词搜索、向量搜索与混合搜索 + 防胡编拒答](./docs/screenshots/hero-zh.webp)

*交互演示页支持右上角 `中文 / EN` 一键切换与 `?lang=zh|en` 直达（[英文预览](./docs/screenshots/hero.webp)）。语料直接取自 [liyuk.com](https://liyuk.com) 的 **26 篇已发布真实双语博客（共 52 篇中英文）**，首页内置 **6 个一键点击真实问题**（送礼避坑、静态博客匿名评论、晋升面试自查、VLESS Reality 代理踩坑、站外问题防胡编拒答、化妆选底妆短词），并保留 **100% 浏览器本地 BYO-Markdown 拖入评测**。*

---

## 核心能力

1. **真实双语语料与浏览器本地 Markdown 导入（`src/corpus/`, `fixtures/real-corpus/`）**
   - 统一解析 **Astro** YAML、**Hugo** TOML（`+++`）/ JSON、**Docusaurus**、**VitePress** 与纯 Markdown / `.txt`，CLI 构建默认隔离 `draft: true` 与 `_template*` 文件。
   - **双语分词器**：汉字连续双字词（零外部词库）+ **Porter-light 英文轻量化词干**（保护 `rag`、`rrf`、`bm25`、`kv` 等缩写并过滤英文缩写词尾杂音）+ 中英文停用词过滤。
   - 支持 **`heading`（按标题分段）**、**`fixed`（固定字数）** 与 **`sliding`（滑动重叠）** 三种切分方式与 `300` / `600` / `1200` 字符窗口，逐段计算纯 TypeScript **SHA-256 `content_hash`**，输出 varint+差值压缩 `chat-index.json`、单篇 `/chat-context/*.json` 与 Cloudflare Pages **`25 MiB`** 上限测算。
   - **零上传本地导入评测**：在演练场直接拖入本地 `.md` / `.mdx` / `.txt` 文件，实时在浏览器内构建 BM25 + 256 维混合索引并查看命中段落与分数，随时点击「恢复真实博客示例」切回。
2. **多路检索对比与防误答安全规则（`src/retrieval/`）**
   - **关键词搜索（静态 Okapi BM25 + 字段加权）**（标题 `×5`、关键词 `×2.5`、简介 `×2`、`min(3, |q|)` 重合门槛），内置精确 `#标签` 与 `<=12` 字符短词直达通道。
   - **可插拔向量检索接口**：支持 `Ollama`、`Workers AI`、`OpenAI 兼容`、`Precomputed JSON` 与零网络确定性双语嵌入器（`DeterministicBilingualEmbedder`），强制校验 `provider/model@dimensions` 指纹防混用。
   - **混合搜索 + 防胡编拒答（`RRF k=60`）**：支持可调**防误答门槛**（默认 `0.60`，站外问题触发绿色安全拒答盾牌提示）、**当前文章全文固定**（按需加载 `/chat-context/*.json`）以及 **SHA-256 哈希过期 / 503 故障自动退回关键词搜索**。
3. **零大模型裁判评测矩阵与 Cloudflare `$0` 免费额度测算（`src/bench/`）**
   - 在同一固定语料快照上运行网格扫参（`切块大小 × 搜索方式 × 拒答门槛`），计算 `Hit@1`、`Recall@3/5`、`MRR@5`、`nDCG@5`、确定性 **`找对关键段@3`**（段落证据子串校验）、**站外误答率**与**拒答准确度**。
   - 模拟 **Workers 10万次/天**、**Workers AI 1万 Neurons/天**、**Vectorize 500万存储维度 / 3000万查询维度/月**，并横向对比 **Cloudflare AI Search**（每月 1,000 次免费语义查询上限）。
4. **即插即用 Cloudflare Pages 边缘适配器（`adapters/cloudflare-pages/chat.ts`）**
   - 同时支持 `$0` 纯静态模式与 Vectorize + Workers AI 混合模式，内置同源校验、8KB 载荷限制、哈希一致性检查与独立 `sources` 返回。

---

## 真实博客实测基线（`Seed = 20261217`）

冻结语料：**26 篇真实双语博客（共 52 篇：26 中文 + 26 英文）**、**48 道真实读者问题**（20 调参集、10 盲测保留集、8 站外陷阱、5 当前页面追问、5 标签/短词）。

- **300 字切块（4,224 段，1,215.6 KB gzip）下对比：**
  - **关键词搜索 (BM25)**：`首位搜准 = 97.1% (34/35)` · `找对关键段@3 = 100.0%` · **`站外误答 = 37.5%`（3/8 被字面词带偏）**
  - **仅语义向量（门槛 0.60）**：`首位搜准 = 100.0% (35/35)` · `找对关键段@3 = 46.7%` · **`站外误答 = 0.0%`**
  - **混合搜索 + 防胡编拒答（k=60 @ 0.60）**：**`首位搜准 = 100.0% (35/35)`** · `MRR@5 = 1.000` · **`找对关键段@3 = 100.0%`** · **`站外误答 = 0.0%`** · **`拒答准确度 = 100.0%`**
- **防误答安全规则全量通过**：`current-page` **6/6** · `tag-browse` **3/3** · `short-topic` **2/2** · `hash-drift-fallback` **2/2**。

![切块与召回对比矩阵图表](./docs/screenshots/ablation-matrix.webp)

![Cloudflare 免费额度测算器](./docs/screenshots/budget-estimator.webp)

---

## 快速开始（Node >= 24）

```bash
git clone https://github.com/Liyuk/static-rag-bench.git
cd static-rag-bench
npm ci
npm run check       # tsc --noEmit + 24 项单元与集成测试
npm run build:demo  # 重新编译 docs/lib 与 docs/data/ 真实博客数据包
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
node ./bin/static-rag-bench.mjs budget --passages 4224 --dims 1024 --monthly-new 100 --monthly-queries 10000
```

---

## 开源许可

MIT © 2026 [Liyuk](https://github.com/Liyuk)
