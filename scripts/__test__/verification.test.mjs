import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const manifest = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

test('workspace verification builds dependencies and Chat once, then consumes artifacts', async () => {
  const root = await manifest('../../package.json');
  const chat = await manifest('../../packages/pi-chat/package.json');
  const sdk = await manifest('../../packages/pi-sdk-typescript/package.json');
  const server = await manifest('../../packages/pi-server/package.json');

  assert.equal(root.scripts.build, 'npm run build:packages && npm run build:harness -w pi-chat && npm run build:app -w pi-chat');
  assert.equal(chat.scripts.build, 'npm --prefix ../.. run build', 'The production launcher must still build the whole workspace');
  assert.match(chat.scripts['build:app'], /tsc --noEmit.*build:host.*vite build/);
  assert.equal(chat.scripts.prebuild, undefined);
  assert.equal(chat.scripts.pretest, undefined);
  assert.equal(sdk.scripts.pretest, undefined);
  assert.equal(chat.scripts['test:e2e'], 'playwright test');
  assert.equal(chat.scripts['test:production-smoke'], 'node scripts/production-server-smoke.mjs');
  assert.doesNotMatch(root.scripts['verify:packages'], /run build/);
  assert.equal(server.scripts['test:package'], 'node --test --test-concurrency=2 test/*.test.mjs');
  assert.equal(server.scripts['verify:package'], 'node scripts/verify-package.mjs');
});

test('SDK artifact verification packs existing output without invoking prepack builds', async () => {
  const source = await readFile(new URL('../../packages/pi-sdk-typescript/scripts/verify-package.mjs', import.meta.url), 'utf8');

  assert.match(source, /"pack", "--ignore-scripts", "--pack-destination"/);
});

test('standalone and shared test configurations cap workers at two without collecting coverage', async () => {
  for (const path of ['config/plugins/vitest.ts', 'packages/pi-chat/vitest.config.ts', 'packages/pi-server/vitest.config.ts', 'packages/pi-sdk-typescript/vitest.config.ts']) {
    const source = await readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

    assert.match(source, /maxWorkers:\s*2\b/, path);
    assert.doesNotMatch(source, /coverage\s*:/, path);
  }
  const playwright = await readFile(new URL('../../packages/pi-chat/playwright.config.ts', import.meta.url), 'utf8');

  assert.match(playwright, /workers:\s*2\b/);
});

test('CI shares one compiled workspace with test jobs instead of rebuilding or collecting coverage', async () => {
  const source = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');

  assert.equal((source.match(/run: npm run build\n/g) ?? []).length, 1);
  assert.equal((source.match(/run: tar -xzf workspace-build\.tgz/g) ?? []).length, 3);
  assert.doesNotMatch(source, /test:coverage|test:e2e:coverage|PI_CHAT_COVERAGE|name: coverage/);
  assert.match(source, /packages\/\*\/dist plugins\/\*\/dist node_modules\/@marcfargas\/pi-test-harness\/dist/);
});

test('CI hands off generated catalogs and the compiled terminal binding to test jobs', async () => {
  const source = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');
  const bundle = source.match(/tar -czf workspace-build\.tgz[^]*?(?=\n      - uses:)/)?.[0] ?? '';

  assert.match(bundle, /packages\/pi-chat\/src\/generated\/plugin-catalog-\*\.ts/);
  assert.match(bundle, /node_modules\/node-pty\/build\/Release\/pty\.node/);
});

test('CI provisions Chromium for the host unit job before running Chat tests', async () => {
  const source = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');
  const unit = source.split('\n  unit:\n')[1]?.split('\n  e2e:\n')[0] ?? '';

  assert.match(unit, /run: npm ci --ignore-scripts\b[^]*\n        run: \.\/node_modules\/\.bin\/playwright install --with-deps --only-shell chromium\n      - run: npm test\n/);
});
