import assert from 'node:assert/strict';
import { verifyPluginPackage } from '../../../scripts/verify-plugin-package.mjs';

await verifyPluginPackage();
const { browserPlugin, browserUI } = await import('@manuelselch/pi-plugin-browser');
const web = await import('@manuelselch/pi-plugin-browser/web');
assert.equal(web.browserPlugin, browserPlugin);
assert.equal(browserPlugin.id, 'browser');
assert.equal(browserPlugin.web(), browserUI);
assert.equal('host' in browserPlugin, false);
assert.equal(browserUI.contributions[0].placement, 'side-panel');
console.log('Verified browser-only preview declaration and compiled panel contribution.');
