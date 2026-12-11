import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { existsSync, statSync, chmodSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// The repository's dependency preparation deliberately ignores install scripts.
// Prepare only this plugin's pinned native dependency, not arbitrary packages.
if (process.platform !== 'win32') {
  mkdirSync('dist/host', { recursive: true });
  execFileSync('/usr/bin/cc', ['-std=c99', '-O2', '-Wall', '-Wextra', 'native/session.c', '-o', 'dist/host/terminal-session'], { stdio: 'inherit' });
  const require = createRequire(import.meta.url);
  const root = dirname(require.resolve('node-pty/package.json'));
  const candidates = ['build/Release', 'build/Debug', `prebuilds/${process.platform}-${process.arch}`];
  let directory = candidates.map(name => join(root, name)).find(path => existsSync(join(path, 'pty.node')));
  if (!directory) {
    const nodeGyp = process.env.npm_config_node_gyp;
    if (!nodeGyp) throw new Error('node-pty requires a native build. Run this build through npm with Python and platform C++ build tools installed.');
    execFileSync(process.execPath, [nodeGyp, 'rebuild'], { cwd: root, stdio: 'inherit' });
    directory = join(root, 'build/Release');
  }
  const helper = join(directory, 'spawn-helper');
  if (existsSync(helper)) {
    const mode = statSync(helper).mode;
    if (!(mode & 0o100)) chmodSync(helper, mode | 0o100);
  }
}
