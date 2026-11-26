import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { verifyPluginPackage } from '../../../scripts/verify-plugin-package.mjs';
const artifact = await verifyPluginPackage();
assert.ok(artifact.files.some(file => file.path === 'dist/contract.js'));
const { createAttachmentsPlugin } = await import('@manuelselch/pi-plugin-attachments/host');
assert.equal(typeof createAttachmentsPlugin, 'function');
execFileSync(process.execPath, ['--conditions=browser', '--input-type=module', '-e', `
  import assert from 'node:assert/strict';
  import { attachmentsPlugin, attachmentsUI } from '@manuelselch/pi-plugin-attachments';
  assert.equal(attachmentsPlugin.web(), attachmentsUI);
  assert.equal('host' in attachmentsPlugin, false);
  assert.equal(typeof attachmentsUI.useComposer, 'function');
  assert.equal(typeof attachmentsUI.MessageImages, 'function');
`], { stdio: 'pipe' });
console.log('Verified compiled attachment host/web entries and test-free package exports.');
