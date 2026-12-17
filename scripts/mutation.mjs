import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mutationModules from '../config/mutation-modules.json' with { type: 'json' };

const usage = 'Usage: npm run test:mutation -- <module> | --package <package> | --all | --list';
export { mutationModules };

export function selectModules(args, inventory = mutationModules) {
  const [target, group] = args;
  if (target === '--all' && args.length === 1) return Object.keys(inventory);
  if (target === '--package' && args.length === 2 && group && !group.startsWith('-')) {
    const ids = Object.keys(inventory).filter(id => inventory[id].package === group);
    if (!ids.length) throw new Error(`No mutation modules registered for package "${group}".`);
    return ids;
  }
  if (args.length !== 1 || !target || target.startsWith('-')) throw new Error(usage);
  if (!Object.hasOwn(inventory, target)) throw new Error(`Unknown mutation module "${target}". Use --list.`);
  return [target];
}

export function strykerOptions(id, { mutate, testFiles, minimumScore }) {
  const report = `reports/mutation/${id}`;
  return {
    testRunner: 'vitest',
    coverageAnalysis: 'perTest',
    mutate,
    testFiles,
    reporters: ['clear-text', 'html', 'json'],
    htmlReporter: { fileName: `${report}.html` },
    jsonReporter: { fileName: `${report}.json` },
    concurrency: 2,
    ...(minimumScore === undefined
      ? {}
      : { thresholds: { high: minimumScore, low: minimumScore, break: minimumScore } }),
  };
}

async function main(args) {
  if (args.length === 1 && args[0] === '--list') {
    for (const [id, scope] of Object.entries(mutationModules)) console.log(`${id}\t${scope.package}`);
    return;
  }
  const ids = selectModules(args);
  const { Stryker } = await import('@stryker-mutator/core');
  process.chdir(fileURLToPath(new URL('../', import.meta.url)));
  for (const id of ids) {
    console.log(`\nMutation scope: ${id}`);
    try {
      await new Stryker(strykerOptions(id, mutationModules[id])).runMutationTest();
    } catch (error) {
      console.error(`${id}: ${error.message}`);
      process.exitCode = 1;
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
