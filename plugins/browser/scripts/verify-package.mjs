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
const { previewContract, projectWidgetContract } = await import('@manuelselch/pi-plugin-browser/contract');
const host = await import('@manuelselch/pi-plugin-browser/host');
assert.equal(host.previewContract, previewContract);
const entry = createPlugin({
  getSession: async () => ({ projectPath: '.' }),
  getSessions: async () => [],
  withSessionScope: async (_paths, run) => run({ sessions: [], archiveAndClose: async (_ids, action) => action() }),
  onSessionEnded: () => () => {},
});
assert.equal(entry.plugin.id, browserPlugin.id);
assert.equal(typeof entry.plugin.host().setup, 'function');
assert.deepEqual(entry.rpcContracts, [previewContract, projectWidgetContract]);
assert.equal(projectWidgetContract.id, 'browser.project-widgets');
assert.deepEqual(Object.keys(projectWidgetContract.methods), ['list', 'start', 'stop', 'details', 'can-stop-on-archive', 'archive-and-stop']);
assert.equal(projectWidgetContract.methods['archive-and-stop'].input.safeParse({ sessionId: 'session', projectPath: '/unexpected' }).success, false);
assert.equal(projectWidgetContract.methods.start.input.safeParse({ sessionId: 'session', id: 'dashboard', command: 'unexpected' }).success, false);
assert.equal(previewContract.id, 'browser.previews');
assert.deepEqual(Object.keys(previewContract.methods), ['list', 'stop']);
assert.equal(typeof entry.sessionTools, 'function');
console.log('Verified compiled Previews host catalog, RPC contract, and panel contribution.');
