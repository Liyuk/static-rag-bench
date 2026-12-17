import { buildCanonicalPassageText } from './lib/corpus/chunker.js';
import { ingestBrowserMarkdownFiles } from './lib/corpus/local-ingest.js';
import { QUERY_STOP_TERMS, tokenizeUnique } from './lib/corpus/tokenizer.js';
import { DeterministicBilingualEmbedder } from './lib/retrieval/embedders.js';
import { retrieveWithContracts } from './lib/retrieval/router.js';
import { simulateCloudflareBudget } from './lib/bench/budget.js';
import { resolveUiLang, UI_COPY } from './lib/demo/i18n.js';

const STATE = {
  summary: null,
  corpusCache: new Map(),
  customCorpus: null,
  customRawFiles: [],
  embedder: new DeterministicBilingualEmbedder(256),
  activeTab: 'playground',
  lang: resolveUiLang(window.location.search),
  lastPlaygroundArgs: null,
};

const els = {
  langToggle: document.getElementById('lang-toggle'),
  langBtnZh: document.getElementById('lang-btn-zh'),
  langBtnEn: document.getElementById('lang-btn-en'),
  openAdoptBtn: document.getElementById('open-adopt-btn'),
  closeAdoptBtn: document.getElementById('close-adopt-btn'),
  adoptBackdrop: document.getElementById('adopt-backdrop'),
  adoptDrawer: document.getElementById('adopt-drawer'),
  adoptSteps: document.getElementById('adopt-steps'),
  tabs: [...document.querySelectorAll('.tab-btn')],
  panels: [...document.querySelectorAll('.panel')],
  byoPanel: document.getElementById('byo-panel'),
  byoDropzone: document.getElementById('byo-dropzone'),
  byoFileInput: document.getElementById('byo-file-input'),
  byoBrowseBtn: document.getElementById('byo-browse-btn'),
  byoRestoreBtn: document.getElementById('byo-restore-btn'),
  byoCorpusStatus: document.getElementById('byo-corpus-status'),
  byoFeedback: document.getElementById('byo-feedback'),
  byoMetricsStrip: document.getElementById('byo-metrics-strip'),
  byoRawVal: document.getElementById('byo-raw-val'),
  byoGzipVal: document.getElementById('byo-gzip-val'),
  byoCeilingBadge: document.getElementById('byo-ceiling-badge'),
  byoCeilingFill: document.getElementById('byo-ceiling-fill'),
  byoCeilingPct: document.getElementById('byo-ceiling-pct'),
  byoFileChips: document.getElementById('byo-file-chips'),
  exampleChipsRow: document.getElementById('example-chips-row'),
  exampleChipsLabel: document.getElementById('example-chips-label'),
  exampleChipsList: document.getElementById('example-chips-list'),
  presetSelect: document.getElementById('preset-select'),
  presetDesc: document.getElementById('preset-desc'),
  queryInput: document.getElementById('query-input'),
  runBtn: document.getElementById('run-query-btn'),
  localeSelect: document.getElementById('locale-select'),
  chunkModeSelect: document.getElementById('chunk-mode-select'),
  chunkSelect: document.getElementById('chunk-select'),
  topKSelect: document.getElementById('topk-select'),
  thresholdSlider: document.getElementById('threshold-slider'),
  thresholdVal: document.getElementById('threshold-val'),
  currentPathSelect: document.getElementById('current-path-select'),
  toggleTagBypass: document.getElementById('toggle-tag-bypass'),
  togglePinning: document.getElementById('toggle-pinning'),
  telemetryTokens: document.getElementById('telemetry-tokens'),
  telemetryDecision: document.getElementById('telemetry-decision'),
  badgeBm25: document.getElementById('badge-bm25'),
  badgeDense: document.getElementById('badge-dense'),
  badgeHybrid: document.getElementById('badge-hybrid'),
  bodyBm25: document.getElementById('body-bm25'),
  bodyDense: document.getElementById('body-dense'),
  bodyHybrid: document.getElementById('body-hybrid'),
  matrixSplit: document.getElementById('matrix-split'),
  matrixChunk: document.getElementById('matrix-chunk'),
  matrixWarning: document.getElementById('matrix-warning'),
  matrixTbody: document.getElementById('matrix-tbody'),
  chartThreshold: document.getElementById('chart-threshold'),
  chartChunk: document.getElementById('chart-chunk'),
  bPassages: document.getElementById('b-passages'),
  bPassagesVal: document.getElementById('b-passages-val'),
  bDims: document.getElementById('b-dims'),
  bNew: document.getElementById('b-new'),
  bNewVal: document.getElementById('b-new-val'),
  bQueries: document.getElementById('b-queries'),
  bQueriesVal: document.getElementById('b-queries-val'),
  bNeurons: document.getElementById('b-neurons'),
  bNeuronsVal: document.getElementById('b-neurons-val'),
  budgetGauges: document.getElementById('budget-gauges'),
  budgetBanner: document.getElementById('budget-banner'),
  budgetDimsTbody: document.getElementById('budget-dims-tbody'),
  chartBudget: document.getElementById('chart-budget'),
  contractsGrid: document.getElementById('contracts-grid'),
  runContractsBtn: document.getElementById('run-contracts-btn'),
};

function t() {
  return UI_COPY[STATE.lang] ?? UI_COPY.en;
}

function setText(id, text) {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function detectLocaleFromQuery(query) {
  if (els.localeSelect.value !== 'auto') return els.localeSelect.value;
  if (STATE.customCorpus && STATE.customCorpus.localesPresent.length === 1) {
    return STATE.customCorpus.localesPresent[0];
  }
  const hanMatches = query.match(/\p{Script=Han}/gu) ?? [];
  return hanMatches.length >= 2 ? 'zh-CN' : 'en';
}

function highlightMatches(text, query) {
  const safe = escapeHtml(text);
  const rawWords = (query.toLowerCase().match(/[a-z0-9-]{3,}/gu) ?? []).filter(
    (w) => !QUERY_STOP_TERMS.has(w),
  );
  const stems = [...tokenizeUnique(query, { filterStopwords: true })].filter((tok) => tok.length >= 2);
  const tokens = [...new Set([...rawWords, ...stems])]
    .sort((a, b) => b.length - a.length)
    .slice(0, 12);
  if (tokens.length === 0) return safe;
  const escaped = tokens.map((tok) => tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  try {
    const re = new RegExp(`(${escaped.join('|')})`, 'giu');
    return safe.replace(re, '<mark>$1</mark>');
  } catch {
    return safe;
  }
}

async function loadCorpusChunk(chunkSize) {
  const key = String(chunkSize);
  if (STATE.corpusCache.has(key)) return STATE.corpusCache.get(key);
  const res = await fetch(`./data/corpus-${key}.json`);
  const raw = await res.json();
  const contextsByUrl = new Map(raw.contexts.map((c) => [c.url, c]));
  const expectedHashes = new Map();
  const denseEntries = raw.passages.map((p) => {
    const passage = {
      ...p,
      canonicalText: buildCanonicalPassageText(p.documentTitle, p.text),
    };
    expectedHashes.set(passage.id, passage.contentHash);
    return { passage, vector: p.vector };
  });
  const prepared = { ...raw, contextsByUrl, expectedHashes, denseEntries };
  STATE.corpusCache.set(key, prepared);
  return prepared;
}

function setActiveTab(tabName) {
  const valid = ['playground', 'matrix', 'budget', 'contracts'];
  const target = valid.includes(tabName) ? tabName : 'playground';
  STATE.activeTab = target;
  for (const btn of els.tabs) {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === target));
  }
  for (const panel of els.panels) {
    panel.classList.toggle('active', panel.id === `panel-${target}`);
  }
  const url = new URL(window.location.href);
  url.searchParams.set('tab', target);
  window.history.replaceState({}, '', url);
}

