import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

test('desktop plugin preferences keep credentials private across saving, repair and removal', { skip: process.platform !== 'darwin' }, () => {
  const temp = mkdtempSync(join(tmpdir(), 'pi-chat-plugin-settings-'));
  const check = join(temp, 'check');

  try {
    execFileSync('swiftc', [
      '-swift-version', '6', '-framework', 'Security',
      'desktop/plugin-settings/PluginSettings.swift',
      'desktop/plugin-settings/PluginSettingsStore.swift',
      'testing/desktop/plugin-settings/PluginSettingsCheck.swift',
      '-o', check,
    ]);
    execFileSync(check);
  } finally { rmSync(temp, { recursive: true, force: true }); }
});
