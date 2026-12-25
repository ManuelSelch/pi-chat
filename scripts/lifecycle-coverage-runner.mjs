import { execFileSync } from 'node:child_process';
import { test } from 'node:test';

// Node's test runner includes V8 data from the detached lifecycle helpers.
test('collects coverage from the lifecycle process scenarios', () => {
  const npm = process.env.npm_execpath;
  if (!npm) throw new Error('Run coverage through an npm script');
  execFileSync(process.execPath, [npm, 'run', 'test', '-w', 'pi-make', '--', 'src/host/lifecycle/__test__'], { stdio: 'inherit' });
});
