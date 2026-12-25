import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('desktop plugin settings lay out native fields and keep credentials private', { skip: process.platform !== 'darwin' }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'pi-chat-plugin-settings-'));
  const check = join(temp, 'check');

  try {
    execFileSync('swiftc', [
      '-swift-version', '6', '-framework', 'Security', '-framework', 'AppKit',
      'desktop/plugin-settings/PluginSettings.swift',
      'desktop/plugin-settings/PluginSettingsStore.swift',
      'desktop/plugin-settings/PluginSettingsSheet.swift',
      'testing/desktop/plugin-settings/PluginSettingsCheck.swift',
      '-o', check,
    ]);
    execFileSync(check);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
