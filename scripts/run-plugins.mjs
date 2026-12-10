import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { pluginWorkspaces, workspaceRoot } from './plugin-workspaces.mjs';

const scriptArguments = new Map([
  ['build', ['run', 'build']],
  ['lint', ['run', 'lint']],
  ['typecheck', ['run', 'typecheck']],
  ['test', ['run', 'test']],
  ['test:coverage', ['run', 'test:coverage']],
  ['verify:package', ['run', 'verify:package']],
]);

export function pluginArguments(script, plugins) {
  if (!script) throw new Error('A plugin script name is required');
  if (script === 'watch')
    return ['exec', '--', 'concurrently', '-k', ...plugins.map(({ manifest }) =>
      `npm exec --workspace='${manifest.name.replaceAll("'", "'\\''")}' -- tsc -p tsconfig.json --watch`)];
  const args = scriptArguments.get(script);
  if (!args) throw new Error('Unsupported plugin script');
  return [...args, ...plugins.flatMap(({ directory }) => ['--workspace', directory])];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const plugins = await pluginWorkspaces();
  const args = pluginArguments(process.argv[2], plugins);
  if (plugins.length) {
    if (!process.env.npm_execpath) throw new Error('Run plugin scripts through npm');
    const result = spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
      cwd: workspaceRoot, stdio: 'inherit',
    });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  }
}
