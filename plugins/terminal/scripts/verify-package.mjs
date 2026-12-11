import assert from 'node:assert/strict';
import { verifyPluginPackage } from '../../../scripts/verify-plugin-package.mjs';
const artifact = await verifyPluginPackage();
assert.ok(artifact.files.some(file => file.path === 'dist/contract.js'));
const { createTerminalPlugin } = await import('@manuelselch/pi-plugin-terminal/host');
assert.equal(typeof createTerminalPlugin, 'function');
const { terminalContract } = await import('@manuelselch/pi-plugin-terminal');
assert.equal(terminalContract.id, 'terminal');
console.log('Verified compiled terminal package exports.');
