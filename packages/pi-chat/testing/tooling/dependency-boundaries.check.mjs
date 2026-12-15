import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const ruleId = 'pi-chat/dependency-boundaries';

async function boundaryErrors(filePath, code) {
  const [result] = await eslint.lintText(code, { filePath });
  assert.ok(result);
  assert.ok(result.messages.every(message => !message.fatal), JSON.stringify(result.messages));
  return result.messages.filter(message => message.ruleId === ruleId).map(message => message.messageId);
}

test('browser production code cannot reach host code, bare Node builtins or plugin host entries', async () => {
  assert.deepEqual(await boundaryErrors('src/web/app/example.ts', `
    import 'fs/promises';
    import '@manuelselch/pi-plugin-attachments/host';
    import '../../host/index.js';
    import('../../shared/node/npm-command.js');
    import { hostCatalog } from '../../generated/plugin-catalog-host.js';
  `), ['browserHost', 'browserHost', 'browserHost', 'browserHost', 'browserHost']);
});

test('browser-safe shared modules cannot bridge to Node-only helpers', async () => {
  assert.deepEqual(await boundaryErrors('src/shared/example.ts', `export * from './node/npm-command.js';`), ['browserHost']);
});

test('shared UI cannot import app or features even through a type or re-export', async () => {
  assert.deepEqual(await boundaryErrors('src/web/lib/example.ts', `
    export * from '../features/chat/example.js';
    type State = import('../app/stores/app-state.js').AppState;
  `), ['sharedUpward', 'sharedUpward']);
});

test('Chat code and tooling use workspace exports instead of private files', async () => {
  assert.deepEqual(await boundaryErrors('scripts/example.mjs', `
    import('@manuelselch/pi-server/dist/index.js');
    export * from '../../pi-sdk-typescript/src/client.js';
    import('../../../plugins/attachments/src/host/index.js');
  `), ['workspaceExport', 'workspaceExport', 'workspaceExport']);
});

test('public exports, feature containers and Node-only test fixtures keep their existing access', async () => {
  assert.deepEqual(await boundaryErrors('src/web/features/chat/example.ts', `
    import '@manuelselch/pi-sdk/protocol/schema.json';
    import '@manuelselch/pi-plugin-attachments/web';
    import '../../app/AppControllerContext.js';
  `), []);
  assert.deepEqual(await boundaryErrors('src/web/features/chat/__test__/example.test.ts', `
    import 'node:fs';
    import '@manuelselch/pi-server/testing';
  `), []);
  assert.deepEqual(await boundaryErrors('src/host/example.ts', `
    import 'node:fs';
    import '@manuelselch/pi-server';
  `), []);
});
