import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPageLists, previewUrl, readSelection } from './registry.ts';

const active = { id: 'active' };
const archived = { id: 'archived', archived: true };
const pinned = { id: 'pinned', pinned: true };
const pinnedReference = { id: 'reference', archived: true, pinned: true };

test('pins appear first and archived pages stay out of Pages unless pinned', () => {
  const lists = getPageLists([active, archived, pinned, pinnedReference]);

  assert.deepEqual(lists, { visible: [pinned, pinnedReference, active], archived: [archived] });
});

test('an archived page still resolves its existing review link', () => {
  const selection = readSelection('?page=organization&variant=sidebar');

  assert.ok(getPageLists().archived.some(item => item.id === selection.page));
  assert.equal(previewUrl(selection), '/worktree-experience/?state=normal&sidebar=1&concept=sidebar&embed=1');
});
