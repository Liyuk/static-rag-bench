import { buildCanonicalPassageText } from './lib/corpus/chunker.js';
import { tokenizeUnique } from './lib/corpus/tokenizer.js';
import { DeterministicBilingualEmbedder } from './lib/retrieval/embedders.js';
import { retrieveWithContracts } from './lib/retrieval/router.js';
import { simulateCloudflareBudget } from './lib/bench/budget.js';

const STATE = {
  summary: null,
  corpusCache: new Map(),
  embedder: new DeterministicBilingualEmbedder(256),
  activeTab: 'playground',
};

const els = {
  tabs: [...document.querySelectorAll('.tab-btn')],
  panels: [...document.querySelectorAll('.panel')],
  presetSelect: document.getElementById('preset-select'),
  queryInput: document.getElementById('query-input'),
  runBtn: document.getElementById('run-query-btn'),
  localeSelect: document.getElementById('locale-select'),
  chunkSelect: document.getElementById('chunk-select'),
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

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function detectLocaleFromQuery(query) {
  if (els.localeSelect.value !== 'auto') return els.localeSelect.value;
  const hanMatches = query.match(/\p{Script=Han}/gu) ?? [];
  return hanMatches.length >= 2 ? 'zh-CN' : 'en';
}

function highlightMatches(text, query) {
  const safe = escapeHtml(text);
  const tokens = [...tokenizeUnique(query, { filterStopwords: true })].filter((t) => t.length >= 2);
  if (tokens.length === 0) return safe;
  const escaped = tokens
    .slice(0, 8)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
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

function renderStrategyColumn(bodyEl, badgeEl, response, query, isDenseOrHybrid) {
  if (response.abstained || response.sources.length === 0) {
    badgeEl.className = 'badge badge-amber';
    badgeEl.textContent = 'ABSTAINED · 0 hits';
    const bestScoreStr =
      response.bestVectorScore !== null ? response.bestVectorScore.toFixed(3) : 'N/A';
    const reasonText = isDenseOrHybrid
      ? `Best dense cosine ${bestScoreStr} fell below abstention gate ${response.diagnostics.abstentionThreshold.toFixed(2)}. Returning empty sources blocks LLM hallucination.`
      : `Fewer than min(3, queryTerms) lexical terms matched in inverted index.`;
    bodyEl.innerHTML = `
      <div class="abstain-box">
        <strong>Abstention Gate Triggered (${escapeHtml(response.decision)})</strong>
        <div>${escapeHtml(reasonText)}</div>
      </div>
    `;
    return;
  }

  badgeEl.className = 'badge badge-accent';
  const hitLabel = response.sources.length === 1 ? '1 hit' : `${response.sources.length} hits`;
  const shortReason = response.decision === 'standard-retrieval' ? 'ranked' : response.decision;
  badgeEl.textContent = `${hitLabel} · ${shortReason}`;

  bodyEl.innerHTML = response.sources
    .slice(0, 3)
    .map((hit, idx) => {
      const scoreParts = [];
      if (hit.bm25Score !== undefined) scoreParts.push(`BM25 ${hit.bm25Score.toFixed(2)}`);
      if (hit.vectorScore !== undefined) scoreParts.push(`Cos ${hit.vectorScore.toFixed(3)}`);
      if (hit.rrfScore !== undefined) scoreParts.push(`RRF ${hit.rrfScore.toFixed(4)}`);
      if (scoreParts.length === 0) scoreParts.push(`Score ${hit.score.toFixed(3)}`);

      const crumb = hit.headingPath?.length ? hit.headingPath.join(' › ') : hit.headingId;
      return `
        <div class="hit-card ${idx === 0 ? 'rank-1' : ''}">
          <div class="hit-top">
            <span class="hit-rank">#${idx + 1} · ${escapeHtml(hit.matchReason)}</span>
            <span class="badge">${escapeHtml(scoreParts.join(' · '))}</span>
          </div>
          <div class="hit-title">${escapeHtml(hit.title)}</div>
          <div class="hit-meta">
            <span>${escapeHtml(hit.url)}</span>
            <span>&sect; ${escapeHtml(crumb)}</span>
            <span>sha256:${escapeHtml((hit.contentHash || '').slice(0, 8))}</span>
          </div>
          <p class="hit-excerpt">${highlightMatches(hit.matchedPassage.slice(0, 260), query)}</p>
        </div>
      `;
    })
    .join('');
}

async function runPlaygroundQuery() {
  const query = els.queryInput.value.trim();
  if (!query) return;

  const chunkSize = Number(els.chunkSelect.value);
  const threshold = Number(els.thresholdSlider.value);
  els.thresholdVal.textContent = threshold.toFixed(2);
  document.querySelectorAll('.gate-label').forEach((el) => {
    el.textContent = threshold.toFixed(2);
  });

  const corpus = await loadCorpusChunk(chunkSize);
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
        limit: 3,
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
        limit: 3,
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
        limit: 3,
        currentPath,
        pinCurrentPage,
        enableTagBypass: enableBypass,
        enableShortTopicBypass: enableBypass,
      },
      deps,
    ),
  ]);
  const elapsedMs = (performance.now() - t0).toFixed(1);

  const termsHtml = hybridRes.diagnostics.queryTerms.length
    ? hybridRes.diagnostics.queryTerms
        .slice(0, 12)
        .map((t) => `<span class="token-chip">${escapeHtml(t)}</span>`)
        .join('')
    : '<span class="token-chip">(deictic / context mode)</span>';

  els.telemetryTokens.innerHTML = `<strong>Locale:</strong> <span class="badge">${locale}</span> <strong>Stems/Bigrams:</strong> ${termsHtml}`;
  const bestCos =
    hybridRes.bestVectorScore !== null ? hybridRes.bestVectorScore.toFixed(3) : 'N/A';
  els.telemetryDecision.innerHTML = `
    <span>Best Cosine: <strong>${bestCos}</strong></span>
    <span class="badge ${hybridRes.abstained ? 'badge-amber' : 'badge-accent'}">${escapeHtml(hybridRes.decision)}</span>
    <span class="badge">${elapsedMs} ms</span>
  `;

  renderStrategyColumn(els.bodyBm25, els.badgeBm25, bm25Res, query, false);
  renderStrategyColumn(els.bodyDense, els.badgeDense, denseRes, query, true);
  renderStrategyColumn(els.bodyHybrid, els.badgeHybrid, hybridRes, query, true);
}

