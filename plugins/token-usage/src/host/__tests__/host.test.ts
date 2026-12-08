import { describe, expect, it } from "vitest";
import type { HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { createTokenUsageHost, tokenUsagePlugin } from "../index.js";
import { activityContract } from "../../activity/contract.js";
import type { StatsIndex } from "../../vendor/pi-stats/types.js";

const NOW = Date.now();

function session(cwd: string): StatsIndex["sessions"][number] {
  return {
    path: `/${cwd}.jsonl`, sessionId: cwd, cwd, createdAt: NOW, lastActivityAt: NOW, source: "main",
    usage: [{ fingerprint: `f-${cwd}`, timestamp: NOW, model: "openai-codex/gpt", provider: "openai-codex", usage: { input: 10, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0.1, calls: 1 }, kind: "assistant" }],
    toolCalls: [], activityMessages: [], activityInvocations: [],
  };
}

function index(sessions: StatsIndex["sessions"]): StatsIndex {
  return {
    sessions,
    usage: [],
    toolCalls: [],
    diagnostics: { discoveredFiles: sessions.length, parsedFiles: sessions.length, reusedFiles: 0, ignoredFiles: 0, unreadableFiles: 0, malformedLines: 0 },
  };
}

interface SnapshotValue {
  ranges: { all: { totals: { calls: number }; seriesTotal: { project: number } } };
}
type Implementation = {
  snapshot(input: { refresh: boolean }): Promise<{ ok: boolean; value?: SnapshotValue; error?: { code: string; message: string } }>;
};

async function setup(scanner: { scan(refresh: boolean): Promise<StatsIndex> }, repositoryRoot: (cwd: string) => Promise<string | null> = async (cwd) => cwd) {
  const provided = new Map<string, unknown>();
  const context = {
    signal: { throwIfAborted() {} },
    provide: (contract: { id: string }, implementation: unknown) => { provided.set(contract.id, implementation); },
    onCleanup() {},
  } as unknown as HostPluginContext;
  await createTokenUsageHost(scanner, { repositoryRoot }).setup(context);
  return provided.get("token-usage") as Implementation;
}

describe("token-usage host", () => {
  it("declares the activity contract alongside the unchanged usage contract", () => {
    expect(activityContract.id).toBe("token-usage.activity");
    expect(activityContract.version).toBe(1);
    expect(tokenUsagePlugin.provides).toContain(activityContract);
    expect(tokenUsagePlugin.provides).toHaveLength(2);
  });
  it("returns a snapshot over the contract", async () => {
    const implementation = await setup({ scan: async () => index([session("/work/a")]) });

    const result = await implementation.snapshot({ refresh: false });

    expect(result.ok).toBe(true);
    expect(result.value?.ranges.all.totals.calls).toBe(1);
  });

  it("rolls worktrees into one project through the resolver", async () => {
    const implementation = await setup(
      { scan: async () => index([session("/repo/main"), session("/repo/worktrees/feature")]) },
      async () => "/repo/main",
    );

    const result = await implementation.snapshot({ refresh: false });

    expect(result.value?.ranges.all.seriesTotal.project).toBe(1);
  });

  it("reports a scan failure as a contract error", async () => {
    const implementation = await setup({ scan: async () => { throw new Error("boom"); } });

    const result = await implementation.snapshot({ refresh: true });

    expect(result).toMatchObject({ ok: false, error: { code: "scanFailed", message: "boom" } });
  });
});