function formatByteSize(bytes) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${bytes} B`;
}

function setByoFeedback(message, isError = false) {
  if (!message) {
    els.byoFeedback.hidden = true;
    els.byoFeedback.textContent = '';
    els.byoFeedback.classList.remove('is-error');
    return;
  }
  els.byoFeedback.hidden = false;
  els.byoFeedback.textContent = message;
  els.byoFeedback.classList.toggle('is-error', isError);
}

function updateChunkModeOptions() {
  const isCustom = Boolean(STATE.customCorpus);
  for (const opt of els.chunkModeSelect.options) {
    if (opt.value === 'fixed' || opt.value === 'sliding') {
      opt.disabled = !isCustom;
    }
  }
  if (!isCustom) {
    els.chunkModeSelect.value = 'heading';
    els.chunkModeSelect.title = t().playground.byo.sampleChunkModeHint;
  } else {
    els.chunkModeSelect.title = '';
  }
}

function renderExampleChips() {
  const pg = t().playground;
  if (!els.exampleChipsRow || !els.exampleChipsList) return;
  if (STATE.customCorpus) {
    els.exampleChipsRow.hidden = true;
    return;
  }
  els.exampleChipsRow.hidden = false;
  if (els.exampleChipsLabel) {
    els.exampleChipsLabel.textContent = pg.chipsLabel;
  }
  const activeQuery = els.queryInput.value.trim();
  els.exampleChipsList.innerHTML = pg.exampleChips
    .map((chip) => {
      const isActive = activeQuery === chip.query;
      return `<button class="example-chip${isActive ? ' active' : ''}" type="button" data-chip-id="${escapeHtml(chip.id)}" aria-pressed="${isActive}">${escapeHtml(chip.label)}</button>`;
    })
    .join('');

  els.exampleChipsList.querySelectorAll('.example-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const chip = t().playground.exampleChips.find((c) => c.id === btn.dataset.chipId);
      if (!chip) return;
      els.queryInput.value = chip.query;
      els.localeSelect.value = 'auto';
      els.currentPathSelect.value = '';
      if (STATE.summary) {
        const matchCase = STATE.summary.evalCases.find((c) => c.question.trim() === chip.query.trim());
        if (matchCase) {
          els.presetSelect.value = matchCase.id;
        }
      }
      renderExampleChips();
      runPlaygroundQuery();
    });
  });
}

function renderByoPanelState() {
  const pg = t().playground;
  const byo = pg.byo;
  updateChunkModeOptions();

  if (!STATE.customCorpus) {
    const docCount = STATE.summary?.corpus?.documentCount ?? 52;
    const essayCount = Math.round(docCount / 2);
    els.byoCorpusStatus.textContent = byo.sampleStatus(essayCount, docCount);
    els.byoRestoreBtn.hidden = true;
    els.byoMetricsStrip.hidden = true;
    return;
  }

  const bundle = STATE.customCorpus;
  const fp = bundle.footprint;
  els.byoCorpusStatus.textContent = byo.customStatus(
    bundle.fileNames.length,
    bundle.documents.length,
    bundle.artifacts.passages.length,
  );
  els.byoRestoreBtn.hidden = false;
  els.byoMetricsStrip.hidden = false;

  els.byoRawVal.textContent = `${formatByteSize(fp.rawBytes)} (${fp.rawBytes.toLocaleString('en-US')} B)`;
  const gzipSuffix = fp.gzipEstimated ? byo.sizeGzipEstSuffix : byo.sizeGzipExactSuffix;
  els.byoGzipVal.textContent = `${formatByteSize(fp.gzipBytes)}${gzipSuffix}`;

  const pctDisplay = fp.gzipPctOfCfLimit < 0.01 && fp.gzipBytes > 0 ? '<0.01%' : `${fp.gzipPctOfCfLimit.toFixed(2)}%`;
  els.byoCeilingPct.textContent = `${pctDisplay} (${formatByteSize(fp.gzipBytes)} / 25 MiB)`;
  els.byoCeilingFill.style.width = `${Math.min(100, Math.max(fp.gzipBytes > 0 ? 1.5 : 0, fp.gzipPctOfCfLimit))}%`;
  els.byoCeilingFill.className = `progress-fill ${!fp.withinCfAssetLimit ? 'danger' : fp.gzipPctOfCfLimit >= 70 ? 'warn' : ''}`;
  els.byoCeilingBadge.className = `badge ${fp.withinCfAssetLimit ? 'badge-emerald' : 'badge-red'}`;
  els.byoCeilingBadge.textContent = fp.withinCfAssetLimit ? byo.cfCeilingPass : byo.cfCeilingOver;

  const shownFiles = bundle.fileNames.slice(0, 6);
  const extraCount = bundle.fileNames.length - shownFiles.length;
  const chipsHtml = shownFiles
    .map((name) => `<span class="token-chip">${escapeHtml(name)}</span>`)
    .join('');
  const extraHtml =
    extraCount > 0 ? `<span class="token-chip">${escapeHtml(byo.moreFilesNote(extraCount))}</span>` : '';
  els.byoFileChips.innerHTML = `${chipsHtml}${extraHtml}`;
}

function renderPresetSelect(preserveSelection = true) {
  if (!STATE.summary) return;
  const copy = t().playground;

  if (STATE.customCorpus) {
    els.presetSelect.disabled = true;
    els.presetSelect.innerHTML = `<option value="__byo__">${escapeHtml(copy.presetCustomCorpusLabel)}</option>`;
    els.presetSelect.value = '__byo__';
    return;
  }

  els.presetSelect.disabled = false;
  const prevValue = preserveSelection ? els.presetSelect.value : '';

  const groups = {
    'in-scope-dev': copy.presetGroups['in-scope-dev'],
    'in-scope-holdout': copy.presetGroups['in-scope-holdout'],
    'out-of-scope': copy.presetGroups['out-of-scope'],
    'current-page': copy.presetGroups['current-page'],
    'tag-short': copy.presetGroups['tag-short'],
  };
  const buckets = Object.fromEntries(Object.keys(groups).map((k) => [k, []]));
  for (const item of STATE.summary.evalCases) {
    if (item.kind === 'in-scope') {
      buckets[item.split === 'dev' ? 'in-scope-dev' : 'in-scope-holdout'].push(item);
    } else if (item.kind === 'out-of-scope') {
      buckets['out-of-scope'].push(item);
    } else if (item.kind === 'current-page') {
      buckets['current-page'].push(item);
    } else {
      buckets['tag-short'].push(item);
    }
  }
  els.presetSelect.innerHTML = Object.entries(groups)
    .map(([key, label]) => {
      const opts = buckets[key]
        .map(
          (item) =>
            `<option value="${escapeHtml(item.id)}">[${escapeHtml(copy.localeTag(item.locale))}] ${escapeHtml(item.question)}</option>`,
        )
        .join('');
      return `<optgroup label="${escapeHtml(label)}">${opts}</optgroup>`;
    })
    .join('');

  if (prevValue && STATE.summary.evalCases.some((c) => c.id === prevValue)) {
    els.presetSelect.value = prevValue;
  }
}

function renderCurrentPathSelect(preserveSelection = true) {
  if (!STATE.summary && !STATE.customCorpus) return;
  const copy = t().playground;
  const prevValue = preserveSelection ? els.currentPathSelect.value : '';
  const docs = STATE.customCorpus ? STATE.customCorpus.documents : STATE.summary.corpus.articles;
  const articleOpts = docs
    .map(
      (a) =>
        `<option value="${escapeHtml(a.url)}">[${escapeHtml(copy.localeTag(a.locale))}] ${escapeHtml(a.title.slice(0, 48))}</option>`,
    )
    .join('');
  els.currentPathSelect.innerHTML = `<option value="">${escapeHtml(copy.currentPathNone)}</option>${articleOpts}`;
  if (prevValue && docs.some((d) => d.url === prevValue)) {
    els.currentPathSelect.value = prevValue;
  }
}

function updatePresetDescription() {
  if (!STATE.summary) return;
  const copy = t().playground;
  if (STATE.customCorpus) {
    els.presetDesc.textContent = copy.presetCustomCorpusDesc(
      STATE.customCorpus.fileNames.length,
      copy.chunkModes[STATE.customCorpus.chunkMode] ?? STATE.customCorpus.chunkMode,
      STATE.customCorpus.chunkSize,
    );
    return;
  }
  const picked = STATE.summary.evalCases.find((c) => c.id === els.presetSelect.value);
  if (picked && els.queryInput.value.trim() === picked.question.trim()) {
    els.presetDesc.textContent = copy.presetMeta(
      picked.split,
      picked.kind,
      picked.sourceType,
      picked.locale,
    );
  } else {
    els.presetDesc.textContent = copy.presetCustomDesc;
  }
}

function renderKpiCards() {
  if (!STATE.summary) return;
  const copy = t().kpis;
  const p300 = STATE.summary.corpus.passagesByChunkSize[300];
  const p1200 = STATE.summary.corpus.passagesByChunkSize[1200];
  const pctGrow = (((p300.gzipKB - p1200.gzipKB) / p1200.gzipKB) * 100).toFixed(1);

  setText('kpi-label-corpus', copy.corpusLabel);
  setText('kpi-corpus', copy.corpusValue(STATE.summary.corpus.documentCount, p300.passages));
  setText('kpi-gzip', copy.corpusSub(p300.gzipKB.toFixed(1), pctGrow));

  const bestRow = STATE.summary.matrices.all.find(
    (r) => r.chunkSize === 300 && r.strategy === 'hybrid-rrf' && Math.abs(r.abstentionThreshold - 0.6) < 0.001,
  );
  const bm25Row = STATE.summary.matrices.all.find((r) => r.chunkSize === 300 && r.strategy === 'bm25');
  if (bestRow && bm25Row) {
    setText('kpi-label-hybrid', copy.hybridLabel);
    setText('kpi-hybrid', copy.hybridValue((bestRow.metrics.hitAt1Rate * 100).toFixed(1)));
    setText(
      'kpi-evidence',
      copy.hybridSub(
        (bestRow.metrics.passageEvidenceHitAt3 * 100).toFixed(1),
        bestRow.metrics.mrrAt5.toFixed(3),
      ),
    );
    setText('kpi-label-abstain', copy.abstainLabel);
    setText('kpi-abstain', copy.abstainValue((bestRow.metrics.abstentionPrecision * 100).toFixed(1)));
    setText(
      'kpi-oos',
      copy.abstainSub(
        (bestRow.metrics.outOfScopeFalseRetrievalRate * 100).toFixed(1),
        (bm25Row.metrics.outOfScopeFalseRetrievalRate * 100).toFixed(1),
      ),
    );
  }

  const cf1024 = STATE.summary.budgetCurves.find((b) => b.input.dimensions === 1024);
  if (cf1024) {
    setText('kpi-label-cf', copy.cfLabel);
    setText('kpi-cf', copy.cfValue(cf1024.effectiveMaxFreeMonthlyQueries.toLocaleString('en-US')));
    setText('kpi-aisearch', copy.cfSub(cf1024.customVsAiSearchMultiplier));
  }
}

function renderAdoptDrawer() {
  const d = t().adoptDrawer;
  setText('adopt-title', d.title);
  setText('adopt-subtitle', d.subtitle);
  els.closeAdoptBtn.setAttribute('aria-label', d.closeAria);
  setText('adopt-links-heading', d.linksHeading);
  setText('ref-astro-title', d.linkAstroFourfoldTitle);
  setText('ref-astro-desc', d.linkAstroFourfoldDesc);
  setText('ref-notes-title', d.linkFieldNotesTitle);
  setText('ref-notes-desc', d.linkFieldNotesDesc);
  setText('ref-adapter-title', d.linkAdapterTitle);
  setText('ref-adapter-desc', d.linkAdapterDesc);

  els.adoptSteps.innerHTML = d.steps
    .map(
      (step, idx) => `
      <div class="adopt-step-card">
        <div class="adopt-step-head">
          <div class="adopt-step-title">${escapeHtml(step.title)}</div>
          <button class="copy-btn" type="button" data-copy-idx="${idx}">${escapeHtml(d.copyBtn)}</button>
        </div>
        <p class="adopt-step-desc">${escapeHtml(step.description)}</p>
        <pre class="adopt-code"><code>${escapeHtml(step.code)}</code></pre>
      </div>
    `,
    )
    .join('');

  els.adoptSteps.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.copyIdx);
      const code = t().adoptDrawer.steps[idx]?.code ?? '';
      let copied = false;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(code);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = code;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        ta.remove();
      }
      if (copied) {
        btn.textContent = t().adoptDrawer.copiedBtn;
        btn.classList.add('copied');
        window.setTimeout(() => {
          btn.textContent = t().adoptDrawer.copyBtn;
          btn.classList.remove('copied');
        }, 1600);
      }
    });
  });
}

function openAdoptDrawer() {
  els.adoptBackdrop.hidden = false;
  els.adoptDrawer.hidden = false;
  els.closeAdoptBtn.focus();
}

function closeAdoptDrawer() {
  els.adoptBackdrop.hidden = true;
  els.adoptDrawer.hidden = true;
  els.openAdoptBtn.focus();
}

function applyStaticUiCopy() {
  const copy = t();
  document.documentElement.lang = copy.meta.htmlLang;
  document.title = copy.meta.title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', copy.meta.description);

  // Language toggle buttons
  els.langBtnZh.classList.toggle('active', STATE.lang === 'zh');
  els.langBtnEn.classList.toggle('active', STATE.lang === 'en');
  els.langBtnZh.setAttribute('aria-pressed', String(STATE.lang === 'zh'));
  els.langBtnEn.setAttribute('aria-pressed', String(STATE.lang === 'en'));
  els.langToggle.setAttribute('aria-label', copy.header.langAriaLabel);

  // Header
  setText('version-badge', copy.header.version);
  setText('header-subtitle', copy.header.subtitle);
  setText('open-adopt-btn', copy.header.adoptBtn);
  setText('link-github', copy.header.githubRepo);
  setText('link-landscape', copy.header.landscape);
  setText('link-story', copy.header.projectStory);

  // KPI aria & tabs
  const kpiGrid = document.getElementById('kpi-grid');
  if (kpiGrid) kpiGrid.setAttribute('aria-label', copy.kpis.ariaLabel);
  const tablist = document.getElementById('tablist');
  if (tablist) tablist.setAttribute('aria-label', copy.tabs.ariaLabel);
  setText('tab-btn-playground', copy.tabs.playground);
  setText('tab-btn-matrix', copy.tabs.matrix);
  setText('tab-btn-budget', copy.tabs.budget);
  setText('tab-btn-contracts', copy.tabs.contracts);

  // Tab 1: BYO-Markdown Workbench & Playground controls
  const pg = copy.playground;
  setText('byo-badge', pg.byo.badge);
  setText('byo-title', pg.byo.title);
  setText('byo-drop-prompt', pg.byo.dropPrompt);
  setText('byo-browse-btn', pg.byo.browseBtn);
  setText('byo-restore-btn', pg.byo.restoreBtn);
  setText('byo-raw-label', pg.byo.sizeRawLabel);
  setText('byo-gzip-label', pg.byo.sizeGzipLabel);
  setText('byo-ceiling-label', pg.byo.cfCeilingLabel);

  setText('label-preset-select', pg.presetLabel);
  setText('label-query-input', pg.queryLabel);
  els.queryInput.setAttribute('placeholder', pg.queryPlaceholder);
  setText('run-query-btn', pg.runBtn);
  setText('label-locale-select', pg.localeLabel);
  els.localeSelect.querySelector('option[value="auto"]').textContent = pg.localeAuto;
  els.localeSelect.querySelector('option[value="en"]').textContent = pg.localeEn;
  els.localeSelect.querySelector('option[value="zh-CN"]').textContent = pg.localeZh;
  setText('label-chunk-mode-select', pg.chunkModeLabel);
  for (const mode of ['heading', 'fixed', 'sliding']) {
    const opt = els.chunkModeSelect.querySelector(`option[value="${mode}"]`);
    if (opt) opt.textContent = pg.chunkModes[mode];
  }
  setText('label-chunk-select', pg.chunkLabel);
  setText('label-topk-select', pg.topKLabel);
  for (const k of [3, 5]) {
    const opt = els.topKSelect.querySelector(`option[value="${k}"]`);
    if (opt) opt.textContent = pg.topKOption(k);
  }

  if (STATE.summary) {
    const byChunk = STATE.summary.corpus.passagesByChunkSize;
    for (const size of [300, 600, 1200]) {
      const passages =
        STATE.customCorpus && Number(els.chunkSelect.value) === size
          ? STATE.customCorpus.artifacts.passages.length
          : (byChunk[size]?.passages ?? 0);
      const opt1 = els.chunkSelect.querySelector(`option[value="${size}"]`);
      if (opt1) {
        opt1.textContent = STATE.customCorpus && Number(els.chunkSelect.value) !== size
          ? `${size} ${STATE.lang === 'zh' ? '字符' : 'chars'}`
          : pg.chunkOption(size, passages);
      }
      const opt2 = els.matrixChunk.querySelector(`option[value="${size}"]`);
      if (opt2) opt2.textContent = copy.matrix.chunkOption(size, byChunk[size]?.passages ?? 0);
    }
  }

  setText('label-threshold-slider', pg.thresholdLabel);
  setText('label-current-path-select', pg.currentPathLabel);
  setText('label-tag-bypass', pg.tagBypassLabel);
  setText('label-pinning', pg.pinningLabel);
  setText('title-bm25', pg.strategies.bm25Title);
  setText('sub-bm25', pg.strategies.bm25Sub);
  setText('title-dense', pg.strategies.denseTitle);
  setText('sub-dense-prefix', pg.strategies.denseSubPrefix);
  setText('title-hybrid', pg.strategies.hybridTitle);
  setText('sub-hybrid', pg.strategies.hybridSub);
  setText('footnote-playground', pg.footnote);

  // Tab 2: Matrix
  const mx = copy.matrix;
  setText('label-matrix-split', mx.splitLabel);
  els.matrixSplit.querySelector('option[value="all"]').textContent = mx.splitAll;
  els.matrixSplit.querySelector('option[value="holdout"]').textContent = mx.splitHoldout;
  els.matrixSplit.querySelector('option[value="dev"]').textContent = mx.splitDev;
  setText('label-matrix-chunk', mx.chunkLabel);
  els.matrixChunk.querySelector('option[value="all"]').textContent = mx.chunkAll;
  setText('matrix-snapshot-badge', mx.snapshotBadge);
  setText('title-threshold-chart', mx.thresholdChartTitle);
  els.chartThreshold.setAttribute('aria-label', mx.thresholdChartAria);
  setText('legend-hybrid-hit', mx.legendHybridHit);
  setText('legend-dense-evid', mx.legendDenseEvid);
  setText('legend-oos-false', mx.legendOosFalse);
  setText('title-chunk-chart', mx.chunkChartTitle);
  els.chartChunk.setAttribute('aria-label', mx.chunkChartAria);
  setText('legend-passages', mx.legendPassages);
  setText('legend-gzip', mx.legendGzip);
  setText('th-m-chunk', mx.tableHeaders.chunk);
  setText('th-m-passages', mx.tableHeaders.passages);
  setText('th-m-gzip', mx.tableHeaders.gzip);
  setText('th-m-strategy', mx.tableHeaders.strategy);
  setText('th-m-gate', mx.tableHeaders.gate);
  setText('th-m-hit1', mx.tableHeaders.hit1);
  setText('th-m-recall3', mx.tableHeaders.recall3);
  setText('th-m-mrr5', mx.tableHeaders.mrr5);
  setText('th-m-ndcg5', mx.tableHeaders.ndcg5);
  setText('th-m-evid3', mx.tableHeaders.evid3);
  setText('th-m-oos', mx.tableHeaders.oosFalse);
  setText('th-m-abstain', mx.tableHeaders.abstainPrec);
  setText('footnote-matrix', mx.footnote);

  // Tab 3: Budget
  const bg = copy.budget;
  setText('title-budget-params', bg.paramsTitle);
  setText('b-preset-demo', bg.presetDemo);
  setText('b-preset-liyuk', bg.presetLiyuk);
  setText('b-preset-full', bg.presetFull);
  setText('label-b-passages', bg.passagesLabel);
  setText('label-b-dims', bg.dimsLabel);
  for (const d of [384, 768, 1024, 1536]) {
    const opt = els.bDims.querySelector(`option[value="${d}"]`);
    if (opt) opt.textContent = bg.dimOptions[d];
  }
  setText('label-b-new', bg.monthlyNewLabel);
  setText('label-b-queries', bg.monthlyQueriesLabel);
  setText('label-b-neurons', bg.neuronsLabel);
  setText('title-budget-gauges', bg.gaugesTitle);
  setText('title-budget-breakeven', bg.breakEvenTitle);
  els.chartBudget.setAttribute('aria-label', bg.breakEvenAria);
  setText('legend-budget-custom', bg.legendCustom);
  setText('legend-budget-aisearch', bg.legendAiSearch);
  setText('title-budget-dimtable', bg.dimTableTitle);
  setText('th-b-dims', bg.dimTableHeaders.dims);
  setText('th-b-stored', bg.dimTableHeaders.stored);
  setText('th-b-cap', bg.dimTableHeaders.capPct);
  setText('th-b-maxq', bg.dimTableHeaders.maxQ);
  setText('th-b-vsai', bg.dimTableHeaders.vsAi);
  setText('footnote-budget', bg.footnote);

  // Tab 4: Contracts
  const ct = copy.contracts;
  setText('contracts-title', ct.title);
  setText('contracts-subtitle', ct.subtitle);
  setText('run-contracts-btn', ct.rerunBtn);
  setText('footnote-contracts', ct.footnote);

  // Footer
  setText('footer-seed-note', copy.footer.seedNote);
  setText('footer-repo-link', copy.footer.repoLink);
  setText('footer-astro-link', copy.footer.astroLink);
  setText('footer-notes-link', copy.footer.fieldNotesLink);

  renderKpiCards();
  renderExampleChips();
  renderByoPanelState();
  renderPresetSelect(true);
  renderCurrentPathSelect(true);
  updatePresetDescription();
  renderAdoptDrawer();
}

function renderStrategyColumn(
  bodyEl,
  badgeEl,
  response,
  query,
  isDenseOrHybrid,
  topK = 3,
  peerAbstained = false,
) {
  const pg = t().playground;

  if (response.abstained || response.sources.length === 0) {
    if (isDenseOrHybrid) {
      badgeEl.className = 'badge badge-amber';
      badgeEl.textContent = pg.abstainedBadge;
      const bestScoreStr =
        response.bestVectorScore !== null ? response.bestVectorScore.toFixed(3) : 'N/A';
      const reasonText = pg.abstainedDenseReason(
        bestScoreStr,
        response.diagnostics.abstentionThreshold.toFixed(2),
      );
      bodyEl.innerHTML = `
        <div class="abstain-shield" role="status">
          <strong>${escapeHtml(pg.abstainedShieldTitle)}</strong>
          <div>${escapeHtml(reasonText)}</div>
        </div>
      `;
    } else {
      badgeEl.className = 'badge';
      badgeEl.textContent = pg.bm25EmptyBadge;
      bodyEl.innerHTML = `
        <div class="abstain-box abstain-box-neutral">
          <strong>${escapeHtml(pg.abstainedBm25Title)}</strong>
          <div>${escapeHtml(pg.abstainedBm25Reason)}</div>
        </div>
      `;
    }
    return;
  }

  badgeEl.className = peerAbstained ? 'badge badge-amber' : 'badge badge-emerald';
  badgeEl.textContent = pg.hitCountBadge(response.sources.length, response.decision);

  const falseAlarmHtml = peerAbstained
    ? `<div class="bm25-false-alarm-note">${escapeHtml(pg.bm25FalseAlarmNote)}</div>`
    : '';

  const cardsHtml = response.sources
    .slice(0, topK)
    .map((hit, idx) => {
      const scoreParts = [];
      if (hit.bm25Score !== undefined) {
        scoreParts.push(`${pg.scoreLabels.bm25} ${hit.bm25Score.toFixed(1)}`);
      }
      if (hit.vectorScore !== undefined) {
        scoreParts.push(`${pg.scoreLabels.cos} ${hit.vectorScore.toFixed(2)}`);
      }
      if (scoreParts.length === 0 && hit.rrfScore !== undefined) {
        scoreParts.push(`${pg.scoreLabels.rrf} ${hit.rrfScore.toFixed(3)}`);
      }
      if (scoreParts.length === 0) {
        scoreParts.push(`${pg.scoreLabels.score} ${hit.score.toFixed(2)}`);
      }

      const crumb = hit.headingPath?.length ? hit.headingPath.join(' › ') : hit.headingId;
      const headingPrefix = hit.headingPath?.length ? `${hit.headingPath.join(' / ')}\n` : '';
      const cleanExcerpt =
        headingPrefix && hit.matchedPassage.startsWith(headingPrefix)
          ? hit.matchedPassage.slice(headingPrefix.length)
          : hit.matchedPassage;
      const reasonLabel = pg.matchReasons[hit.matchReason] ?? hit.matchReason;
      const isExternalBlogLink = !STATE.customCorpus && String(hit.url || '').startsWith('/');
      const titleHtml = isExternalBlogLink
        ? `<a class="hit-title hit-title-link" href="https://liyuk.com${escapeHtml(hit.url)}" target="_blank" rel="noreferrer">${escapeHtml(hit.title)} <span class="hit-ext-arrow" aria-hidden="true">&#8599;</span></a>`
        : `<div class="hit-title">${escapeHtml(hit.title)}</div>`;
      return `
        <div class="hit-card ${idx === 0 ? 'rank-1' : ''}">
          <div class="hit-top">
            <span class="hit-rank">#${idx + 1} · ${escapeHtml(reasonLabel)}</span>
            <span class="badge">${escapeHtml(scoreParts.join(' · '))}</span>
          </div>
          ${titleHtml}
          <div class="hit-section">&sect; ${escapeHtml(crumb)}</div>
          <p class="hit-excerpt">${highlightMatches(cleanExcerpt.slice(0, 280), query)}</p>
          <div class="hit-tech-meta">
            <span>${escapeHtml(hit.url)}</span>
            <span>sha256:${escapeHtml((hit.contentHash || '').slice(0, 8))}</span>
          </div>
        </div>
      `;
    })
    .join('');

  bodyEl.innerHTML = `${falseAlarmHtml}${cardsHtml}`;
}

