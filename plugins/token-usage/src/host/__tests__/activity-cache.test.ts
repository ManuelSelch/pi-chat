import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { scanStats, statsCachePath } from "../../vendor/pi-stats/cache.js";

test("the preceding cache revision is reparsed for measured context", async () => {
  const root = await mkdtemp(join(tmpdir(), "context-cache-"));
  try {
    const sessionRoots = [join(root, "sessions")];
    await mkdir(sessionRoots[0]!);
    const timestamp = new Date(2026, 11, 8, 10).getTime();
    await writeFile(join(sessionRoots[0]!, "session.jsonl"), [
      { type: "session", id: "s", cwd: "/repo", timestamp },
      { type: "message", id: "a", timestamp, message: { role: "assistant", content: "private response", usage: { cacheRead: 12000 } } },
    ].map(entry => JSON.stringify(entry)).join("\n"));
    const options = { agentDir: root, sessionRoots, env: {} };
    await scanStats(options);
    const path = statsCachePath(root);
    const cache = JSON.parse(await readFile(path, "utf8"));
    cache.version = 6;
    for (const file of Object.values(cache.files) as { session: { activityMessages: Record<string, unknown>[] } }[]) {
      delete file.session.activityMessages[0]!.context;
    }
    await writeFile(path, JSON.stringify(cache));

    const reparsed = await scanStats(options);

    expect(reparsed.diagnostics.parsedFiles).toBe(1);
    expect(reparsed.sessions[0]?.activityMessages[0]?.context).toEqual({ tokens: 12000 });
    expect(await readFile(path, "utf8")).not.toContain("private response");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("old caches reparse usage-free messages and invocation records, then reuse the new cache", async () => {
  const root = await mkdtemp(join(tmpdir(), "activity-cache-"));
  try {
    await mkdir(join(root, "sessions"));
    const timestamp = new Date(2026, 11, 8, 10).getTime();
    await writeFile(join(root, "sessions/session.jsonl"), [
      { type: "session", id: "s", cwd: "/repo", timestamp },
      { type: "message", id: "u", timestamp, message: { role: "user", content: "private prompt" } },
      { type: "message", id: "a", timestamp, message: { role: "assistant", content: [{ type: "toolCall", id: "r", name: "read", arguments: { path: "private path" } }] } },
    ].map(entry => JSON.stringify(entry)).join("\n"));
    const options = { agentDir: root, sessionRoots: [join(root, "sessions")], env: {} };
    await scanStats(options);
    const cachePath = statsCachePath(root);
    const cache = JSON.parse(await readFile(cachePath, "utf8"));
    cache.version = 4;
    for (const file of Object.values(cache.files) as { session: Record<string, unknown> }[]) {
      delete file.session.activityMessages;
      delete file.session.activityInvocations;
    }
    await writeFile(cachePath, JSON.stringify(cache));

    const reparsed = await scanStats(options);
    expect(reparsed.diagnostics.parsedFiles).toBe(1);
    expect(reparsed.sessions[0]?.usage).toEqual([]);
    expect(reparsed.sessions[0]?.activityMessages.map(record => record.role)).toEqual(["user", "assistant"]);
    expect(reparsed.sessions[0]?.activityInvocations).toEqual([{ fingerprint: "r", timestamp, toolName: "read", requested: true, isError: false }]);
    const persisted = await readFile(cachePath, "utf8");
    expect(JSON.parse(persisted).version).toBe(7);
    expect(persisted).not.toMatch(/private prompt|private path|arguments/);
    const reused = await scanStats(options);
    expect(reused.diagnostics.reusedFiles).toBe(1);
    expect(reused.sessions).toEqual(reparsed.sessions);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
