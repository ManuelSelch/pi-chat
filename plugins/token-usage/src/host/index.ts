import { definePlugin, type HostPluginEntry } from "@manuelselch/pi-sdk/plugins";
import { tokenUsageContract, type UsageSnapshot } from "../contract.js";
import { aggregateUsage, usagePoints, type UsageMeta } from "../domain/aggregate.js";
import { createSessionScanner, type SessionScanner } from "./session-scan.js";
import { createRepositoryResolver, projectKeysByCwd, type RepositoryLookup } from "./repository-resolver.js";
import type { StatsIndex } from "../vendor/pi-stats/types.js";

type SnapshotResult = ReturnType<typeof tokenUsageContract.methods.snapshot.output.parse>;

function metaFromIndex(index: StatsIndex): UsageMeta {
  let mainSessionCount = 0;
  let subagentSessionCount = 0;
  for (const session of index.sessions) {
    if (session.source === "subagent") subagentSessionCount++;
    else mainSessionCount++;
  }
  return { sessionCount: index.sessions.length, mainSessionCount, subagentSessionCount };
}

export function createTokenUsageHost(scanner: SessionScanner = createSessionScanner(), resolver: RepositoryLookup = createRepositoryResolver()): HostPluginEntry {
  return {
    async setup(ctx) {
      ctx.provide(tokenUsageContract, {
        snapshot: async (input): Promise<SnapshotResult> => {
          try {
            const index = await scanner.scan(input.refresh);
            const keys = await projectKeysByCwd(index, resolver);
            const value: UsageSnapshot = aggregateUsage(usagePoints(index, (cwd) => keys.get(cwd) ?? cwd), metaFromIndex(index), Date.now());
            return { ok: true, value };
          } catch (error) {
            return {
              ok: false,
              error: { code: "scanFailed", message: error instanceof Error ? error.message : "Unable to read local sessions." },
            };
          }
        },
      });
    },
  };
}

export * from "../contract.js";
export const tokenUsagePlugin = definePlugin({
  id: "token-usage",
  provides: [tokenUsageContract],
  host: () => createTokenUsageHost(),
});