function renderMatrixView() {
  if (!STATE.summary) return;
  const split = els.matrixSplit.value;
  const chunkFilter = els.matrixChunk.value;
  const rows = STATE.summary.matrices[split].filter(
    (r) => chunkFilter === 'all' || String(r.chunkSize) === chunkFilter,
  );

  const warningText = rows[0]?.metrics?.provenanceWarnings?.[0] ?? '';
  if (warningText) {
    els.matrixWarning.hidden = false;
    els.matrixWarning.textContent = `Provenance Warning: ${warningText}`;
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
      return `
        <tr class="${highlight ? 'highlight-row' : ''}">
          <td>${row.chunkSize}</td>
          <td>${row.passages}</td>
          <td>${row.gzipKB.toFixed(1)}</td>
          <td class="left">${escapeHtml(row.strategy)}</td>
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
      return `<line x1="${pad.l}" y1="${y}" x2="${W - pad.r}" y2="${y}" stroke="#e5e7eb" stroke-dasharray="3,3" />
              <text x="${pad.l - 6}" y="${y + 4}" text-anchor="end" font-size="10.5" fill="#6b7280">${pct}%</text>`;
    })
    .join('');

  const xLabels = hybridRows
    .map((r, i) => {
      const x = xFor(i, hybridRows.length);
      return `<text x="${x}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="#4b5563">${r.abstentionThreshold.toFixed(2)}</text>`;
    })
    .join('');

  const hPts = hybridRows.map((r, i) => `${xFor(i, hybridRows.length)},${yFor(r.metrics.hitAt1Rate * 100)}`);
  const dPts = denseRows.map((r, i) => `${xFor(i, denseRows.length)},${yFor(r.metrics.passageEvidenceHitAt3 * 100)}`);
  const oPts = hybridRows.map((r, i) => `${xFor(i, hybridRows.length)},${yFor(r.metrics.outOfScopeFalseRetrievalRate * 100)}`);

  const gateIdx = hybridRows.findIndex((r) => Math.abs(r.abstentionThreshold - 0.6) < 0.01);
  const gateLine =
    gateIdx >= 0
      ? `<line x1="${xFor(gateIdx, hybridRows.length)}" y1="${pad.t}" x2="${xFor(gateIdx, hybridRows.length)}" y2="${H - pad.b}" stroke="#0f766e" stroke-dasharray="4,3" stroke-width="1.5" />`
      : '';

  els.chartThreshold.innerHTML = `${gridLines}${gateLine}${polyline(hPts, '#0f766e')}${polyline(dPts, '#1d4ed8')}${polyline(oPts, '#b91c1c')}${xLabels}`;
}