function renderPlaygroundResults(bm25Res, denseRes, hybridRes, query, locale, elapsedMs, topK) {
  const pg = t().playground;
  const termsHtml = hybridRes.diagnostics.queryTerms.length
    ? hybridRes.diagnostics.queryTerms
        .slice(0, 12)
        .map((tok) => `<span class="token-chip">${escapeHtml(tok)}</span>`)
        .join('')
    : `<span class="token-chip">${escapeHtml(pg.telemetryDeictic)}</span>`;

  els.telemetryTokens.innerHTML = `<strong>${escapeHtml(pg.telemetryLocale)}</strong> <span class="badge badge-cobalt">${escapeHtml(pg.localeTag(locale))}</span> <strong>${escapeHtml(pg.telemetryTokens)}</strong> ${termsHtml}`;
  const bestCos =
    hybridRes.bestVectorScore !== null ? hybridRes.bestVectorScore.toFixed(3) : 'N/A';
  const decisionLabel = pg.decisions[hybridRes.decision] ?? hybridRes.decision;
  els.telemetryDecision.innerHTML = `
    <span>${escapeHtml(pg.telemetryBestCosine)} <strong>${bestCos}</strong></span>
    <span class="badge ${hybridRes.abstained ? 'badge-amber' : 'badge-emerald'}">${escapeHtml(decisionLabel)}</span>
    <span class="badge">${elapsedMs} ${escapeHtml(pg.msUnit)}</span>
  `;

  const bothVectorAbstained =
    (denseRes.abstained || denseRes.sources.length === 0) &&
    (hybridRes.abstained || hybridRes.sources.length === 0);

  renderStrategyColumn(els.bodyBm25, els.badgeBm25, bm25Res, query, false, topK, bothVectorAbstained);
  renderStrategyColumn(els.bodyDense, els.badgeDense, denseRes, query, true, topK, false);
  renderStrategyColumn(els.bodyHybrid, els.badgeHybrid, hybridRes, query, true, topK, false);
  renderExampleChips();
}

