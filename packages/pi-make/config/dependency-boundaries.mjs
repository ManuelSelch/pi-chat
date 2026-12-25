import { globSync, readFileSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const chat = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(chat, '../..');
const web = resolve(chat, 'src/web');
const shared = resolve(chat, 'src/shared');
const nodeOnly = ['src/host', 'src/shared/node', 'src/generated/plugin-catalog-host.ts', 'src/generated/plugin-catalog-host.js', 'extension']
  .map(path => resolve(chat, path));
const webShared = ['components', 'config', 'hooks', 'lib', 'types', 'utils'].map(path => resolve(web, path));
const webUpper = ['app', 'features'].map(path => resolve(web, path));
const readManifest = directory => JSON.parse(readFileSync(resolve(directory, 'package.json'), 'utf8'));
const workspaces = globSync(readManifest(root).workspaces.map(pattern => `${pattern}/package.json`), { cwd: root })
  .map(file => resolve(root, dirname(file)))
  .filter(directory => directory !== resolve(chat))
  .map(directory => ({ directory, ...readManifest(directory) }));

function within(rootPath, path) {
  const offset = relative(rootPath, path);
  return offset !== '..' && !offset.startsWith(`..${sep}`) && !isAbsolute(offset);
}

function publicEntry(exports, entry) {
  if (Object.hasOwn(exports ?? {}, entry)) return exports[entry] !== null;
  return Object.entries(exports ?? {}).some(([key, target]) => {
    if (target === null) return false;
    const [prefix, suffix] = key.split('*');
    return suffix !== undefined && entry.startsWith(prefix) && entry.endsWith(suffix)
      && entry.length > prefix.length + suffix.length;
  });
}

export const dependencyBoundaries = {
  meta: {
    schema: [],
    messages: {
      browserHost: 'Browser code cannot import Node or host-only module {{id}}.',
      sharedUpward: 'Shared UI cannot import app or feature module {{id}}.',
      workspaceExport: 'Import {{name}} through its public package exports, not {{id}}.',
    },
  },
  create(context) {
    const file = context.physicalFilename;
    const test = /(?:^|[/\\])__tests?__(?:[/\\]|$)/.test(file)
      || /\.(?:test|spec)\.[^/\\]+$/.test(file);
    const browser = !test && (within(web, file) || (within(shared, file) && !nodeOnly.some(path => within(path, file))));
    const sharedUI = !test && webShared.some(path => within(path, file));

    function check(node) {
      const id = node?.value ?? (node?.type === 'TemplateLiteral' && !node.expressions.length ? node.quasis[0].value.cooked : null);
      if (typeof id !== 'string') return;
      const target = id.startsWith('./') || id.startsWith('../') || isAbsolute(id) ? resolve(dirname(file), id) : null;
      const workspace = workspaces.find(({ directory, name }) => target ? within(directory, target) : id === name || id.startsWith(`${name}/`));
      const browserHost = target ? nodeOnly.some(path => within(path, target)) : isBuiltin(id) || id === 'node-pty'
        || id === '@earendil-works/pi-coding-agent' || workspace?.name === '@manuelselch/pi-server'
        || /^@manuelselch\/pi-plugin-[^/]+\/host(?:\/|$)/.test(id);
      if (browser && browserHost) context.report({ node, messageId: 'browserHost', data: { id } });
      if (sharedUI && target && webUpper.some(path => within(path, target))) {
        context.report({ node, messageId: 'sharedUpward', data: { id } });
      }
      if (workspace && (target || !publicEntry(workspace.exports, id === workspace.name ? '.' : `.${id.slice(workspace.name.length)}`))) {
        context.report({ node, messageId: 'workspaceExport', data: { id, name: workspace.name } });
      }
    }

    return {
      ImportDeclaration: node => check(node.source),
      ExportNamedDeclaration: node => check(node.source),
      ExportAllDeclaration: node => check(node.source),
      ImportExpression: node => check(node.source),
      TSImportType: node => check(node.source ?? node.argument?.literal),
      TSExternalModuleReference: node => check(node.expression),
      CallExpression: node => {
        if (node.callee.type === 'Identifier' && node.callee.name === 'require') check(node.arguments[0]);
      },
    };
  },
};
