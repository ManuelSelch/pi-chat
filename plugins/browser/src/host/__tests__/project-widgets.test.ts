import { execFile } from "node:child_process";
import { mkdtemp, mkdir, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createProjectWidgets } from "../project-widgets.js";

const exec = promisify(execFile);
let dir: string;
let root: string;
let linked: string;
let file: string;
let widgets: ReturnType<typeof createProjectWidgets>;
let sessions: { sessionId: string; projectPath: string; saved: boolean; status: "idle" }[];
let archive: ReturnType<typeof vi.fn<(ids: readonly string[], action: () => Promise<unknown>) => Promise<void>>>;
const call = (sessionId: string) => ({ sessionId, id: "dashboard" });

beforeEach(async () => {
  dir = await realpath(await mkdtemp(join(tmpdir(), "pi-project-widgets-")));
  root = join(dir, "repo");
  linked = join(dir, "linked");
  file = join(dir, "widgets.json");
  await mkdir(root);
  await exec("git", ["init", "-q", root]);
  await writeFile(join(root, "dashboard.cjs"), `
    const http = require('node:http');
    console.log('Launch ' + process.cwd());
    http.createServer((_, res) => res.end(process.cwd())).listen(Number(process.env.PORT), '127.0.0.1');
  `);
  await exec("git", ["add", "dashboard.cjs"], { cwd: root });
  await exec("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-qm", "Initial"], { cwd: root });
  await exec("git", ["worktree", "add", "-qb", "linked", linked], { cwd: root });
  await mkdir(join(root, "nested"));
  const projects = new Map([["main", root], ["same", join(root, "nested")], ["linked", linked], ["outside", dir]]);
  sessions = [...projects].map(([sessionId, projectPath]) => ({ sessionId, projectPath, saved: true, status: "idle" }));
  archive = vi.fn(async () => {});
  widgets = createProjectWidgets({
    async getSession(sessionId) {
      const projectPath = projects.get(sessionId);
      if (!projectPath) throw new Error("Unavailable");
      return { projectPath };
    },
    async getSessions([path]) { return sessions.filter(session => session.projectPath === path || session.projectPath.startsWith(path + sep)); },
    async withSessionScope(paths, operation, options) {
      return operation({
        sessions: await this.getSessions(paths, options),
        async archiveAndClose(ids, action) { await archive(ids, action); return action(); },
      });
    },
  }, file);
});

afterEach(async () => { await widgets.dispose(); await rm(dir, { recursive: true, force: true }); });

function save(port: number | "auto" = "auto", cwd = ".") {
  return writeFile(file, JSON.stringify({ [join(root, ".git")]: [{ id: "dashboard", name: "Dashboard", cwd, command: "exec node dashboard.cjs", port, path: "/" }] }));
}

it("shares a trusted definition across worktrees but runs the app from each checkout independently", async () => {
  await save();
  expect(await widgets.list({ sessionId: "outside" })).toEqual({ widgets: [] });
  const main = await widgets.list({ sessionId: "main" });
  expect(main.widgets).toEqual([{ id: "dashboard", name: "Dashboard", status: "stopped", url: null, error: null }]);
  expect(await widgets.list({ sessionId: "linked" })).toEqual(main);
  expect(await widgets.start(call("missing"))).toBe(false);
  expect(await widgets.start({ ...call("main"), id: "unsaved" })).toBe(false);
  expect(await Promise.all([widgets.start(call("main")), widgets.start(call("same")), widgets.start(call("linked"))])).toEqual([true, true, true]);
  const app = async (sessionId: string) => (await widgets.list({ sessionId })).widgets[0]!;
  await vi.waitFor(async () => {
    expect((await app("main")).status).toBe("ready");
    expect((await app("linked")).status).toBe("ready");
  }, { timeout: 5000 });
  const mainUrl = (await app("main")).url!;
  const linkedUrl = (await app("linked")).url!;
  expect((await app("same")).url).toBe(mainUrl);
  expect(mainUrl).not.toBe(linkedUrl);
  expect(await (await fetch(mainUrl)).text()).toBe(root);
  expect(await (await fetch(linkedUrl)).text()).toBe(linked);
  expect((await widgets.details(call("main")))?.logs).toContain(`Launch ${root}`);
  expect(await widgets.stop(call("same"))).toBe(true);
  expect((await app("main")).status).toBe("stopped");
  expect((await app("linked")).status).toBe("ready");
  await expect(fetch(mainUrl)).rejects.toThrow();
});

it("rechecks live siblings before archiving and stops only the selected worktree after archive", async () => {
  await save();
  const target = { sessionId: "main" };
  expect(await widgets["can-stop-on-archive"](target)).toBe(false);
  await Promise.all([widgets.start(call("main")), widgets.start(call("linked"))]);
  const app = async (id: string) => (await widgets.list({ sessionId: id })).widgets[0]!;
  await vi.waitFor(async () => {
    expect((await app("main")).status).toBe("ready");
    expect((await app("linked")).status).toBe("ready");
  }, { timeout: 5000 });
  const primaryUrl = (await app("main")).url!;
  const sibling = sessions.find(session => session.sessionId === "same")!;
  sessions = sessions.filter(session => session !== sibling);
  expect(await widgets["can-stop-on-archive"](target)).toBe(true);
  sessions.push(sibling);
  expect(await widgets["archive-and-stop"](target)).toEqual({ status: "unavailable" });
  expect(archive).not.toHaveBeenCalled();
  expect((await fetch(primaryUrl)).ok).toBe(true);

  sessions = sessions.filter(session => session !== sibling);
  archive.mockRejectedValueOnce(new Error("Could not archive"));
  expect(await widgets["archive-and-stop"](target)).toEqual({ status: "archiveFailed" });
  expect((await fetch(primaryUrl)).ok).toBe(true);
  archive.mockImplementationOnce(async () => { expect((await fetch(primaryUrl)).ok).toBe(true); });
  expect(await widgets["archive-and-stop"](target)).toEqual({ status: "archived", stopped: true });
  expect(archive).toHaveBeenLastCalledWith(["main"], expect.any(Function));
  await expect(fetch(primaryUrl)).rejects.toThrow();
  expect((await app("linked")).status).toBe("ready");
});

it("does not reuse a foreign listener and shows a retryable failure", async () => {
  const server = createServer();
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Expected a TCP port");
  try {
    await save(address.port);
    expect(await widgets.start(call("main"))).toBe(true);
    await vi.waitFor(async () => {
      expect((await widgets.list({ sessionId: "main" })).widgets[0]).toMatchObject({ status: "failed", error: `Port ${address.port} is already in use.`, url: null });
    });
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
  expect(await widgets.start(call("main"))).toBe(true);
  await vi.waitFor(async () => expect((await widgets.list({ sessionId: "main" })).widgets[0]?.status).toBe("ready"), { timeout: 5000 });
});

it("refuses a launch directory escaping the worktree", async () => {
  await save("auto", "..");
  expect(await widgets.start(call("main"))).toBe(true);
  await vi.waitFor(async () => {
    expect((await widgets.list({ sessionId: "main" })).widgets[0]).toMatchObject({ status: "failed", url: null, error: expect.stringMatching(/inside the worktree/) });
  });
});