async function handleByoFiles(fileList) {
  const pg = t().playground;
  const files = [...(fileList ?? [])];
  if (files.length === 0) return;

  const rawInputs = await Promise.all(
    files.map(async (f) => ({
      name: f.name,
      path: f.webkitRelativePath || f.name,
      content: await f.text(),
    })),
  );

  const chunkSize = Number(els.chunkSelect.value) || 300;
  const chunkMode = els.chunkModeSelect.value || 'heading';
  const bundle = await ingestBrowserMarkdownFiles(rawInputs, {
    chunkMode,
    chunkSize,
    embedder: STATE.embedder,
  });

  if (bundle.documents.length === 0) {
    setByoFeedback(pg.byo.errorNoSupported, true);
    return;
  }
  if (bundle.artifacts.passages.length === 0) {
    setByoFeedback(pg.byo.errorNoPassages, true);
    return;
  }

  STATE.customRawFiles = rawInputs;
  STATE.customCorpus = bundle;
  els.localeSelect.value = 'auto';
  setByoFeedback(bundle.skippedFiles.length > 0 ? pg.byo.skippedNote(bundle.skippedFiles.length) : '');

  // If the query still equals one of the sample benchmark presets, switch to a query derived from the first dropped doc
  const currentQ = els.queryInput.value.trim();
  const matchesSamplePreset =
    !currentQ || (STATE.summary?.evalCases.some((c) => c.question.trim() === currentQ) ?? false);
  if (matchesSamplePreset && bundle.documents[0]) {
    const firstDoc = bundle.documents[0];
    const seedText = firstDoc.title || firstDoc.body.slice(0, 80);
    els.queryInput.value = seedText.slice(0, 80).trim();
  }

  applyStaticUiCopy();
  renderCurrentPathSelect(false);
  await runPlaygroundQuery();
}

