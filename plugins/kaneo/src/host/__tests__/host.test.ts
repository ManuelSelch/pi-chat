import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createKaneoHost } from "../host.js";

let root: string;
let requests: { path: string; init?: RequestInit }[];
let overrides: Map<string, unknown>;
const task = (id = "t1", status = "todo") => ({ id, title: "Task", number: 42, status, projectId: "p", assigneeName: null, description: "Body" });
const column = (slug = "todo", tasks = [task()], isFinal = false) => ({ id: slug, slug, name: slug, isFinal, tasks });
const board = (columns = [column()], plannedTasks: ReturnType<typeof task>[] = [], page = 1, totalPages = 1, relatedPage = 1, relatedTotalPages = 1) => ({ data: { columns, plannedTasks, archivedTasks: [task("archived", "archived")] }, pagination: { page, totalPages, relatedPage, relatedTotalPages } });
const routes = (): Record<string, unknown> => ({
  "/api/workspace": [{ id: "w", name: "Workspace" }],
  "/api/project?workspaceId=w": [{ id: "p", name: "Project" }],
  "/api/project/p": { id: "p", name: "Project", workspaceId: "w", slug: "PIC" },
  "/api/task/tasks/p?page=1&limit=100&relatedPage=1": board(),
  "/api/task/t1": task(),
  "/api/task-relation/project/p": [],
  "/api/activity/t1": [{ id: "a", type: "comment", userId: "u", content: "Hi", externalUserName: null }, { id: "b", type: "status_changed", userId: "u", content: "Ignored" }],
  "/api/workspace/w/members": [{ id: "u", name: "User" }],
});
function host(path = root, extra = {}) {
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname + url.search;
    requests.push({ path, init });
    const value = overrides.has(path) ? overrides.get(path) : routes()[path];
    if (value instanceof Response) return value;
    if (value instanceof Error) throw value;
    return Response.json(value ?? { missing: path });
  };
  return createKaneoHost({ getSession: async () => ({ projectPath: path }) }, { apiUrl: "https://kaneo.example/", apiKey: "secret", storageFile: join(root, "state.json"), fetch: fetcher, ...extra });
}
async function mapped() {
  const h = host();
  expect((await h["save-mapping"]({ sessionId: "s", workspaceId: "w", projectId: "p" })).ok).toBe(true);
  return h;
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "kaneo-host-"));
  execFileSync("git", ["init", "-q", root]);
  requests = []; overrides = new Map();
});
afterEach(async () => {
  vi.restoreAllMocks();
  await rm(root, { recursive: true, force: true });
});

it("keeps a task link across sessions and restarts without changing Kaneo status", async () => {
  const h = await mapped();
  execFileSync("git", ["-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-qm", "init"]);
  const linked = join(root, "first");
  const second = join(root, "second");
  execFileSync("git", ["-C", root, "worktree", "add", "-qb", "first", linked]);
  execFileSync("git", ["-C", root, "worktree", "add", "-qb", "second", second]);
  const scope = { sessionId: "s", projectId: "p", taskId: "t1" };
  expect(await h["worktree-link"](scope)).toEqual({ ok: true, value: null });
  expect(await h["save-worktree-link"]({ ...scope, checkout: { projectPath: root, branch: "first" } })).toMatchObject({ ok: false, error: { code: "not-worktree" } });
  expect(await h["save-worktree-link"]({ ...scope, checkout: { projectPath: linked, branch: "first" } })).toMatchObject({ ok: true, value: { branch: "first" } });
  expect(await h["save-worktree-link"]({ ...scope, checkout: { projectPath: second, branch: "second" } })).toMatchObject({ ok: false, error: { code: "already-linked" } });
  expect(await host(linked)["worktree-link"]({ ...scope, sessionId: "other-session" })).toMatchObject({ ok: true, value: { branch: "first" } });
  expect(requests.every(entry => !entry.init?.method || entry.init.method === "GET")).toBe(true);
  execFileSync("git", ["-C", root, "worktree", "remove", linked]);
  expect(await h["worktree-link"](scope)).toEqual({ ok: true, value: null });
  expect(await h["save-worktree-link"]({ ...scope, checkout: { projectPath: second, branch: "second" } })).toMatchObject({ ok: true, value: { branch: "second" } });
});

