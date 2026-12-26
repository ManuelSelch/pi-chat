import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const manifest = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

test('workspace verification builds dependencies and Chat once, then consumes artifacts', async () => {
  const root = await manifest('../../package.json');
  const chat = await manifest('../../packages/pi-make/package.json');
  const sdk = await manifest('../../packages/pi-sdk-typescript/package.json');
  const server = await manifest('../../packages/pi-server/package.json');

  assert.equal(root.scripts.build, 'npm run build:packages && npm run build:harness -w pi-make && npm run build:app -w pi-make');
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

test('local and CI verification run the same lockfile-pinned architecture check', async () => {
  const root = await manifest('../../package.json');
  const server = await manifest('../../packages/pi-server/package.json');
  const lock = await manifest('../../package-lock.json');
  const pipeline = await readFile(new URL('../../.pi/pipeline.yaml', import.meta.url), 'utf8');
  const workflow = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');

  assert.equal(root.scripts['verify:architecture'], 'npm run test:arch -w @manuelselch/pi-server');
  assert.equal(server.scripts['test:arch'], 'pi-verify architecture');
  assert.match(server.devDependencies['@manuelselch/pi-verify'], /^\d+\.\d+\.\d+$/);
  assert.equal(lock.packages['packages/pi-server'].devDependencies['@manuelselch/pi-verify'], server.devDependencies['@manuelselch/pi-verify']);
  assert.match(pipeline, /\n  architecture:\n    command: \[npm, run, verify:architecture\]\n    cwd: \.[\s\S]*?\n    auto: after-agent\n/);
  assert.match(workflow, /\n      - run: npm run verify:architecture\n/);
});

test('local test suites do not inherit production mode from the desktop app', async () => {
  const pipeline = await readFile(new URL('../../.pi/pipeline.yaml', import.meta.url), 'utf8');

  assert.match(pipeline, /^prepare:\n  command: \[npm, ci, --ignore-scripts, --include=dev\]/);
  assert.match(pipeline, /\n  unit:\n    command: \[env, NODE_ENV=test, npm, test\]/);
  assert.match(pipeline, /\n      tests:\n        command: \[env, NODE_ENV=test, npm, run, test:packages\]/);
});

test('SDK artifact verification packs existing output without invoking prepack builds', async () => {
  const source = await readFile(new URL('../../packages/pi-sdk-typescript/scripts/verify-package.mjs', import.meta.url), 'utf8');

  assert.match(source, /"pack", "--ignore-scripts", "--pack-destination"/);
});

test('standalone and shared test configurations cap workers at two without collecting coverage', async () => {
  for (const path of ['config/plugins/vitest.ts', 'packages/pi-make/vitest.config.ts', 'packages/pi-server/vitest.config.ts', 'packages/pi-sdk-typescript/vitest.config.ts']) {
    const source = await readFile(new URL(`../../${path}`, import.meta.url), 'utf8');

    assert.match(source, /maxWorkers:\s*2\b/, path);
    assert.doesNotMatch(source, /coverage\s*:/, path);
  }
  const playwright = await readFile(new URL('../../packages/pi-make/playwright.config.ts', import.meta.url), 'utf8');

  assert.match(playwright, /workers:\s*2\b/);
});

test('CI shares one compiled workspace with test jobs instead of rebuilding', async () => {
  const source = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');

  assert.equal((source.match(/run: npm run build\n/g) ?? []).length, 1);
  assert.equal((source.match(/run: tar -xzf workspace-build\.tgz/g) ?? []).length, 3);
  assert.match(source, /packages\/\*\/dist plugins\/\*\/dist node_modules\/@marcfargas\/pi-test-harness\/dist/);
});

test('CI hands off generated catalogs and the compiled terminal binding to test jobs', async () => {
  const source = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');
  const bundle = source.match(/tar -czf workspace-build\.tgz[^]*?(?=\n      - uses:)/)?.[0] ?? '';

  assert.match(bundle, /packages\/pi-make\/src\/generated\/plugin-catalog-\*\.ts/);
  assert.match(bundle, /node_modules\/node-pty\/build\/Release\/pty\.node/);
});

test('CI provisions Chromium for the host unit job before running Chat tests', async () => {
  const source = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');
  const unit = source.split('\n  unit:\n')[1]?.split('\n  e2e:\n')[0] ?? '';

  assert.match(unit, /run: npm ci --ignore-scripts\b[^]*\n        run: \.\/node_modules\/\.bin\/playwright install --with-deps --only-shell chromium\n      - run: npm run test:coverage\n/);
});

test('CI publishes every LCOV report Sonar imports without adding coverage to local suites', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/tests.yml', import.meta.url), 'utf8');
  const sonar = await readFile(new URL('../../sonar-project.properties', import.meta.url), 'utf8');
  const pipeline = await readFile(new URL('../../.pi/pipeline.yaml', import.meta.url), 'utf8');
  const reports = ['coverage', 'coverage-e2e', 'coverage-packages'];
  const scan = workflow.split('\n  sonar:\n')[1] ?? '';

  assert.equal(sonar.match(/^sonar\.javascript\.lcov\.reportPaths=(.*)$/m)?.[1], reports.map(dir => `${dir}/lcov.info`).join(','));
  for (const dir of reports) {
    assert.ok(workflow.includes(`name: ${dir}\n          path: ${dir}/lcov.info\n          if-no-files-found: error`));
    assert.ok(scan.includes(`name: ${dir}\n          path: ${dir}\n`));
  }
  assert.doesNotMatch(pipeline, /coverage|PI_CHAT_COVERAGE/);
});
