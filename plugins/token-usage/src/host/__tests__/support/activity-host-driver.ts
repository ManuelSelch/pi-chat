/**
 * Approved mechanics: isolated transcripts scanned through the real host RPC.
 * Owns temporary transcript files, real activity scanning/aggregation and host RPC;
 * repository lookup and clock are controlled. No real user session store is read.
 *
 * "activity-history", frozen at Dec 8 2026, 18:00 local:
 * - current: /repo/chat/worktrees/activity, Dec 8 10:00:
 *   user u1, assistant a1 requesting read r1 + bash b1,
 *   successful r1, failed b1, assistant a2 requesting codemode c1,
 *   successful c1; at 11:00 user u2, assistant a3 requesting edit e1 (pending).
 *   a2 has no usage; a3 has no text. Both are still assistant messages.
 * - sibling: /repo/chat, Dec 7 10:00: user u3, assistant a4,
 *   read r2 requested and completed successfully.
 * - other: /repo/server, Dec 8 10:00: user u4, assistant a5,
 *   bash b2 requested and completed successfully.
 * - child: persisted subagent /repo/chat, Dec 8 10:00:
 *   user u5, assistant a6, read r3 requested and completed successfully.
 * - fork: same project, copies current's entry ids and tool-call ids verbatim.
 * - metadata, custom messages, compaction entries and usage sidecars are present;
 *   none counts as a human/assistant message or tool invocation.
 * /repo/chat/worktrees/activity resolves to /repo/chat; /repo/server stays separate.
 * Scope before deduplication: current/fork retain their own visible history.
 * Aggregate scopes deduplicate copied entry ids/tool-call ids across files.
 */
import { mkdtemp, mkdir, writeFile, appendFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect } from "vitest";
import type { HostPluginContext } from "@manuelselch/pi-sdk/plugins";
import { createTokenUsageHost } from "../../index.js";
import { scanStats } from "../../../vendor/pi-stats/cache.js";
import { activityContract, type ActivitySnapshot, type ActivityTotals, type ActivityRange } from "../../../activity/contract.js";
export type ActivityScope = "all" | "current" | "fork" | "chat" | "server";
type Input = ReturnType<typeof activityContract.methods.snapshot.input.parse>;
type Result = ReturnType<typeof activityContract.methods.snapshot.output.parse>;
const now = new Date(2026, 11, 8, 18).getTime();
const at = (day = 8, hour = 10) => new Date(2026, 11, day, hour).getTime();
const msg = (id: string, role: string, content: unknown = [], timestamp = at(), extra = {}) => ({
  type: "message", id, timestamp, message: { role, content, timestamp, ...extra },
});
const call = (id: string, name: string) => ({ type: "toolCall", id, name, arguments: {} });
const result = (id: string, name: string, isError = false, timestamp = at()) => msg(`result-${id}`, "toolResult", [], timestamp, { toolCallId: id, toolName: name, isError });

