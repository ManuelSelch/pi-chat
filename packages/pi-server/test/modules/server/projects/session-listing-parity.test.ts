import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { SessionManager } from "@earendil-works/pi-coding-agent";
import { afterEach, describe, expect, it } from "vitest";
import { PiSessionStore } from "../../../../src/projects/pi-session-store.js";

interface ComparableRecord {
  path: string;
  id: string;
  cwd?: string;
  created: Date;
  modified: Date;
  messageCount: number;
  firstMessage?: string;
}
const comparable = (session: ComparableRecord) => ({
  file: basename(session.path),
  id: session.id,
  cwd: session.cwd ?? "",
  created: session.created.getTime(),
  modified: session.modified.getTime(),
  messageCount: session.messageCount,
  firstMessage: session.firstMessage,
});
const byFile = (a: { file: string }, b: { file: string }) => a.file.localeCompare(b.file);

/** Guards that the server-owned parser reproduces the SDK listing the
 *  catalogue used to consume, so cached records cannot silently drift. */
describe("session listing parity", () => {
  const roots: string[] = [];
  afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

  it("matches the SDK listing for representative transcripts", async () => {
    const agentDir = await realpath(await mkdtemp(join(tmpdir(), "pi-listing-parity-")));
    roots.push(agentDir);
    const directory = join(agentDir, "sessions", "project");
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "a.jsonl"), [
      JSON.stringify({ type: "session", version: 3, id: "a", cwd: "/work/a", timestamp: "2024-01-01T00:00:00.000Z" }),
      JSON.stringify({ type: "message", timestamp: "2024-01-01T00:00:01.000Z", message: { role: "user", content: "Hello", timestamp: 1000 } }),
      JSON.stringify({ type: "message", timestamp: "2024-01-01T00:00:02.000Z", message: { role: "assistant", content: [{ type: "text", text: "Hi there" }, { type: "tool_use", id: "x", name: "read", input: {} }], timestamp: 2000 } }),
      "",
      "not json",
      JSON.stringify({ type: "message", timestamp: "2024-01-01T00:00:03.000Z", message: { role: "tool", content: "tool result", timestamp: 3000 } }),
      JSON.stringify({ type: "session_info", name: "Named", autoTitle: true }),
    ].join("\n") + "\n");
    await writeFile(join(directory, "b.jsonl"),
      JSON.stringify({ type: "session", version: 3, id: "b", cwd: "", timestamp: "2024-02-01T00:00:00.000Z" }) + "\n");
    await writeFile(join(directory, "c.jsonl"), [
      JSON.stringify({ type: "session", version: 3, id: "c", cwd: "/work/c", timestamp: "2024-03-01T00:00:00.000Z" }),
      JSON.stringify({ type: "message", message: { role: "assistant", content: "greeting", timestamp: 5000 } }),
      JSON.stringify({ type: "message", message: { role: "user", content: "question", timestamp: 6000 } }),
    ].join("\n") + "\n");
    await writeFile(join(directory, "headerless.jsonl"),
      JSON.stringify({ type: "message", message: { role: "user", content: "orphan" } }) + "\n");

    const previous = process.env.PI_CODING_AGENT_DIR;
    process.env.PI_CODING_AGENT_DIR = agentDir;
    try {
      const expected = await SessionManager.listAll();
      const actual = await new PiSessionStore().listAll();
      expect(actual.map(comparable).sort(byFile)).toEqual(expected.map(comparable).sort(byFile));
      expect(actual).toHaveLength(3);
    } finally {
      if (previous === undefined) delete process.env.PI_CODING_AGENT_DIR;
      else process.env.PI_CODING_AGENT_DIR = previous;
    }
  });
});