describe("repository mapping", () => {
  it("starts unmapped, validates and persists only IDs across linked worktrees and restart", async () => {
    expect(await host().context({ sessionId: "s" })).toMatchObject({ ok: true, value: { mapping: null } });
    execFileSync("git", ["-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "--allow-empty", "-qm", "init"]);
    const linked = join(root, "linked");
    execFileSync("git", ["-C", root, "worktree", "add", "-qb", "linked", linked]);
    await mapped();

    expect(await host(linked).context({ sessionId: "s" })).toMatchObject({ ok: true, value: { mapping: { projectName: "Project" } } });
    const storage = await readFile(join(root, "state.json"), "utf8");
    expect(Object.values(JSON.parse(storage))).toEqual([{ workspaceId: "w", projectId: "p" }]);
    expect(storage).not.toContain("secret");
    const other = join(root, "other"); execFileSync("git", ["init", "-q", other]);
    expect(await host(other).context({ sessionId: "s" })).toMatchObject({ ok: true, value: { mapping: null } });
    expect(await host(root, { apiUrl: "https://other.example" }).context({ sessionId: "s" })).toMatchObject({ ok: true, value: { mapping: null } });
  });
  it("rejects workspace/project mismatch without overwriting existing mapping, then retries", async () => {
    const h = await mapped();
    overrides.set("/api/project/p", { id: "p", name: "Project", workspaceId: "elsewhere", slug: "PIC" });
    expect(await h["save-mapping"]({ sessionId: "s", workspaceId: "w", projectId: "p" })).toMatchObject({ ok: false, error: { code: "invalid-selection" } });
    overrides.clear();
    expect((await h.tasks({ sessionId: "s" })).ok).toBe(true);
  });
  it("never lets a delayed older save replace a newer mapping across refresh and restart", async () => {
    let release!: () => void;
    let entered!: () => void;
    const held = new Promise<void>(resolve => { release = resolve; });
    const pending = new Promise<void>(resolve => { entered = resolve; });
    let first = true;
    const fetcher: typeof fetch = async input => {
      const url = new URL(String(input));
      const path = url.pathname + url.search;
      if (path === "/api/project/p" && first) { first = false; entered(); await held; }
      if (path === "/api/project?workspaceId=w") return Response.json([{ id: "p", name: "Project" }, { id: "q", name: "New project" }]);
      if (path === "/api/project/q") return Response.json({ id: "q", name: "New project", workspaceId: "w", slug: "NEW" });
      return Response.json(routes()[path]);
    };
    const h = host(root, { fetch: fetcher });
    const older = h["save-mapping"]({ sessionId: "first-session", workspaceId: "w", projectId: "p" });
    await pending;

    const newer = await h["save-mapping"]({ sessionId: "second-session", workspaceId: "w", projectId: "q" });
    expect(newer).toMatchObject({ ok: true, value: { projectId: "q" } });
    release();
    expect(await older).toMatchObject({ ok: false, error: { code: "save-superseded" } });

    expect(await h.context({ sessionId: "s" })).toMatchObject({ ok: true, value: { mapping: { projectId: "q" } } });
    expect(await host(root, { fetch: fetcher }).context({ sessionId: "s" })).toMatchObject({ ok: true, value: { mapping: { projectId: "q" } } });
  });
  it("classifies a non-git folder", async () => {
    const nonGit = await mkdtemp(join(tmpdir(), "kaneo-nongit-"));
    try { expect(await host(nonGit).context({ sessionId: "s" })).toMatchObject({ ok: false, error: { code: "not-git" } }); }
    finally { await rm(nonGit, { recursive: true, force: true }); }
  });
});

describe("upstream request volume", () => {
  const boardPath = "/api/task/tasks/p?page=1&limit=100&relatedPage=1";
  const metadataPaths = ["/api/workspace", "/api/project?workspaceId=w", "/api/project/p"];
  const relationsPath = "/api/task-relation/project/p";

  it("loads a mapped project in five reads, then reuses results across sessions and detail opens", async () => {
    await mapped();
    const h = host();
    requests = [];

    expect((await h.context({ sessionId: "s" })).ok).toBe(true);
    expect((await h.tasks({ sessionId: "s" })).ok).toBe(true);
    expect(requests.map(r => r.path)).toEqual([...metadataPaths, boardPath, relationsPath]);

    requests = [];
    expect((await h.context({ sessionId: "another" })).ok).toBe(true);
    expect((await h.tasks({ sessionId: "another" })).ok).toBe(true);
    expect(requests).toEqual([]);

    expect((await h.detail({ sessionId: "another", taskId: "t1" })).ok).toBe(true);
    expect((await h.detail({ sessionId: "s", taskId: "t1" })).ok).toBe(true);
    expect(requests.map(r => r.path)).toEqual(["/api/task/t1", "/api/activity/t1", "/api/workspace/w/members", "/api/task/t1", "/api/activity/t1"]);
  });

  it("skips workspace members when comments already have author names", async () => {
    const h = await mapped();
    expect((await h.tasks({ sessionId: "s" })).ok).toBe(true);
    overrides.set("/api/activity/t1", [{ id: "a", type: "comment", userId: "u", externalUserName: "Imported", content: "Hi" }]);
    requests = [];

    expect(await h.detail({ sessionId: "s", taskId: "t1" })).toMatchObject({ ok: true, value: { comments: [{ author: "Imported" }] } });
    expect(requests.map(r => r.path)).toEqual(["/api/task/t1", "/api/activity/t1"]);
  });

  it("reloads the board after cache expiry or explicit refresh", async () => {
    const h = await mapped();
    const now = vi.spyOn(Date, "now");
    expect((await h.tasks({ sessionId: "s" })).ok).toBe(true);
    overrides.set(boardPath, board([column("todo", [task("new")])]));
    requests = [];

    expect(await h.tasks({ sessionId: "s", fresh: true })).toMatchObject({ ok: true, value: { tasks: [{ id: "new" }] } });
    expect(requests.map(r => r.path)).toEqual([boardPath, relationsPath]);

    now.mockReturnValue(Date.now() + 16_000);
    overrides.set(boardPath, board());
    requests = [];
    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: true, value: { tasks: [{ id: "t1" }] } });
    expect(requests.map(r => r.path)).toEqual([boardPath, relationsPath]);
  });

  it("rechecks the board when the task status changed since the cached list", async () => {
    const h = await mapped();
    expect((await h.tasks({ sessionId: "s" })).ok).toBe(true);
    overrides.set("/api/task/t1", task("t1", "done"));
    overrides.set(boardPath, board([column("done", [task("t1", "done")], true)]));
    requests = [];

    expect(await h.detail({ sessionId: "s", taskId: "t1" })).toMatchObject({ ok: true, value: { status: "Done" } });
    expect(requests.map(r => r.path)).toEqual(["/api/task/t1", boardPath, relationsPath, "/api/activity/t1", "/api/workspace/w/members"]);
  });
});

