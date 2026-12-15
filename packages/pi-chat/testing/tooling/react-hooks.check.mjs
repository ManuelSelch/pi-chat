import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const filePath = 'src/web/features/chat/Example.tsx';

async function hookErrors(code, linter = eslint, path = filePath) {
  const [result] = await linter.lintText(code, { filePath: path });
  assert.ok(result);
  assert.ok(result.messages.every(message => !message.fatal), JSON.stringify(result.messages));
  return result.messages.filter(({ ruleId }) => ruleId?.startsWith('react-hooks/'))
    .map(({ ruleId, severity }) => [ruleId, severity]);
}

test('rejects calling hooks conditionally', async () => {
  assert.deepEqual(await hookErrors(`
    import { useState } from 'react';
    export function Example({ visible }: { visible: boolean }) {
      if (!visible) return null;
      const [count] = useState(0);
      return <span>{count}</span>;
    }
  `), [['react-hooks/rules-of-hooks', 2]]);
});

test('rejects missing effect dependencies and accepts the complete list', async () => {
  const component = dependencies => `
    import { useEffect } from 'react';
    export function Example({ text }: { text: string }) {
      useEffect(() => { document.title = text; }, [${dependencies}]);
      return null;
    }
  `;

  assert.deepEqual(await hookErrors(component('')), [['react-hooks/exhaustive-deps', 2]]);
  assert.deepEqual(await hookErrors(component('text')), []);
});

const pluginFixture = `
  import { useEffect } from 'react';
  export function Example({ ready }: { ready: boolean }) {
    if (!ready) return null;
    useEffect(() => { document.title = String(ready); }, []);
    return null;
  }
`;
const pluginErrors = path => hookErrors(pluginFixture, new ESLint({
  cwd: fileURLToPath(new URL('../../../../plugins/token-usage/', import.meta.url)),
}), path);
const expected = [['react-hooks/rules-of-hooks', 2], ['react-hooks/exhaustive-deps', 2]];

test('enforces the same rules in plugin web and browser activity modules', async () => {
  assert.deepEqual(await pluginErrors('src/web/Example.tsx'), expected);
  assert.deepEqual(await pluginErrors('src/activity/ui/Example.tsx'), expected);
});

test('does not apply the browser rules to plugin host and contract modules', async () => {
  assert.deepEqual(await pluginErrors('src/host/example.ts'), []);
  assert.deepEqual(await pluginErrors('src/contract/example.ts'), []);
});
