import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('macOS folder picker only returns a selection for the same managed listener', { skip: process.platform !== 'darwin' }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'pi-chat-folder-picker-'));
  const check = join(temp, 'check');

  try {
    execFileSync('swiftc', [
      '-swift-version', '6',
      'desktop/lifecycle/ui/FolderPickerBridge.swift',
      'testing/desktop/lifecycle/ui/FolderPickerBridgeCheck.swift',
      '-o', check,
    ]);
    execFileSync(check);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