describe("task status writes", () => {
  const boardPath = "/api/task/tasks/p?page=1&limit=100&relatedPage=1";
  const update = { sessionId: "s", projectId: "p", taskId: "t1", from: "todo", to: "shipped" };

  beforeEach(() => {
    overrides.set(boardPath, board([column(), column("shipped", [], true)]));
  });

  it("writes only the requested status, recognizes custom final columns, and refreshes the cached board", async () => {
    const h = await mapped();
    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: true, value: { statuses: expect.arrayContaining([{ statusId: "shipped", name: "shipped", status: "Done" }]) } });
    overrides.set("/api/task/status/t1", { id: "t1", projectId: "p", status: "shipped" });
    requests = [];

    expect(await h["change-status"](update)).toEqual({ ok: true, value: { status: "Done", statusId: "shipped" } });
    expect(requests.map(r => r.path)).toEqual(["/api/task/t1", "/api/task/status/t1"]);
    expect(requests[1]?.init).toMatchObject({
      method: "PUT", redirect: "error", body: '{"status":"shipped"}',
      headers: { Authorization: "Bearer secret", "Content-Type": "application/json" },
    });

    overrides.set(boardPath, board([column("todo", []), column("shipped", [task("t1", "shipped")], true)]));
    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: true, value: { tasks: [{ id: "t1", status: "Done", statusId: "shipped" }] } });
  });

  it("does not write with a stale status, unavailable destination or foreign task/project", async () => {
    const h = await mapped();
    expect(await h["change-status"]({ ...update, projectId: "elsewhere" })).toMatchObject({ ok: false, error: { code: "project-changed" } });
    expect(await h["change-status"]({ ...update, to: "archived" })).toMatchObject({ ok: false, error: { code: "invalid-status" } });
    expect(await h["change-status"]({ ...update, from: "in-progress" })).toMatchObject({ ok: false, error: { code: "status-changed" } });
    overrides.set("/api/task/t1", { ...task(), projectId: "elsewhere" });
    expect(await h["change-status"](update)).toMatchObject({ ok: false, error: { code: "task-outside-project" } });
    expect(requests.some(r => r.init?.method === "PUT")).toBe(false);
  });
});

