import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('macOS Edit shortcuts target the focused responder', { skip: process.platform !== 'darwin' }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'pi-chat-edit-menu-'));
  const check = join(temp, 'check');

  try {
    execFileSync('swiftc', [
      '-swift-version', '6',
      'desktop/lifecycle/ui/EditMenu.swift',
      'testing/desktop/lifecycle/ui/EditMenuCheck.swift',
      '-o', check,
    ]);
    execFileSync(check);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
