import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('WebKit receives Escape before the native workspace window silences unhandled feedback', { skip: process.platform !== 'darwin' }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'pi-chat-workspace-window-'));
  const check = join(temp, 'check');

  try {
    execFileSync('swiftc', [
      '-swift-version', '6',
      'desktop/lifecycle/ui/WorkspaceNativeWindow.swift',
      'testing/desktop/lifecycle/ui/WorkspaceNativeWindowCheck.swift',
      '-o', check,
    ]);
    execFileSync(check, { timeout: 15_000 });
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
