import { describe, expect, it } from "vitest";
import type { HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { createTokenUsageHost } from "../index.js";
import type { StatsIndex } from "../../vendor/pi-stats/types.js";

const NOW = Date.now();

function index(): StatsIndex {
  return {
    sessions: [{
      path: "/s.jsonl", sessionId: "s", cwd: "/work/a", createdAt: NOW, lastActivityAt: NOW, source: "main",
      usage: [{ fingerprint: "f", timestamp: NOW, model: "openai-codex/gpt", provider: "openai-codex", usage: { input: 10, output: 1, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0.1, calls: 1 }, kind: "assistant" }],
      toolCalls: [],
    }],
    usage: [],
    toolCalls: [],
    diagnostics: { discoveredFiles: 1, parsedFiles: 1, reusedFiles: 0, ignoredFiles: 0, unreadableFiles: 0, malformedLines: 0 },
  };
}

async function setup(scanner: { scan(refresh: boolean): Promise<StatsIndex> }) {
  const provided = new Map<string, unknown>();
  const context = {
    signal: { throwIfAborted() {} },
    provide: (contract: { id: string }, implementation: unknown) => { provided.set(contract.id, implementation); },
    onCleanup() {},
  } as unknown as HostPluginContext;
  await createTokenUsageHost(scanner).setup(context);
  return provided.get("token-usage") as { snapshot(input: { refresh: boolean }): Promise<{ ok: boolean; value?: { ranges: { all: { totals: { calls: number } } } }; error?: { message: string } }> };
}

describe("token-usage host", () => {
  it("returns a snapshot over the contract", async () => {
    const implementation = await setup({ scan: async () => index() });

    const result = await implementation.snapshot({ refresh: false });

    expect(result.ok).toBe(true);
    expect(result.value?.ranges.all.totals.calls).toBe(1);
  });

  it("reports a scan failure as a contract error", async () => {
    const implementation = await setup({ scan: async () => { throw new Error("boom"); } });

    const result = await implementation.snapshot({ refresh: true });

    expect(result).toMatchObject({ ok: false, error: { code: "scanFailed", message: "boom" } });
  });
});
