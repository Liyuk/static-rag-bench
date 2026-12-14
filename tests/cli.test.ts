import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

test('CLI supports help, budget, sync-plan, and eval subcommands cleanly', async () => {
  const helpOut = await execFileAsync('node', ['./bin/static-rag-bench.mjs', 'help']);
  assert.match(helpOut.stdout, /static-rag-bench v1\.0\.0/);

  const budgetOut = await execFileAsync('node', [
    './bin/static-rag-bench.mjs',
    'budget',
    '--passages',
    '487',
    '--dims',
    '1024',
    '--monthly-new',
    '100',
  ]);
  const budgetJson = JSON.parse(budgetOut.stdout) as {
    withinFreeStorage: boolean;
    effectiveMaxFreeMonthlyQueries: number;
  };
  assert.equal(budgetJson.withinFreeStorage, true);
  assert.ok(budgetJson.effectiveMaxFreeMonthlyQueries > 25_000);

  const syncOut = await execFileAsync('node', ['./bin/static-rag-bench.mjs', 'sync-plan']);
  const syncJson = JSON.parse(syncOut.stdout) as { totalPassages: number; upsertCount: number };
  assert.ok(syncJson.totalPassages >= 200);
  assert.equal(syncJson.upsertCount, syncJson.totalPassages);

  const evalOut = await execFileAsync('node', [
    './bin/static-rag-bench.mjs',
    'eval',
    '--split',
    'holdout',
    '--chunk-size',
    '300',
    '--strategy',
    'hybrid-rrf',
  ]);
  assert.match(evalOut.stdout, /Routing Contracts:/);
  assert.match(evalOut.stdout, /\[PASS\] current-page/);
});
