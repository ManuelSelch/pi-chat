import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createMockupRegistry } from './registry.ts';

const workspace = new URL('../', import.meta.url);
const manifests = Object.fromEntries(readdirSync(workspace, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .flatMap(folder => readdirSync(new URL(`${folder.name}/`, workspace))
    .filter(name => name.endsWith('.mockup.json'))
    .map(name => [`../${folder.name}/${name}`, JSON.parse(readFileSync(new URL(`${folder.name}/${name}`, workspace), 'utf8'))])));
const sample = { label: 'Sample', revision: '1', status: 'in-review', variants: [{ value: 'sample', label: 'Sample' }], states: [{ value: 'default', label: 'Default' }], toggles: [] };

test('sorts pins first, then lists pages alphabetically without archived entries', () => {
  const { getPageLists, readSelection } = createMockupRegistry({
    '../design/z.mockup.json': { ...sample, label: 'Zebra' },
    '../design/a.mockup.json': { ...sample, label: 'Apple' },
    '../design/old.mockup.json': { ...sample, label: 'Archive', archived: true },
    '../design/pin.mockup.json': { ...sample, label: 'Pinned', archived: true, pinned: true },
  });

  const { visible, archived } = getPageLists();
  assert.deepEqual(visible.map(page => page.id), ['pin', 'a', 'z']);
  assert.deepEqual(archived.map(page => page.id), ['old']);
  assert.equal(readSelection('?page=missing').page, 'pin');
});

test('rejects duplicate IDs even when they are in different folders', () => {
  assert.throws(() => createMockupRegistry({ '../a/shared.mockup.json': sample, '../b/shared.mockup.json': sample }), /Duplicate mockup ID.*shared/);
});

test('rejects manifests with no selectable variant or state', () => {
  for (const key of ['variants', 'states']) {
    assert.throws(() => createMockupRegistry({ '../design/sample.mockup.json': { ...sample, [key]: [] } }), new RegExp(key));
  }
});

test('preview URLs forward default and explicit toggle values', () => {
  const { previewUrl, readSelection } = createMockupRegistry({
    '../design/sample.mockup.json': { ...sample, toggles: [{ id: 'sidebar', label: 'Sidebar', defaultValue: true }] },
  });

  assert.equal(previewUrl(readSelection('?page=sample')), '/design/?state=default&sidebar=1&concept=sample&embed=1');
  assert.equal(previewUrl(readSelection('?page=sample&sidebar=0')), '/design/?state=default&sidebar=0&concept=sample&embed=1');
});

test('every manifest has a preview page and retained links preserve their routes', () => {
  const { mockupPages, previewUrl, readSelection } = createMockupRegistry(manifests);

  for (const page of mockupPages) {
    assert.ok(existsSync(new URL(`${page.path.slice(1)}index.html`, workspace)), `Missing preview for ${page.id}: ${page.path}index.html`);
  }
  assert.equal(previewUrl(readSelection('?page=worktree-launcher&state=task')), '/worktree-launcher/?state=task&concept=shared&embed=1');
  assert.equal(previewUrl(readSelection('?page=kaneo-copy-worktree-name')), '/kaneo/?state=populated&concept=copy-name&embed=1');
});
