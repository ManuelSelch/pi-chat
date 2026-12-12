import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pluginWorkspaces, workspaceRoot } from './plugin-workspaces.mjs';

const chat = 'packages/pi-chat';
const server = 'packages/pi-server';
const root = fileURLToPath(workspaceRoot);

export function workspaceLcov(report, workspace, rootDirectory) {
  const directory = resolve(rootDirectory, workspace);
  return report.replace(/^SF:(.+)$/gm, (_line, source) => {
    const absolute = isAbsolute(source) ? source : resolve(directory, source);
    const local = relative(directory, absolute).replaceAll('\\', '/');
    if (!local.startsWith('src/') || local.includes('/../')) throw new Error(`Coverage outside workspace source: ${source}`);
    return `SF:${workspace}/${local}`;
  });
}

function run(workspace, script, args = []) {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Run coverage through an npm script');
  execFileSync(process.execPath, [npm, 'run', script, '-w', workspace, '--', ...args], { cwd: root, stdio: 'inherit' });
}

function runVitest(workspace, script = 'test') {
  run(workspace, script, [
    '--coverage', '--coverage.provider=v8', '--coverage.reporter=lcov', '--coverage.reporter=text-summary',
    '--coverage.include=src/**/*.{ts,tsx,js,mjs}', '--coverage.exclude=**/{__test__,__tests__}/**', '--coverage.exclude=**/*.d.ts',
  ]);
}

async function collect(workspaces, output, input = 'coverage') {
  const reports = [];
  for (const workspace of workspaces) {
    const report = await readFile(resolve(root, workspace, input, 'lcov.info'), 'utf8');
    if (!/^SF:/m.test(report)) throw new Error(`Empty coverage report for ${workspace}`);
    reports.push(workspaceLcov(report, workspace, root));
  }
  await mkdir(resolve(root, output), { recursive: true });
  await writeFile(resolve(root, output, 'lcov.info'), reports.join('\n'));
}

async function coverage(suite) {
  switch (suite) {
    case 'unit':
      runVitest(chat);
      await collect([chat], 'coverage');
      break;
    case 'e2e':
      run(chat, 'test:e2e:coverage', process.argv.slice(3));
      await collect([chat], 'coverage-e2e', 'coverage-e2e');
      break;
    case 'packages': {
      const plugins = await pluginWorkspaces();
      const workspaces = ['packages/pi-sdk-typescript', ...plugins.map(plugin => plugin.directory), server, 'packages/code-review'];
      for (const workspace of workspaces) {
        runVitest(workspace, workspace === server ? 'test:unit' : 'test');
        if (workspace === server) run(server, 'test:package');
      }
      await collect(workspaces, 'coverage-packages');
      break;
    }
    default:
      throw new Error(`Unknown coverage suite: ${suite}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await coverage(process.argv[2]);
