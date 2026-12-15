import assert from 'node:assert/strict';
import test from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint();
const filePath = 'src/web/features/chat/Example.tsx';

async function hookErrors(code) {
  const [result] = await eslint.lintText(code, { filePath });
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
