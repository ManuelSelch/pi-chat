import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { discoverPluginCatalog, generatePluginCatalogs, syncPluginDependencies } from '../plugin-catalog.mjs';

async function fixture(action) {
  const directory = await mkdtemp(new URL('../../.catalog-test-', import.meta.url));
  const root = pathToFileURL(`${directory}/`);
  async function add(name, metadata = {}, exports = { './catalog/web': { import: './dist/catalog/web.js' } }) {
    await mkdir(new URL(`plugins/${name}/`, root), { recursive: true });
    const manifest = { name: `fixture-${name}`, version: '1.0.0', exports,
      piPlugin: { id: name, name, description: `${name} plugin`, defaultEnabled: true, web: './catalog/web', ...metadata } };
    await writeFile(new URL(`plugins/${name}/package.json`, root), JSON.stringify(manifest));
  }
  try { await action({ root, add }); }
  finally { await rm(directory, { recursive: true, force: true }); }
}

test('metadata discovery validates identities, entries and explicit defaults without importing code', async () => {
  await fixture(async ({ root, add }) => {
    await add('one');
    assert.equal((await discoverPluginCatalog(root))[0].metadata.id, 'one');
    await add('two', { id: 'one' });
    await assert.rejects(discoverPluginCatalog(root), /Duplicate plugin ID: one/);
    await add('two', { web: './missing' });
    await assert.rejects(discoverPluginCatalog(root), /Missing plugin export.*fixture-two.*\.\/missing/);
    for (const metadata of [{ defaultEnabled: undefined }, { id: '' }, { name: '' }, { description: 2 }, { web: undefined }, { order: 'first' }, { unknown: true }]) {
      await add('two', metadata);
      await assert.rejects(discoverPluginCatalog(root), /Invalid piPlugin/);
    }
  });
});

test('catalogs are deterministic, lazy, environment-isolated and atomically remove stale entries', async () => {
  await fixture(async ({ root, add }) => {
    await add('z', { order: 0 });
    await add('a', { host: './catalog/host', web: undefined }, { './catalog/host': { import: './dist/catalog/host.js' } });
    await generatePluginCatalogs(root);
    const webPath = new URL('packages/pi-chat/src/generated/plugin-catalog-web.ts', root);
    const hostPath = new URL('packages/pi-chat/src/generated/plugin-catalog-host.ts', root);
    const web = await readFile(webPath, 'utf8');
    const host = await readFile(hostPath, 'utf8');
    assert.match(web, /load: \(\) => import\("fixture-z\/catalog\/web"\)/);
    // Host-only metadata stays listable in the browser without importing host code.
    assert.match(web, /"id": "a"/);
    assert.doesNotMatch(web, /load: \(\) => import\("fixture-a|"catalog\/host"|node:/);
    assert.match(host, /load: \(\) => import\("fixture-a\/catalog\/host"\)/);
    assert.match(host, /"id": "a"/);
    assert.doesNotMatch(host, /"id": "z"/);
    assert.doesNotMatch(host, /fixture-z|catalog\/web/);
    await generatePluginCatalogs(root);
    assert.equal(await readFile(webPath, 'utf8'), web);
    await add('b', { order: -1 });
    await generatePluginCatalogs(root);
    assert.ok((await readFile(webPath, 'utf8')).indexOf('"id": "b"') < (await readFile(webPath, 'utf8')).indexOf('"id": "z"'));
    await rm(new URL('plugins/z/', root), { recursive: true });
    await generatePluginCatalogs(root);
    assert.doesNotMatch(await readFile(webPath, 'utf8'), /fixture-z/);
    await add('bad', { web: './missing' });
    const before = await readFile(webPath, 'utf8');
    await assert.rejects(generatePluginCatalogs(root), /Missing plugin export/);
    assert.equal(await readFile(webPath, 'utf8'), before);
  });
});

test('derives embedding dependencies and lockfile edges, including removed and renamed plugins', async () => {
  await fixture(async ({ root, add }) => {
    await mkdir(new URL('packages/pi-chat/', root), { recursive: true });
    const manifestUrl = new URL('packages/pi-chat/package.json', root);
    const lockUrl = new URL('package-lock.json', root);
    await writeFile(manifestUrl, JSON.stringify({ dependencies: { 'fixture-old': '1.0.0', react: '19.0.0' } }));
    await writeFile(lockUrl, JSON.stringify({ packages: {
      'node_modules/fixture-old': { resolved: 'plugins/old', link: true },
      'packages/pi-chat': { dependencies: {} },
    } }));
    await add('new');
    await syncPluginDependencies(await discoverPluginCatalog(root), root);
    const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));
    const lock = JSON.parse(await readFile(lockUrl, 'utf8'));
    assert.deepEqual(manifest.dependencies, { react: '19.0.0', 'fixture-new': '1.0.0' });
    assert.deepEqual(lock.packages['packages/pi-chat'].dependencies, manifest.dependencies);
  });
});

