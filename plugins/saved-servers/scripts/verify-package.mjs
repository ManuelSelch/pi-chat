import assert from 'node:assert/strict';
import { verifyPluginPackage } from '../../../scripts/verify-plugin-package.mjs';

await verifyPluginPackage();
const { savedServersPlugin } = await import('@manuelselch/pi-plugin-saved-servers');
const { plugin } = await import('@manuelselch/pi-plugin-saved-servers/catalog/web');
assert.equal(plugin, savedServersPlugin);
assert.equal(plugin.id, 'saved-servers');
assert.equal(plugin.host, undefined);
assert.equal(plugin.web().commands[0].id, 'saved-servers.switch');
console.log('Verified the browser-only Saved Servers plugin.');
