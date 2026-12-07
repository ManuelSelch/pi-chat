import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const protocol = new URL('packages/pi-sdk-typescript/protocol/', root);
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run through npm run verify:protocol.');
async function snapshot() {
  const paths = (await readdir(protocol, { recursive: true, withFileTypes: true })).filter(entry => entry.isFile()).map(entry => new URL(entry.name, `file://${entry.parentPath}/`));
  return Object.fromEntries(await Promise.all(paths.sort((a, b) => a.href.localeCompare(b.href)).map(async path => [path.href, await readFile(path, 'utf8')])));
}
const before = await snapshot();
for (const script of ['protocol:generate', 'probe:swift:generate'])
  execFileSync(process.execPath, [npm, 'run', script, '-w', '@manuelselch/pi-sdk'], { cwd: fileURLToPath(root), stdio: 'inherit' });
// Compare the working inputs, not HEAD: intentional uncommitted contract updates are valid,
// but any stale, missing or extra generated artifact still fails verification.
assert.deepEqual(await snapshot(), before, 'Generated protocol artifacts were stale; review regenerated files and rerun verification.');