async function rechunkByoCorpus() {
  if (!STATE.customCorpus || STATE.customRawFiles.length === 0) return;
  const chunkSize = Number(els.chunkSelect.value) || 300;
  const chunkMode = els.chunkModeSelect.value || 'heading';
  STATE.customCorpus = await ingestBrowserMarkdownFiles(STATE.customRawFiles, {
    chunkMode,
    chunkSize,
    embedder: STATE.embedder,
  });
  applyStaticUiCopy();
  await runPlaygroundQuery();
}

async function restoreSampleCorpus() {
  STATE.customCorpus = null;
  STATE.customRawFiles = [];
  els.byoFileInput.value = '';
  els.chunkModeSelect.value = 'heading';
  els.localeSelect.value = 'auto';
  setByoFeedback('');

  applyStaticUiCopy();

  if (STATE.summary) {
    const defaultId = STATE.lang === 'zh' ? 'dev-zh-01' : 'dev-en-01';
    const defaultCase =
      STATE.summary.evalCases.find((c) => c.id === defaultId) ?? STATE.summary.evalCases[0];
    if (defaultCase) {
      els.presetSelect.value = defaultCase.id;
      els.queryInput.value = defaultCase.question;
    }
    els.currentPathSelect.value = '';
    updatePresetDescription();
  }
  await runPlaygroundQuery();
}

async function runPlaygroundQuery() {
  const query = els.queryInput.value.trim();
  if (!query) return;

  updatePresetDescription();

  const chunkSize = Number(els.chunkSelect.value);
  const topK = Number(els.topKSelect.value) || 3;
  const threshold = Number(els.thresholdSlider.value);
  els.thresholdVal.textContent = threshold.toFixed(2);
  document.querySelectorAll('.gate-label').forEach((el) => {
    el.textContent = threshold.toFixed(2);
  });

  const corpus = STATE.customCorpus ?? (await loadCorpusChunk(chunkSize));
  const locale = detectLocaleFromQuery(query);
  const currentPath = els.currentPathSelect.value || undefined;
  const pinCurrentPage = els.togglePinning.checked;
  const enableBypass = els.toggleTagBypass.checked;

  const t0 = performance.now();
  const [queryVector] = await STATE.embedder.embed([query]);
  const deps = {
    index: corpus.index,
    contextsByUrl: corpus.contextsByUrl,
    denseEntries: corpus.denseEntries,
    embedder: STATE.embedder,
    expectedHashes: corpus.expectedHashes,
    queryVector,
  };

  const [bm25Res, denseRes, hybridRes] = await Promise.all([
    retrieveWithContracts(
      {
        query,
        locale,
        strategy: 'bm25',
        limit: topK,
        currentPath,
        pinCurrentPage,
        enableTagBypass: enableBypass,
        enableShortTopicBypass: enableBypass,
      },
      deps,
    ),
    retrieveWithContracts(
      {
        query,
        locale,
        strategy: 'dense',
        abstentionThreshold: threshold,
        limit: topK,
        currentPath,
        pinCurrentPage,
        enableTagBypass: enableBypass,
        enableShortTopicBypass: enableBypass,
      },
      deps,
    ),
    retrieveWithContracts(
      {
        query,
        locale,
        strategy: 'hybrid-rrf',
        abstentionThreshold: threshold,
        limit: topK,
        currentPath,
        pinCurrentPage,
        enableTagBypass: enableBypass,
        enableShortTopicBypass: enableBypass,
      },
      deps,
    ),
  ]);
  const elapsedMs = (performance.now() - t0).toFixed(1);

  STATE.lastPlaygroundArgs = { bm25Res, denseRes, hybridRes, query, locale, elapsedMs, topK };
  renderPlaygroundResults(bm25Res, denseRes, hybridRes, query, locale, elapsedMs, topK);
}