describe("board and detail reads", () => {
  it("normalizes /api and never follows redirects or sends non-GET requests", async () => {
    const h = await mapped(); await h.tasks({ sessionId: "s" }); await h.detail({ sessionId: "s", taskId: "t1" });
    expect(requests.length).toBeGreaterThan(5);
    for (const { path, init } of requests) {
      expect(path.startsWith("/api/")).toBe(true);
      expect(init).toMatchObject({ method: "GET", redirect: "error", headers: { Authorization: "Bearer secret" } });
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });
  it.each(["file:///etc/passwd", "https://user:pass@example.com", "https://example.com?token=secret", "ftp://example.com", "https://example.com/#fragment"])("rejects unsafe configuration %s without fetch", async apiUrl => {
    expect(await host(root, { apiUrl }).workspaces()).toMatchObject({ ok: false, error: { code: "invalid-config" } });
    expect(requests).toEqual([]);
  });
  it("sanitizes upstream/network errors and preserves mapping through retry", async () => {
    const h = await mapped();
    const path = "/api/task/tasks/p?page=1&limit=100&relatedPage=1";
    overrides.set(path, new Response("secret upstream body", { status: 401 }));
    expect(await h.tasks({ sessionId: "s" })).toEqual({ ok: false, error: { code: "http-401", message: "Kaneo access failed (401). Check the server API key and project permissions, then Retry." } });
    overrides.set(path, new Error("secret"));
    expect(JSON.stringify(await h.tasks({ sessionId: "s" }))).not.toContain("secret");
    overrides.clear(); expect((await h.tasks({ sessionId: "s" })).ok).toBe(true);
  });
  it("exhausts task/related pages, deduplicates, includes done and planned tasks, but excludes archived tasks", async () => {
    const h = await mapped();
    overrides.set("/api/task/tasks/p?page=1&limit=100&relatedPage=1", board([column(), column("done", [task("done", "done")], true)], [], 1, 2, 1, 2));
    overrides.set("/api/task/tasks/p?page=1&limit=100&relatedPage=2", board([column("in-progress", [task("t2", "in-progress")])], [], 1, 2, 2, 2));
    overrides.set("/api/task/tasks/p?page=2&limit=100&relatedPage=1", board([column()], [task("t3", "planned")], 2, 2));
    overrides.set("/api/task-relation/project/p", [
      { sourceTaskId: "t1", targetTaskId: "done", relationType: "subtask" },
      { sourceTaskId: "t1", targetTaskId: "t2", relationType: "blocks" },
      { sourceTaskId: "archived", targetTaskId: "t3", relationType: "subtask" },
    ]);

    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: true, value: { tasks: [
      { id: "t1", ticketId: "PIC-42", status: "Todo", parentId: null },
      { id: "done", status: "Done", parentId: "t1" },
      { id: "t2", status: "In progress", parentId: null },
      { id: "t3", status: "Backlog", parentId: null },
    ] } });
  });
  it("keeps all tasks reachable when upstream subtask links contain a cycle or multiple parents", async () => {
    const h = await mapped();
    overrides.set("/api/task/tasks/p?page=1&limit=100&relatedPage=1", board([column("todo", [task("a"), task("b"), task("c")])]));
    overrides.set("/api/task-relation/project/p", [
      { sourceTaskId: "c", targetTaskId: "a", relationType: "subtask" },
      { sourceTaskId: "a", targetTaskId: "b", relationType: "subtask" },
      { sourceTaskId: "b", targetTaskId: "c", relationType: "subtask" },
      { sourceTaskId: "a", targetTaskId: "c", relationType: "subtask" },
    ]);

    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: true, value: { tasks: [
      { id: "a", parentId: null }, { id: "b", parentId: "a" }, { id: "c", parentId: "a" },
    ] } });
  });

  it("maps current official to-do, in-review and explicit backlog slugs", async () => {
    const h = await mapped();
    overrides.set("/api/task/tasks/p?page=1&limit=100&relatedPage=1", board([column("to-do", [task("one", "to-do")]), column("in-review", [task("two", "in-review")]), column("backlog", [task("three", "backlog")])]));
    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: true, value: { tasks: [{ status: "Todo" }, { status: "In review" }, { status: "Backlog" }] } });
  });
  it("rejects malformed or repeated pagination instead of returning partial success", async () => {
    const h = await mapped();
    overrides.set("/api/task/tasks/p?page=1&limit=100&relatedPage=1", board([], [], 2));
    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: false, error: { code: "incompatible-api" } });
  });
  it("rejects unknown nonfinal status instead of dropping tasks", async () => {
    const h = await mapped();
    overrides.set("/api/task/tasks/p?page=1&limit=100&relatedPage=1", board([column("custom", [task("custom", "custom")])]));
    expect(await h.tasks({ sessionId: "s" })).toMatchObject({ ok: false, error: { code: "incompatible-api" } });
  });
  it("loads full versioned description and resolves only comment authors", async () => {
    const h = await mapped();
    overrides.set("/api/task/t1", { ...task(), description: null, descriptionDeferred: true });
    overrides.set("/api/task/t1/description?offset=0", { content: "First", version: "7", nextOffset: 5 });
    overrides.set("/api/task/t1/description?offset=5&version=7", { content: " second", version: "7", nextOffset: null });
    expect(await h.detail({ sessionId: "s", taskId: "t1" })).toMatchObject({ ok: true, value: { description: "First second", comments: [{ id: "a", author: "User", content: "Hi" }] } });
  });
  it("rejects changed description versions and nonadvancing offsets", async () => {
    const h = await mapped();
    overrides.set("/api/task/t1", { ...task(), description: null, descriptionDeferred: true });
    overrides.set("/api/task/t1/description?offset=0", { content: "First", version: "7", nextOffset: 5 });
    overrides.set("/api/task/t1/description?offset=5&version=7", { content: "Changed", version: "8", nextOffset: null });
    expect(await h.detail({ sessionId: "s", taskId: "t1" })).toMatchObject({ ok: false, error: { code: "description-changed" } });
    overrides.set("/api/task/t1/description?offset=0", { content: "", version: "7", nextOffset: 0 });
    expect(await h.detail({ sessionId: "s", taskId: "t1" })).toMatchObject({ ok: false, error: { code: "incompatible-api" } });
  });
  it("rejects foreign detail before activity/member/description reads", async () => {
    const h = await mapped(); requests = [];
    overrides.set("/api/task/t1", { ...task(), projectId: "foreign", descriptionDeferred: true });
    expect(await h.detail({ sessionId: "s", taskId: "t1" })).toMatchObject({ ok: false, error: { code: "task-outside-project" } });
    expect(requests.some(r => /activity|members|description/.test(r.path))).toBe(false);
  });
});
