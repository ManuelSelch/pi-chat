import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { mutationModules, selectModules, strykerOptions } from '../mutation.mjs';

const run = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('../mutation.mjs', import.meta.url)), ...args], { encoding: 'utf8' });

const inventory = {
  inbox: { package: 'chat' },
  drafts: { package: 'chat' },
  reducer: { package: 'sdk' },
};

test('selects one module, a whole package, or the whole inventory', () => {
  assert.deepEqual(selectModules(['inbox'], inventory), ['inbox']);
  assert.deepEqual(selectModules(['--package', 'chat'], inventory), ['inbox', 'drafts']);
  assert.deepEqual(selectModules(['--all'], inventory), ['inbox', 'drafts', 'reducer']);
});

test('lists registered scopes without starting a mutation run', () => {
  const result = run('--list');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^inbox\tpi-chat$/m);
  assert.match(result.stdout, /^sdk-session-state\tpi-sdk-typescript$/m);
});

test('rejects unknown or ambiguous scope selections', () => {
  for (const [args, error] of [
    [[], /Usage:/],
    [['--package'], /Usage:/],
    [['--all', 'inbox'], /Usage:/],
    [['missing'], /Unknown mutation module/],
    [['--package', 'missing'], /No mutation modules registered/],
  ]) {
    const result = run(...args);
    assert.equal(result.status, 1, result.stdout);
    assert.match(result.stderr, error);
  }
});

test('keeps test scope, reports, and gates separate for each module', () => {
  const inbox = strykerOptions('inbox', mutationModules.inbox);
  const sdk = strykerOptions('sdk-session-state', mutationModules['sdk-session-state']);

  assert.deepEqual(inbox.mutate, mutationModules.inbox.mutate);
  assert.deepEqual(sdk.testFiles, mutationModules['sdk-session-state'].testFiles);
  assert.equal(inbox.thresholds.break, 80);
  assert.equal(sdk.thresholds, undefined);
  assert.equal(inbox.htmlReporter.fileName, 'reports/mutation/inbox.html');
  assert.equal(sdk.jsonReporter.fileName, 'reports/mutation/sdk-session-state.json');
});