function renderMatrixView() {
  if (!STATE.summary) return;
  const mx = t().matrix;
  const split = els.matrixSplit.value;
  const chunkFilter = els.matrixChunk.value;
  const rows = STATE.summary.matrices[split].filter(
    (r) => chunkFilter === 'all' || String(r.chunkSize) === chunkFilter,
  );

  const warningText = rows[0]?.metrics?.provenanceWarnings?.[0] ?? '';
  if (warningText) {
    els.matrixWarning.hidden = false;
    els.matrixWarning.textContent = mx.provenanceWarning;
  } else {
    els.matrixWarning.hidden = true;
  }

  els.matrixTbody.innerHTML = rows
    .map((row) => {
      const m = row.metrics;
      const highlight =
        row.strategy === 'hybrid-rrf' &&
        Math.abs(row.abstentionThreshold - 0.6) < 0.001 &&
        row.chunkSize === 300;
      const gateStr = row.strategy === 'bm25' ? '—' : row.abstentionThreshold.toFixed(2);
      const strategyLabel = mx.strategyNames[row.strategy] ?? row.strategy;
      return `
        <tr class="${highlight ? 'highlight-row' : ''}">
          <td>${row.chunkSize}</td>
          <td>${row.passages}</td>
          <td>${row.gzipKB.toFixed(1)}</td>
          <td class="left">${escapeHtml(strategyLabel)}</td>
          <td>${gateStr}</td>
          <td>${m.hitAt1Count}/${m.inScopeCount} (${(m.hitAt1Rate * 100).toFixed(1)}%)</td>
          <td>${(m.recallAt3 * 100).toFixed(1)}%</td>
          <td>${m.mrrAt5.toFixed(3)}</td>
          <td>${m.ndcgAt5.toFixed(3)}</td>
          <td>${(m.passageEvidenceHitAt3 * 100).toFixed(1)}%</td>
          <td>${(m.outOfScopeFalseRetrievalRate * 100).toFixed(1)}%</td>
          <td>${(m.abstentionPrecision * 100).toFixed(1)}%</td>
        </tr>
      `;
    })
    .join('');

  renderThresholdChart(STATE.summary.matrices[split]);
  renderChunkChart(STATE.summary.corpus.passagesByChunkSize);
}