test('current catalogs retain UI order and only dedicated environment entries', async () => {
  const plugins = await discoverPluginCatalog();
  for (const environment of ['web', 'host']) {
    const catalog = await readFile(new URL(`../../packages/pi-chat/src/generated/plugin-catalog-${environment}.ts`, import.meta.url), 'utf8');
    const listed = environment === 'web' ? plugins : plugins.filter(({ metadata }) => metadata.host);
    const entries = [...catalog.matchAll(/\.\.\.(\{\n[\s\S]*?^\})/gm)].map(([, data]) => JSON.parse(data));
    assert.deepEqual(entries.map(({ id, defaultEnabled }) => ({ id, defaultEnabled })),
      listed.map(({ manifest: { piPlugin: { id, defaultEnabled } } }) => ({ id, defaultEnabled })), `${environment} catalog metadata`);
    assert.deepEqual([...catalog.matchAll(/import\("([^"]+)"\)/g)].map(([, specifier]) => specifier),
      listed.filter(({ metadata }) => metadata[environment]).map(({ manifest, metadata }) => manifest.name + metadata[environment].slice(1)),
      `${environment} catalog loaders`);
  }
  for (const { manifest, metadata, directory } of plugins) {
    for (const environment of ['host', 'web']) {
      if (!metadata[environment]) continue;
      const source = await readFile(new URL(`../../${directory}/src/catalog/${environment}.ts`, import.meta.url), 'utf8');
      assert.equal(manifest.exports[metadata[environment]].import, `./dist/catalog/${environment}.js`);
      if (environment === 'web') assert.doesNotMatch(source, /from\s+["'][^"']*\/host|node:/);
      else assert.match(source, /createPlugin/);
    }
  }
});

test('native settings schemas are declared by host plugins and never include values', async () => {
  await fixture(async ({ root, add }) => {
    const settings = [{ id: 'apiUrl', label: 'Server URL', type: 'url' }, { id: 'apiKey', label: 'API key', type: 'secret' }];
    const exports = { './catalog/host': { import: './dist/catalog/host.js' } };
    await add('configurable', { host: './catalog/host', web: undefined, settings }, exports);
    await add('plain');
    await generatePluginCatalogs(root);
    const path = new URL('packages/pi-chat/src/generated/plugin-settings.json', root);
    assert.deepEqual(JSON.parse(await readFile(path, 'utf8')), [{ id: 'configurable', name: 'configurable', settings }]);
    for (const invalid of [[settings[0], settings[0]], [{ ...settings[1], default: 'secret' }], [], [{ ...settings[0], type: 'unknown' }]]) {
      await add('configurable', { host: './catalog/host', web: undefined, settings: invalid }, exports);
      await assert.rejects(generatePluginCatalogs(root), /Invalid piPlugin metadata/);
    }
    await add('plain', { settings });
    await assert.rejects(generatePluginCatalogs(root), /Invalid piPlugin metadata/);
  });
});

test('missing metadata is rejected for a plugin workspace', async () => {
  await fixture(async ({ root }) => {
    await mkdir(new URL('plugins/invalid/', root), { recursive: true });
    await writeFile(new URL('plugins/invalid/package.json', root), JSON.stringify({ name: 'invalid' }));
    await assert.rejects(discoverPluginCatalog(root), /Invalid piPlugin.*invalid/);
  });
});
