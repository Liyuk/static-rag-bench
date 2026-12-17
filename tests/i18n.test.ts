import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveUiLang, UI_COPY } from '../src/demo/i18n.ts';

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (obj === null || typeof obj !== 'object') {
    return prefix ? [prefix] : [];
  }
  if (Array.isArray(obj)) {
    return obj.flatMap((item, idx) => collectKeys(item, `${prefix}[${idx}]`));
  }
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    collectKeys(v, prefix ? `${prefix}.${k}` : k),
  );
}

test('resolveUiLang parses ?lang=zh|en query parameters deterministically', () => {
  assert.equal(resolveUiLang(''), 'en');
  assert.equal(resolveUiLang('?tab=matrix'), 'en');
  assert.equal(resolveUiLang('?lang=en'), 'en');
  assert.equal(resolveUiLang('?lang=zh'), 'zh');
  assert.equal(resolveUiLang('?tab=budget&lang=zh-CN'), 'zh');
  assert.equal(resolveUiLang('?lang=fr'), 'en');
});

test('UI_COPY maintains complete EN/ZH key parity and non-empty copy across all views', () => {
  const enKeys = collectKeys(UI_COPY.en).sort();
  const zhKeys = collectKeys(UI_COPY.zh).sort();
  assert.deepEqual(enKeys, zhKeys);

  assert.equal(UI_COPY.en.header.version, 'v1.2.0');
  assert.equal(UI_COPY.zh.header.version, 'v1.2.0');
  assert.ok(UI_COPY.en.playground.byo.restoreBtn.length > 0);
  assert.ok(UI_COPY.zh.playground.byo.restoreBtn.length > 0);

  // Verify required 4 tab names
  assert.equal(UI_COPY.en.tabs.playground, '1. Live Query Playground');
  assert.equal(UI_COPY.zh.tabs.playground, '1. 实时检索对照');
  assert.equal(UI_COPY.en.tabs.matrix, '2. Ablation Matrix');
  assert.equal(UI_COPY.zh.tabs.matrix, '2. 切块与策略消融矩阵');
  assert.equal(UI_COPY.en.tabs.budget, '3. CF Budget Simulator');
  assert.equal(UI_COPY.zh.tabs.budget, '3. Cloudflare 免费额度测算');
  assert.equal(UI_COPY.en.tabs.contracts, '4. Routing Contracts');
  assert.equal(UI_COPY.zh.tabs.contracts, '4. 路由契约验证');

  // Verify 3-step adoption drawer includes ingest, eval, and cloudflare-pages adapter
  for (const lang of ['en', 'zh'] as const) {
    const drawer = UI_COPY[lang].adoptDrawer;
    assert.equal(drawer.steps.length, 3);
    assert.match(drawer.steps[0].code, /static-rag-bench ingest/);
    assert.match(drawer.steps[1].code, /static-rag-bench eval/);
    assert.match(drawer.steps[2].title, /adapters\/cloudflare-pages\/chat\.ts/);
    assert.match(drawer.steps[2].code, /static-rag-bench\/adapter\/cloudflare-pages/);
  }
});
