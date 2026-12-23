import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('macOS application, window, and editing shortcuts route to native actions', { skip: process.platform !== 'darwin' }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'pi-chat-workspace-menus-'));
  const check = join(temp, 'check');

  try {
    execFileSync('swiftc', [
      '-swift-version', '6',
      'desktop/lifecycle/ui/WorkspaceMenus.swift',
      'testing/desktop/lifecycle/ui/WorkspaceMenusCheck.swift',
      '-o', check,
    ]);
    execFileSync(check);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