function renderThresholdChart(rows) {
  const hybridRows = rows.filter((r) => r.chunkSize === 300 && r.strategy === 'hybrid-rrf');
  const denseRows = rows.filter((r) => r.chunkSize === 300 && r.strategy === 'dense');
  if (hybridRows.length === 0) return;

  const W = 640;
  const H = 215;
  const pad = { l: 42, r: 22, t: 16, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;

  const xFor = (i, n) => pad.l + (i / Math.max(1, n - 1)) * plotW;
  const yFor = (pct) => pad.t + (1 - pct / 100) * plotH;

  const polyline = (points, color) =>
    `<polyline fill="none" stroke="${color}" stroke-width="2.5" points="${points.join(' ')}" />`;

  const gridLines = [0, 25, 50, 75, 100]
    .map((pct) => {
      const y = yFor(pct);
      return `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3" />
              <text x="${pad.l - 6}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#64748b">${pct}%</text>`;
    })
    .join('');

  const xLabels = hybridRows
    .map((r, i) => {
      const x = xFor(i, hybridRows.length);
      return `<text x="${x}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="#475569">${r.abstentionThreshold.toFixed(2)}</text>`;
    })
    .join('');

  const hPts = hybridRows.map((r, i) => `${xFor(i, hybridRows.length)},${yFor(r.metrics.hitAt1Rate * 100)}`);
  const dPts = denseRows.map((r, i) => `${xFor(i, denseRows.length)},${yFor(r.metrics.passageEvidenceHitAt3 * 100)}`);
  const oPts = hybridRows.map((r, i) => `${xFor(i, hybridRows.length)},${yFor(r.metrics.outOfScopeFalseRetrievalRate * 100)}`);

  const gateIdx = hybridRows.findIndex((r) => Math.abs(r.abstentionThreshold - 0.6) < 0.01);
  const gateLine =
    gateIdx >= 0
      ? `<line x1="${xFor(gateIdx, hybridRows.length)}" y1="${pad.t}" x2="${xFor(gateIdx, hybridRows.length)}" y2="${H - pad.b}" stroke="#047857" stroke-dasharray="4,3" stroke-width="1.5" />`
      : '';

  els.chartThreshold.innerHTML = `${gridLines}${gateLine}${polyline(hPts, '#047857')}${polyline(dPts, '#1d4ed8')}${polyline(oPts, '#b91c1c')}${xLabels}`;
}

function renderChunkChart(byChunk) {
  const unit = t().matrix.chunkUnit;
  const sizes = [300, 600, 1200];
  const W = 460;
  const H = 215;
  const pad = { l: 42, r: 18, t: 20, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const maxPassages = Math.max(...sizes.map((s) => byChunk[s].passages), 500);

  const bars = sizes
    .map((size, i) => {
      const item = byChunk[size];
      const groupX = pad.l + (i + 0.18) * (plotW / sizes.length);
      const barW = 36;
      const hPass = (item.passages / maxPassages) * plotH;
      const hGzip = (item.gzipKB / 300) * plotH;
      const yPass = pad.t + plotH - hPass;
      const yGzip = pad.t + plotH - hGzip;
      return `
        <rect x="${groupX}" y="${yPass}" width="${barW}" height="${hPass}" rx="4" fill="#1d4ed8" />
        <text x="${groupX + barW / 2}" y="${yPass - 5}" text-anchor="middle" font-size="10.5" fill="#1d4ed8" font-weight="700">${item.passages}</text>
        <rect x="${groupX + barW + 8}" y="${yGzip}" width="${barW}" height="${hGzip}" rx="4" fill="#047857" />
        <text x="${groupX + barW * 1.5 + 8}" y="${yGzip - 5}" text-anchor="middle" font-size="10.5" fill="#047857" font-weight="700">${item.gzipKB.toFixed(0)}KB</text>
        <text x="${groupX + barW + 4}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#475569">${size}${escapeHtml(unit)}</text>
      `;
    })
    .join('');

  els.chartChunk.innerHTML = `<line x1="${pad.l}" y1="${pad.t + plotH}" x2="${W - pad.r}" y2="${pad.t + plotH}" stroke="#cbd5e1" />${bars}`;
}

function renderBudgetView() {
  const bg = t().budget;
  const passages = Number(els.bPassages.value);
  const dimensions = Number(els.bDims.value);
  const monthlyNewPassages = Number(els.bNew.value);
  const expectedMonthlyQueries = Number(els.bQueries.value);
  const neuronsPerQuery = Number(els.bNeurons.value);

  els.bPassagesVal.textContent = passages.toLocaleString('en-US');
  els.bNewVal.textContent = monthlyNewPassages.toLocaleString('en-US');
  els.bQueriesVal.textContent = expectedMonthlyQueries.toLocaleString('en-US');
  els.bNeuronsVal.textContent = String(neuronsPerQuery);

  const report = simulateCloudflareBudget({
    passages,
    dimensions,
    monthlyNewPassages,
    expectedMonthlyQueries,
    neuronsPerQuery,
  });

  const queriedDimsUsed =
    report.storedDimensions +
    monthlyNewPassages * dimensions +
    expectedMonthlyQueries * dimensions;
  const queriedPct = Math.min(100, (queriedDimsUsed / 30_000_000) * 100);

  const gauges = [
    {
      title: bg.gaugeStoredTitle,
      pct: report.storageUtilizationPct,
      meta: bg.gaugeStoredMeta(
        report.projectedStoredDimensions.toLocaleString('en-US'),
        report.float32StorageMiB,
      ),
    },
    {
      title: bg.gaugeQueriedTitle,
      pct: Number(queriedPct.toFixed(1)),
      meta: bg.gaugeQueriedMeta(
        queriedDimsUsed.toLocaleString('en-US'),
        report.maxMonthlyQueriesByVectorize.toLocaleString('en-US'),
      ),
    },
    {
      title: bg.gaugeNeuronsTitle,
      pct: report.dailyNeuronsPct,
      meta: bg.gaugeNeuronsMeta(
        report.dailyWorkersAiNeurons,
        report.maxMonthlyQueriesByNeurons.toLocaleString('en-US'),
      ),
    },
    {
      title: bg.gaugeWorkersTitle,
      pct: report.dailyWorkersRequestPct,
      meta: bg.gaugeWorkersMeta(report.dailyWorkersRequests.toLocaleString('en-US')),
    },
  ];

  els.budgetGauges.innerHTML = gauges
    .map((g) => {
      const clamped = Math.min(100, g.pct);
      const cls = g.pct >= 95 ? 'danger' : g.pct >= 70 ? 'warn' : '';
      return `
        <div class="gauge-card">
          <div class="gauge-top">
            <span>${escapeHtml(g.title)}</span>
            <span>${g.pct.toFixed(1)}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${cls}" style="width:${clamped}%"></div>
          </div>
          <div class="gauge-meta">${escapeHtml(g.meta)}</div>
        </div>
      `;
    })
    .join('');

  const limitingFactorLabel = bg.limitingFactors[report.limitingFactor] ?? report.limitingFactor;
  els.budgetBanner.className = `budget-summary-banner ${report.withinAllFreeLimits ? '' : 'over'}`;
  els.budgetBanner.innerHTML = `
    <div>
      <strong>${escapeHtml(report.withinAllFreeLimits ? bg.bannerFits : bg.bannerExceeds)}</strong> ·
      ${bg.bannerMaxCap(report.effectiveMaxFreeMonthlyQueries.toLocaleString('en-US'), report.customVsAiSearchMultiplier)} ·
      ${bg.bannerBottleneck(escapeHtml(limitingFactorLabel))}
    </div>
    <div>
      ${bg.bannerBill(report.estimatedCustomMonthlyCostUsd.toFixed(2), report.estimatedAiSearchMonthlyCostUsd.toFixed(2))}
    </div>
  `;

  const dimRows = [384, 768, 1024, 1536].map((d) =>
    simulateCloudflareBudget({ passages, dimensions: d, monthlyNewPassages, expectedMonthlyQueries, neuronsPerQuery }),
  );
  els.budgetDimsTbody.innerHTML = dimRows
    .map(
      (r) => `
      <tr class="${r.input.dimensions === dimensions ? 'highlight-row' : ''}">
        <td class="left">${escapeHtml(bg.dimValue(r.input.dimensions))}</td>
        <td>${r.storedDimensions.toLocaleString('en-US')}</td>
        <td>${r.storageUtilizationPct.toFixed(1)}%</td>
        <td>${r.effectiveMaxFreeMonthlyQueries.toLocaleString('en-US')}</td>
        <td>${r.customVsAiSearchMultiplier}×</td>
      </tr>
    `,
    )
    .join('');

  renderBudgetBreakEvenChart(passages, dimensions, monthlyNewPassages, neuronsPerQuery);
}

function renderBudgetBreakEvenChart(passages, dimensions, monthlyNewPassages, neuronsPerQuery) {
  const W = 640;
  const H = 145;
  const pad = { l: 46, r: 22, t: 12, b: 24 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const steps = [1000, 5000, 10000, 20000, 30000, 45000, 60000];

  const points = steps.map((q) =>
    simulateCloudflareBudget({
      passages,
      dimensions,
      monthlyNewPassages,
      expectedMonthlyQueries: q,
      neuronsPerQuery,
    }),
  );
  const maxUsd = Math.max(45, ...points.map((p) => p.estimatedAiSearchMonthlyCostUsd));
  const xFor = (i) => pad.l + (i / (steps.length - 1)) * plotW;
  const yFor = (usd) => pad.t + (1 - usd / maxUsd) * plotH;

  const grid = [0, 15, 30, 45]
    .filter((v) => v <= maxUsd + 1)
    .map((usd) => {
      const y = yFor(usd);
      return `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#e5e7eb" stroke-dasharray="3,3" />
              <text x="${pad.l - 6}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#6b7280">$${usd}</text>`;
    })
    .join('');

  const customPts = points.map((p, i) => `${xFor(i)},${yFor(p.estimatedCustomMonthlyCostUsd)}`);
  const aiPts = points.map((p, i) => `${xFor(i)},${yFor(p.estimatedAiSearchMonthlyCostUsd)}`);
  const labels = steps
    .map(
      (q, i) =>
        `<text x="${xFor(i)}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="#4b5563">${q / 1000}k</text>`,
    )
    .join('');

  els.chartBudget.innerHTML = `
    ${grid}
    <polyline fill="none" stroke="#047857" stroke-width="2.5" points="${customPts.join(' ')}" />
    <polyline fill="none" stroke="#b45309" stroke-width="2.5" points="${aiPts.join(' ')}" />
    ${labels}
  `;
}

async function runLiveContractsUI() {
  if (!STATE.summary) return;
  const ct = t().contracts;
  const corpus = await loadCorpusChunk(300);
  const deps = {
    index: corpus.index,
    contextsByUrl: corpus.contextsByUrl,
    denseEntries: corpus.denseEntries,
    embedder: STATE.embedder,
    expectedHashes: corpus.expectedHashes,
  };

  const cases = STATE.summary.evalCases;
  const contracts = [];

  // 1. Current page
  const cpCases = cases.filter((c) => c.kind === 'current-page');
  const cpDetails = [];
  let cpPass = 0;
  for (const item of cpCases) {
    const res = await retrieveWithContracts(
      { query: item.question, locale: item.locale, currentPath: item.currentPath, pinCurrentPage: true },
      deps,
    );
    const ok = res.decision === 'current-page-pinning' && res.sources[0]?.url === item.expectedUrl;
    if (ok) cpPass += 1;
    const urlStr = res.sources[0]?.url ?? 'none';
    cpDetails.push(
      ok
        ? ct.detailCurrentPagePass(item.id, res.decision, urlStr)
        : ct.detailCurrentPageFail(item.id, res.decision, urlStr),
    );
  }
  const badCp = await retrieveWithContracts(
    { query: 'What does this article say?', locale: 'en', currentPath: '/writing/invalid-slug/' },
    deps,
  );
  const badOk = badCp.abstained && badCp.sources.length === 0;
  if (badOk) cpPass += 1;
  cpDetails.push(badOk ? ct.detailInvalidPathPass : ct.detailInvalidPathFail);
  contracts.push({
    name: 'current-page',
    passed: cpPass === cpCases.length + 1,
    passedAssertions: cpPass,
    totalAssertions: cpCases.length + 1,
    details: cpDetails,
  });

  // 2. Tag browse
  const tagCases = cases.filter((c) => c.kind === 'tag-browse');
  const tagDetails = [];
  let tagPass = 0;
  for (const item of tagCases) {
    const res = await retrieveWithContracts(
      { query: item.question, locale: item.locale, abstentionThreshold: 0.78, enableTagBypass: true },
      deps,
    );
    const ok = !res.abstained && res.sources.some((s) => item.relevantUrls.includes(s.url));
    if (ok) tagPass += 1;
    tagDetails.push(
      ok
        ? ct.detailTagPass(item.id, item.question, res.decision)
        : ct.detailTagFail(item.id, item.question, res.decision),
    );
  }
  contracts.push({
    name: 'tag-browse',
    passed: tagPass === tagCases.length,
    passedAssertions: tagPass,
    totalAssertions: tagCases.length,
    details: tagDetails,
  });

  // 3. Short-topic
  const shortCases = cases.filter((c) => c.kind === 'short-topic');
  const shortDetails = [];
  let shortPass = 0;
  for (const item of shortCases) {
    const res = await retrieveWithContracts(
      {
        query: item.question,
        locale: item.locale,
        abstentionThreshold: 0.78,
        enableShortTopicBypass: true,
        minMatchingTerms: 2,
      },
      deps,
    );
    const ok = !res.abstained && res.sources.some((s) => item.relevantUrls.includes(s.url));
    if (ok) shortPass += 1;
    shortDetails.push(
      ok
        ? ct.detailShortPass(item.id, item.question, res.decision)
        : ct.detailShortFail(item.id, item.question, res.decision),
    );
  }
  contracts.push({
    name: 'short-topic',
    passed: shortPass === shortCases.length,
    passedAssertions: shortPass,
    totalAssertions: shortCases.length,
    details: shortDetails,
  });

  // 4. Stale hash & outage fallback
  const probe = cases.find((c) => c.kind === 'in-scope' && c.locale === 'en');
  const poisonedHashes = new Map([...corpus.expectedHashes.keys()].map((k) => [k, 'stale-hash']));
  const driftRes = await retrieveWithContracts(
    { query: probe.question, locale: probe.locale, strategy: 'hybrid-rrf' },
    { ...deps, expectedHashes: poisonedHashes },
  );
  const outageRes = await retrieveWithContracts(
    { query: probe.question, locale: probe.locale, strategy: 'hybrid-rrf' },
    {
      ...deps,
      embedder: {
        provider: 'mock',
        model: '503',
        dimensions: 256,
        fingerprint: 'mock/503@256',
        async embed() {
          throw new Error('503 Outage');
        },
      },
    },
  );
  const driftOk = driftRes.decision === 'stale-hash-fallback' && driftRes.staleDroppedCount > 0 && driftRes.sources.length > 0;
  const outageOk = outageRes.decision === 'vector-outage-fallback' && outageRes.sources.length > 0;
  contracts.push({
    name: 'hash-drift-fallback',
    passed: driftOk && outageOk,
    passedAssertions: Number(driftOk) + Number(outageOk),
    totalAssertions: 2,
    details: [
      driftOk
        ? ct.detailDriftPass(driftRes.staleDroppedCount)
        : ct.detailDriftFail(driftRes.staleDroppedCount),
      outageOk ? ct.detailOutagePass(outageRes.sources[0]?.url ?? '') : ct.detailOutageFail,
    ],
  });

  els.contractsGrid.innerHTML = contracts
    .map(
      (c) => `
      <article class="contract-card">
        <div class="contract-head">
          <strong>${escapeHtml(ct.names[c.name] ?? c.name)}</strong>
          <span class="badge ${c.passed ? 'badge-emerald' : 'badge-red'}">${escapeHtml(c.passed ? ct.statusPass : ct.statusFail)} · ${c.passedAssertions}/${c.totalAssertions}</span>
        </div>
        <ul class="contract-list">
          ${c.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
        </ul>
      </article>
    `,
    )
    .join('');
}

async function switchUiLang(nextLang) {
  const target = nextLang === 'zh' ? 'zh' : 'en';
  if (STATE.lang === target) return;
  const prevLang = STATE.lang;
  STATE.lang = target;

  const url = new URL(window.location.href);
  url.searchParams.set('lang', target);
  window.history.replaceState({}, '', url);

  // Switch default query OR active example chip to its counterpart in the target language
  if (STATE.summary && !STATE.customCorpus) {
    const currentQ = els.queryInput.value.trim();
    const prevChips = UI_COPY[prevLang].playground.exampleChips;
    const nextChips = UI_COPY[target].playground.exampleChips;
    const matchedChipIdx = prevChips.findIndex((c) => c.query.trim() === currentQ);

    if (matchedChipIdx !== -1 && nextChips[matchedChipIdx]) {
      const nextChipQuery = nextChips[matchedChipIdx].query;
      els.queryInput.value = nextChipQuery;
      els.localeSelect.value = 'auto';
      const matchCase = STATE.summary.evalCases.find((c) => c.question.trim() === nextChipQuery.trim());
      if (matchCase) {
        els.presetSelect.value = matchCase.id;
      }
    } else {
      const prevDefaultId = prevLang === 'zh' ? 'dev-zh-01' : 'dev-en-01';
      const nextDefaultId = target === 'zh' ? 'dev-zh-01' : 'dev-en-01';
      const prevDefault = STATE.summary.evalCases.find((c) => c.id === prevDefaultId);
      const nextDefault = STATE.summary.evalCases.find((c) => c.id === nextDefaultId);
      if (
        prevDefault &&
        nextDefault &&
        els.presetSelect.value === prevDefaultId &&
        currentQ === prevDefault.question.trim()
      ) {
        els.presetSelect.value = nextDefault.id;
        els.queryInput.value = nextDefault.question;
        els.localeSelect.value = 'auto';
      }
    }
  }

  applyStaticUiCopy();
  renderMatrixView();
  renderBudgetView();
  if (STATE.summary) {
    await runPlaygroundQuery();
    await runLiveContractsUI();
  }
}

async function init() {
  const res = await fetch('./data/demo-summary.json');
  STATE.summary = await res.json();

  // Sync budget presets & initial slider from real-corpus passage counts
  const p300 = STATE.summary.corpus.passagesByChunkSize[300]?.passages ?? 4224;
  const p600 = STATE.summary.corpus.passagesByChunkSize[600]?.passages ?? 1904;
  const bDemo = document.getElementById('b-preset-demo');
  const bLiyuk = document.getElementById('b-preset-liyuk');
  if (bDemo) bDemo.dataset.passages = String(p300);
  if (bLiyuk) bLiyuk.dataset.passages = String(p600);
  els.bPassages.value = String(p300);

  applyStaticUiCopy();

  // Set default query to relatable real-world gifting question matching UI language
  const defaultId = STATE.lang === 'zh' ? 'dev-zh-01' : 'dev-en-01';
  const defaultCase =
    STATE.summary.evalCases.find((c) => c.id === defaultId) ?? STATE.summary.evalCases[0];
  els.presetSelect.value = defaultCase.id;
  els.queryInput.value = defaultCase.question;
  els.localeSelect.value = 'auto';
  updatePresetDescription();
  renderExampleChips();

  // Bind UI events
  els.langBtnZh.addEventListener('click', () => switchUiLang('zh'));
  els.langBtnEn.addEventListener('click', () => switchUiLang('en'));

  els.openAdoptBtn.addEventListener('click', openAdoptDrawer);
  els.closeAdoptBtn.addEventListener('click', closeAdoptDrawer);
  els.adoptBackdrop.addEventListener('click', closeAdoptDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.adoptDrawer.hidden) {
      closeAdoptDrawer();
    }
  });

  // BYO-Markdown Dropzone & File Selection
  els.byoBrowseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    els.byoFileInput.click();
  });
  els.byoDropzone.addEventListener('click', () => {
    els.byoFileInput.click();
  });
  els.byoDropzone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.byoFileInput.click();
    }
  });
  els.byoFileInput.addEventListener('change', (e) => {
    handleByoFiles(e.target.files);
  });
  els.byoDropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.byoDropzone.classList.add('drag-active');
  });
  els.byoDropzone.addEventListener('dragleave', () => {
    els.byoDropzone.classList.remove('drag-active');
  });
  els.byoDropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.byoDropzone.classList.remove('drag-active');
    if (e.dataTransfer?.files?.length) {
      handleByoFiles(e.dataTransfer.files);
    }
  });
  els.byoRestoreBtn.addEventListener('click', restoreSampleCorpus);

  els.tabs.forEach((btn) =>
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.tab);
    }),
  );

  els.presetSelect.addEventListener('change', () => {
    if (STATE.customCorpus) return;
    const picked = STATE.summary.evalCases.find((c) => c.id === els.presetSelect.value);
    if (!picked) return;
    els.queryInput.value = picked.question;
    els.localeSelect.value = picked.locale;
    els.currentPathSelect.value = picked.currentPath ?? '';
    runPlaygroundQuery();
  });

  els.runBtn.addEventListener('click', runPlaygroundQuery);
  els.queryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runPlaygroundQuery();
  });
  els.localeSelect.addEventListener('change', runPlaygroundQuery);
  els.chunkModeSelect.addEventListener('change', () => {
    if (STATE.customCorpus) {
      rechunkByoCorpus();
    } else {
      els.chunkModeSelect.value = 'heading';
      runPlaygroundQuery();
    }
  });
  els.chunkSelect.addEventListener('change', () => {
    if (STATE.customCorpus) {
      rechunkByoCorpus();
    } else {
      runPlaygroundQuery();
    }
  });
  els.topKSelect.addEventListener('change', runPlaygroundQuery);
  els.thresholdSlider.addEventListener('input', runPlaygroundQuery);
  els.currentPathSelect.addEventListener('change', runPlaygroundQuery);
  els.toggleTagBypass.addEventListener('change', runPlaygroundQuery);
  els.togglePinning.addEventListener('change', runPlaygroundQuery);

  els.matrixSplit.addEventListener('change', renderMatrixView);
  els.matrixChunk.addEventListener('change', renderMatrixView);

  [els.bPassages, els.bDims, els.bNew, els.bQueries, els.bNeurons].forEach((el) =>
    el.addEventListener('input', renderBudgetView),
  );
  document.querySelectorAll('.budget-preset').forEach((btn) =>
    btn.addEventListener('click', () => {
      els.bPassages.value = btn.dataset.passages;
      els.bDims.value = btn.dataset.dims;
      renderBudgetView();
    }),
  );

  els.runContractsBtn.addEventListener('click', runLiveContractsUI);

  const initialTab = new URLSearchParams(window.location.search).get('tab') || 'playground';
  setActiveTab(initialTab);

  renderMatrixView();
  renderBudgetView();
  await runPlaygroundQuery();
  await runLiveContractsUI();
}

init();
