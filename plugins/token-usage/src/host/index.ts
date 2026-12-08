import { realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { definePlugin, type HostPluginEntry } from "@manuelselch/pi-sdk/plugins";
import { tokenUsageContract, type UsageSnapshot } from "../contract.js";
import { aggregateUsage, usagePoints, type UsageMeta } from "../domain/aggregate.js";
import { createSessionScanner, type SessionScanner } from "./session-scan.js";
import { createRepositoryResolver, projectKeysByCwd, type RepositoryLookup } from "./repository-resolver.js";
import { activityContract } from "../activity/contract.js";
import { aggregateActivity } from "../activity/domain/aggregate.js";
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

export function createTokenUsageHost(scanner: SessionScanner = createSessionScanner(), resolver: RepositoryLookup = createRepositoryResolver(), clock: () => number = Date.now): HostPluginEntry {
  return {
    async setup(ctx) {
      ctx.provide(activityContract, {
        snapshot: async (input) => {
          try {
            const index = await scanner.scan(input.refresh);
            const keys = await projectKeysByCwd(index, resolver);
            const sessionPath = input.scope.kind === "session" ? input.scope.sessionPath : null;
            const scope = sessionPath
              ? { kind: "session" as const, sessionPath: await realpath(sessionPath).catch(() => resolve(sessionPath)) }
              : input.scope;
            return { ok: true as const, value: aggregateActivity(index, keys, scope, input.range, clock()) };
          } catch (error) {
            return { ok: false as const, error: { code: "scanFailed" as const, message: error instanceof Error ? error.message : "Unable to read local sessions." } };
          }
        },
      });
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
export * from "../activity/contract.js";
export const tokenUsagePlugin = definePlugin({
  id: "token-usage",
  provides: [tokenUsageContract, activityContract],
  host: () => createTokenUsageHost(),
});