export class ActivityHostDriver {
  private root = "";
  private rpc!: { snapshot(input: Input): Promise<Result> };
  private response!: Result;
  private fail = false;
  private range: ActivityRange = "7d";
  private projectTotals = new Map<string, ActivityTotals>();
  private snapshot(): ActivitySnapshot {
    expect(this.response.ok).toBe(true);
    if (!this.response.ok) throw new Error(this.response.error.message);
    return this.response.value;
  }
  async givenHistory(): Promise<void> {
    this.root = await mkdtemp(join(tmpdir(), "activity-host-"));
    const current = [
      msg("u1", "user", "private prompt"),
      msg("a1", "assistant", [call("r1", "read"), call("b1", "bash")], at(), { usage: { input: 1 } }),
      result("r1", "read"), result("b1", "bash", true),
      msg("a2", "assistant", [call("c1", "codemode")]), result("c1", "codemode"),
      msg("u2", "user", "private prompt", at(8, 11)), msg("a3", "assistant", [call("e1", "edit")], at(8, 11)),
      { type: "custom", id: "custom", message: { role: "assistant" }, timestamp: at() },
      { type: "compaction", id: "compact", timestamp: at(), usage: { input: 2 } },
      { type: "usage", id: "usage", timestamp: at(), usage: { input: 2 } },
      { type: "message", id: "meta", timestamp: at(), message: { role: "custom", content: "metadata" } },
    ];
    const single = (u: string, a: string, id: string, tool: string, day = 8) => [msg(u, "user", [], at(day)), msg(a, "assistant", [call(id, tool)], at(day)), result(id, tool, false, at(day))];
    for (const [id, cwd, entries, file] of [
      ["current", "/repo/chat/worktrees/activity", current, "current.jsonl"],
      ["fork", "/repo/chat", current, "fork.jsonl"],
      ["sibling", "/repo/chat", single("u3", "a4", "r2", "read", 7), "sibling.jsonl"],
      ["other", "/repo/server", single("u4", "a5", "b2", "bash"), "other.jsonl"],
      ["child", "/repo/chat", single("u5", "a6", "r3", "read"), "run-1/session.jsonl"],
    ] as const) {
      const path = join(this.root, "sessions", file);
      await mkdir(join(path, ".."), { recursive: true });
      await writeFile(path, [...[{ type: "session", id, cwd, timestamp: at(7) }], ...entries].map(x => JSON.stringify(x)).join("\n") + "\n");
    }
    await mkdir(join(this.root, "extension"));
    await writeFile(join(this.root, "extension/usage.jsonl"), JSON.stringify({ v: 1, id: "sidecar", ts: at(), usage: { input: 3 } }) + "\n");
    const scanner = { scan: async (refresh: boolean) => {
      if (this.fail) { this.fail = false; throw new Error("controlled scan failure"); }
      return scanStats({ agentDir: this.root, sessionRoots: [join(this.root, "sessions")], env: {}, force: refresh });
    } };
    await createTokenUsageHost(scanner, { repositoryRoot: async cwd => cwd.startsWith("/repo/chat") ? "/repo/chat" : cwd }, () => now).setup({
      provide: (contract: { id: string }, implementation: unknown) => { if (contract.id === activityContract.id) this.rpc = implementation as typeof this.rpc; },
      onCleanup() {}, signal: { throwIfAborted() {} },
    } as unknown as HostPluginContext);
  }
  async request(scope: ActivityScope, range: ActivityRange = "7d", refresh = false): Promise<void> {
    this.range = range;
    this.response = activityContract.methods.snapshot.output.parse(await this.rpc.snapshot({ refresh, range, scope: scope === "all" ? { kind: "all" } : scope === "current" || scope === "fork" ? { kind: "session", sessionPath: join(this.root, "sessions", `${scope}.jsonl`) } : { kind: "project", project: `/repo/${scope}` } }));
    if (scope === "all" && this.response.ok) {
      this.projectTotals.clear();
      for (const project of this.response.value.availableProjects) {
        const result = await this.rpc.snapshot({ refresh: false, range, scope: { kind: "project", project: project.key } });
        expect(result.ok).toBe(true);
        if (result.ok) this.projectTotals.set(project.label, result.value.totals);
      }
    }
  }
  shouldHaveTotals(totals: ActivityTotals): void { expect(this.snapshot().totals).toEqual(totals); }
  shouldHaveTools(rows: Record<string, { calls: number; failed: number }>): void {
    expect(Object.fromEntries(this.snapshot().tools.map(row => [row.key, { calls: row.calls.reduce((a,b) => a+b, 0), failed: row.failed.reduce((a,b) => a+b, 0) }]))).toEqual(rows);
  }
  shouldHaveProjects(rows: Record<string, ActivityTotals>): void {
    expect(this.snapshot().projects.map(row => row.label).sort()).toEqual(Object.keys(rows).sort());
    for (const [label, totals] of Object.entries(rows)) {
      expect(this.projectTotals.get(label)).toEqual(totals);
      const row = this.snapshot().projects.find(row => row.label === label)!;
      expect(row.calls.reduce((a,b) => a+b, 0)).toBe(totals.toolCalls);
      expect(row.failed.reduce((a,b) => a+b, 0)).toBe(totals.failed);
    }
  }
  shouldHaveBucket(label: string, totals: ActivityTotals): void {
    const value = this.snapshot(); const i = value.buckets.indexOf(label);
    expect(i).toBeGreaterThanOrEqual(0);
    expect({ human: value.messages.human[i], assistant: value.messages.assistant[i], toolCalls: value.messages.toolCalls[i], failed: value.tools.reduce((sum,row) => sum + row.failed[i]!, 0) }).toEqual(totals);
  }
  async appendCompletedToolToCurrent(name: string): Promise<void> {
    await appendFile(join(this.root, "sessions/current.jsonl"), [msg("a7", "assistant", [call("r4", name)], at(8, 12)), result("r4", name, false, at(8, 12))].map(x => JSON.stringify(x)).join("\n") + "\n");
  }
  async refresh(scope: ActivityScope): Promise<void> { await this.request(scope, this.range, true); }
  async failNextScan(): Promise<void> { this.fail = true; }
  shouldReportScanFailure(): void { expect(this.response).toEqual({ ok: false, error: { code: "scanFailed", message: "controlled scan failure" } }); }
  async dispose(): Promise<void> { if (this.root) await rm(this.root, { recursive: true, force: true }); }
}
