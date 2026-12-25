import assert from 'node:assert/strict';
import { verifyPluginPackage } from '../../../scripts/verify-plugin-package.mjs';

await verifyPluginPackage();
const { browserPlugin, browserUI } = await import('@manuelselch/pi-plugin-browser');
const web = await import('@manuelselch/pi-plugin-browser/web');
assert.equal(web.browserPlugin, browserPlugin);
assert.equal(browserPlugin.id, 'browser');
assert.equal(browserPlugin.web(), browserUI);
assert.equal(browserUI.contributions[0].placement, 'side-panel');

const { createPlugin } = await import('@manuelselch/pi-plugin-browser/catalog/host');
const { previewContract } = await import('@manuelselch/pi-plugin-browser/contract');
const host = await import('@manuelselch/pi-plugin-browser/host');
assert.equal(host.previewContract, previewContract);
const entry = createPlugin({ getSession: async () => ({ projectPath: '.' }), onSessionEnded: () => () => {} });
assert.equal(entry.plugin.id, browserPlugin.id);
assert.equal(typeof entry.plugin.host().setup, 'function');
assert.deepEqual(entry.rpcContracts, [previewContract]);
assert.equal(previewContract.id, 'browser.previews');
assert.deepEqual(Object.keys(previewContract.methods), ['list', 'stop']);
assert.equal(typeof entry.sessionTools, 'function');
console.log('Verified compiled Previews host catalog, RPC contract, and panel contribution.');
