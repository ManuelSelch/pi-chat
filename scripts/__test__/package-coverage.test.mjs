import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeLifecycleLineHits, workspaceLcov } from '../../scripts/report-package-coverage.mjs';

test('keeps SDK and Server coverage distinct from Chat source paths', () => {
  for (const workspace of ['packages/pi-sdk-typescript', 'packages/code-review', 'plugins/file-viewer', 'plugins/file-opening', 'plugins/folder-opening', 'packages/pi-server', 'packages/pi-chat']) {
    const report = workspaceLcov('SF:src/index.ts\nDA:1,1\nend_of_record\n', workspace, '/repo');
    assert.equal(report, `SF:${workspace}/src/index.ts\nDA:1,1\nend_of_record\n`);
    assert.throws(() => workspaceLcov('SF:../other/src/index.ts', workspace, '/repo'), /outside workspace/);
  }
});

test('adds lifecycle worker hits only to existing executable LCOV lines', () => {
  const path = 'packages/pi-chat/src/host/lifecycle/service.mjs';
  const baseline = `SF:${path}\nDA:1,5\nDA:2,0\nDA:3,0\nBRDA:2,0,0,0\nLF:3\nLH:1\nend_of_record\nSF:other.mjs\nDA:2,0\nLH:0\nend_of_record\n`;
  const native = `SF:${path}\nDA:1,2\nDA:2,1\nDA:3,0\nDA:4,1\nBRDA:2,4,0,1\nend_of_record\nSF:other.mjs\nDA:2,1\nend_of_record\n`;

  const merged = mergeLifecycleLineHits(baseline, native, [path]);

  assert.equal(merged, baseline.replace('DA:2,0', 'DA:2,1').replace('LH:1', 'LH:2'));
  assert.throws(() => mergeLifecycleLineHits(baseline, native, ['missing.mjs']), /Missing lifecycle coverage/);
});