function renderChunkChart(byChunk) {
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
        <rect x="${groupX + barW + 8}" y="${yGzip}" width="${barW}" height="${hGzip}" rx="4" fill="#0f766e" />
        <text x="${groupX + barW * 1.5 + 8}" y="${yGzip - 5}" text-anchor="middle" font-size="10.5" fill="#0f766e" font-weight="700">${item.gzipKB.toFixed(0)}KB</text>
        <text x="${groupX + barW + 4}" y="${H - 10}" text-anchor="middle" font-size="11" fill="#4b5563">${size}c</text>
      `;
    })
    .join('');

  els.chartChunk.innerHTML = `<line x1="${pad.l}" y1="${pad.t + plotH}" x2="${W - pad.r}" y2="${pad.t + plotH}" stroke="#d1d5db" />${bars}`;
}

function renderBudgetView() {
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
      title: 'Vectorize Stored Dims',
      pct: report.storageUtilizationPct,
      meta: `${report.projectedStoredDimensions.toLocaleString('en-US')} / 5,000,000 (${report.float32StorageMiB} MiB float32)`,
    },
    {
      title: 'Vectorize Queried Dims / mo',
      pct: Number(queriedPct.toFixed(1)),
      meta: `${queriedDimsUsed.toLocaleString('en-US')} / 30,000,000 (Max ${report.maxMonthlyQueriesByVectorize.toLocaleString('en-US')} q/mo)`,
    },
    {
      title: 'Workers AI Neurons / day',
      pct: report.dailyNeuronsPct,
      meta: `${report.dailyWorkersAiNeurons} / 10,000 neurons/day (Max ${report.maxMonthlyQueriesByNeurons.toLocaleString('en-US')} q/mo)`,
    },
    {
      title: 'Workers Requests / day',
      pct: report.dailyWorkersRequestPct,
      meta: `${report.dailyWorkersRequests.toLocaleString('en-US')} / 100,000 req/day`,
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

  els.budgetBanner.className = `budget-summary-banner ${report.withinAllFreeLimits ? '' : 'over'}`;
  els.budgetBanner.innerHTML = `
    <div>
      <strong>${report.withinAllFreeLimits ? 'Fits inside $0 Cloudflare Free Tier' : 'Exceeds Free Tier'}</strong> ·
      Max Free Capacity: <strong>${report.effectiveMaxFreeMonthlyQueries.toLocaleString('en-US')} q/mo</strong>
      (${report.customVsAiSearchMultiplier}× AI Search 1k free cap) · Bottleneck: <code>${report.limitingFactor}</code>
    </div>
    <div>
      Estimated Monthly Bill: <strong>Custom $${report.estimatedCustomMonthlyCostUsd.toFixed(2)}</strong> vs
      <strong>AI Search $${report.estimatedAiSearchMonthlyCostUsd.toFixed(2)}</strong>
    </div>
  `;

  const dimRows = [384, 768, 1024, 1536].map((d) =>
    simulateCloudflareBudget({ passages, dimensions: d, monthlyNewPassages, expectedMonthlyQueries, neuronsPerQuery }),
  );
  els.budgetDimsTbody.innerHTML = dimRows
    .map(
      (r) => `
      <tr class="${r.input.dimensions === dimensions ? 'highlight-row' : ''}">
        <td class="left">${r.input.dimensions}d</td>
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
    <polyline fill="none" stroke="#0f766e" stroke-width="2.5" points="${customPts.join(' ')}" />
    <polyline fill="none" stroke="#b45309" stroke-width="2.5" points="${aiPts.join(' ')}" />
    ${labels}
  `;
}

async function runLiveContractsUI() {
  if (!STATE.summary) return;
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
    cpDetails.push(`${ok ? 'PASS' : 'FAIL'} [${item.id}]: ${res.decision} -> ${res.sources[0]?.url ?? 'none'}`);
  }
  const badCp = await retrieveWithContracts(
    { query: 'What does this article say?', locale: 'en', currentPath: '/writing/invalid-slug/' },
    deps,
  );
  const badOk = badCp.abstained && badCp.sources.length === 0;
  if (badOk) cpPass += 1;
  cpDetails.push(`${badOk ? 'PASS' : 'FAIL'} [invalid-path]: abstained cleanly`);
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
    tagDetails.push(`${ok ? 'PASS' : 'FAIL'} [${item.id}]: "${item.question}" -> ${res.decision}`);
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
    shortDetails.push(`${ok ? 'PASS' : 'FAIL'} [${item.id}]: "${item.question}" -> ${res.decision}`);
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
      `${driftOk ? 'PASS' : 'FAIL'} [stale-hash]: dropped ${driftRes.staleDroppedCount} stale hits, 0 leaked -> BM25 fallback`,
      `${outageOk ? 'PASS' : 'FAIL'} [vector-503]: fallback preserved ${outageRes.sources[0]?.url}`,
    ],
  });

  els.contractsGrid.innerHTML = contracts
    .map(
      (c) => `
      <article class="contract-card">
        <div class="contract-head">
          <strong>${escapeHtml(c.name)}</strong>
          <span class="badge ${c.passed ? 'badge-accent' : 'badge-red'}">${c.passed ? 'PASS' : 'FAIL'} · ${c.passedAssertions}/${c.totalAssertions}</span>
        </div>
        <ul class="contract-list">
          ${c.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('')}
        </ul>
      </article>
    `,
    )
    .join('');
}

async function init() {
  const res = await fetch('./data/demo-summary.json');
  STATE.summary = await res.json();

  const p300 = STATE.summary.corpus.passagesByChunkSize[300];
  const p600 = STATE.summary.corpus.passagesByChunkSize[600];
  const p1200 = STATE.summary.corpus.passagesByChunkSize[1200];
  const pctGrow = (((p300.gzipKB - p1200.gzipKB) / p1200.gzipKB) * 100).toFixed(1);
  document.getElementById('kpi-corpus').textContent = `${p300.passages} / ${p600.passages} passages`;
  document.getElementById('kpi-gzip').textContent = `${p300.gzipKB.toFixed(1)} KB gzip (+${pctGrow}% vs 1200c)`;
  const bestRow = STATE.summary.matrices.all.find(
    (r) => r.chunkSize === 300 && r.strategy === 'hybrid-rrf' && Math.abs(r.abstentionThreshold - 0.6) < 0.001,
  );
  const bm25Row = STATE.summary.matrices.all.find((r) => r.chunkSize === 300 && r.strategy === 'bm25');
  if (bestRow && bm25Row) {
    document.getElementById('kpi-hybrid').textContent = `${(bestRow.metrics.hitAt1Rate * 100).toFixed(1)}% Hit@1`;
    document.getElementById('kpi-evidence').textContent = `${(bestRow.metrics.passageEvidenceHitAt3 * 100).toFixed(1)}% Evid Hit@3 · MRR ${bestRow.metrics.mrrAt5.toFixed(3)}`;
    document.getElementById('kpi-abstain').textContent = `${(bestRow.metrics.abstentionPrecision * 100).toFixed(1)}% Precision`;
    document.getElementById('kpi-oos').textContent = `${(bestRow.metrics.outOfScopeFalseRetrievalRate * 100).toFixed(1)}% OOS False (vs BM25 ${(bm25Row.metrics.outOfScopeFalseRetrievalRate * 100).toFixed(1)}%)`;
  }
  const cf1024 = STATE.summary.budgetCurves.find((b) => b.input.dimensions === 1024);
  if (cf1024) {
    document.getElementById('kpi-cf').textContent = `${cf1024.effectiveMaxFreeMonthlyQueries.toLocaleString('en-US')} queries/mo`;
    document.getElementById('kpi-aisearch').textContent = `${cf1024.customVsAiSearchMultiplier}× Cloudflare AI Search free cap (1k/mo)`;
  }

  // Populate presets grouped cleanly
  const groups = {
    'in-scope-dev': 'In-Scope (Dev)',
    'in-scope-holdout': 'In-Scope (Locked Holdout)',
    'out-of-scope': 'Out-of-Scope Abstention Traps',
    'current-page': 'Current-Page Pinning',
    'tag-short': 'Tag-Browse & Short-Topic <=12c',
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
            `<option value="${escapeHtml(item.id)}">[${item.locale}] ${escapeHtml(item.question)}</option>`,
        )
        .join('');
      return `<optgroup label="${escapeHtml(label)}">${opts}</optgroup>`;
    })
    .join('');

  // Populate current-path select
  const articleOpts = STATE.summary.corpus.articles
    .map(
      (a) =>
        `<option value="${escapeHtml(a.url)}">[${a.locale}] ${escapeHtml(a.title.slice(0, 48))}</option>`,
    )
    .join('');
  els.currentPathSelect.innerHTML = `<option value="">None (Sitewide)</option>${articleOpts}`;

  // Set default query to an illuminating paraphrase or preset
  const defaultCase =
    STATE.summary.evalCases.find((c) => c.id === 'dev-en-03') ?? STATE.summary.evalCases[0];
  els.presetSelect.value = defaultCase.id;
  els.queryInput.value = defaultCase.question;

  // Bind UI events
  els.tabs.forEach((btn) =>
    btn.addEventListener('click', () => {
      setActiveTab(btn.dataset.tab);
    }),
  );

  els.presetSelect.addEventListener('change', () => {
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
  els.chunkSelect.addEventListener('change', runPlaygroundQuery);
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
