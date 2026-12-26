import { expect, it } from "vitest";
import { hasSavedSession, historyRows, inboxRows, reconcileLater, type LaterEntry } from "../utils/inbox-model.js";
import { loadLater, saveLater, laterStorageKey } from "../lib/later-storage.js";
import type { ProjectCatalogue, Tab } from "../../../../types/view-types.js";

const catalogue: ProjectCatalogue = { projects: [{ path: "/p", displayPath: "/p", name: "Project", exists: true, modified: 10, sessionCount: 2, worktree: { primary: true, branch: "main", detached: false }, sessions: [
  { path: "/a", id: "a", title: "Saved A", nameSource: "manual", modified: 10, created: 1, messageCount: 1 },
  { path: "/b", id: "b", title: "Saved B", nameSource: "manual", modified: 5, created: 1, messageCount: 1 },
] }] };
const tab: Tab = { sessionId: "runtime", sessionPath: "/a", projectPath: "/p", projectName: "Project", title: "Open A", status: "idle" };

it("provides a Home subtitle only when the checkout has another conversation, including Later", () => {
  const linked = { projects: catalogue.projects.map(project => ({
    ...project, worktree: { primary: false, branch: "feat/worktree", detached: false },
  })) };
  expect(inboxRows([tab], linked, new Set(["/b"]))[0]).toMatchObject({
    worktreeLabel: "feat/worktree", checkoutSessionTitle: "Open A",
  });
  expect(historyRows(linked, [tab]).find(row => row.path === "/b")).toMatchObject({
    worktreeLabel: "feat/worktree", checkoutSessionTitle: "Saved B",
  });
  const only = { projects: linked.projects.map(project => ({ ...project, sessions: project.sessions.slice(0, 1) })) };
  expect(inboxRows([tab], only, new Set())[0]?.checkoutSessionTitle).toBeUndefined();
  expect(inboxRows([tab], catalogue, new Set(["/b"]))[0]).toMatchObject({ checkoutSessionTitle: "Open A" });
  expect(inboxRows([tab], catalogue, new Set(["/b"]))[0]?.worktreeLabel).toBeUndefined();
});

it("does not join a live runtime to a differently cased history path", () => {
  const rows = inboxRows([{ ...tab, sessionPath: "/A" }], catalogue, new Set());

  expect(rows).toHaveLength(3);
  expect(rows.find(row => row.sessionId === "runtime")).toMatchObject({ path: undefined, status: "idle" });
  expect(rows.find(row => row.path === "/a")).toMatchObject({ title: "Saved A", modified: 10 });
  expect(hasSavedSession(catalogue, "/A")).toBe(false);
  expect(hasSavedSession(catalogue, "/a")).toBe(true);
});

it("keeps case-distinct saved conversations separate and joins only the exact live path", () => {
  const history = { projects: catalogue.projects.map(project => ({
    ...project, sessions: [...project.sessions, { ...project.sessions[0]!, path: "/A", id: "upper", title: "Upper A", modified: 20 }],
  })) };

  const rows = inboxRows([tab], history, new Set());

  expect(rows).toHaveLength(3);
  expect(rows.find(row => row.sessionId === "runtime")).toMatchObject({ path: "/a", title: "Open A", modified: 10 });
  expect(rows.find(row => row.path === "/A")).toMatchObject({ title: "Upper A", modified: 20 });
});

it("does not apply archive or Later membership to a case-distinct runtime", () => {
  const archived = { projects: catalogue.projects.map(project => ({
    ...project, sessions: project.sessions.map(session => ({ ...session, archivedAt: 20 })),
  })) };
  const upper = { ...tab, sessionPath: "/A" };

  expect(inboxRows([upper], archived, new Set())).toMatchObject([{ sessionId: "runtime", path: undefined }]);
  expect(inboxRows([upper], catalogue, new Set(["/a"])).map(row => row.key)).toEqual(["runtime", "/b"]);
});

it("reconciles Later only against exact history, open and closing paths", () => {
  const parked: LaterEntry[] = [{ path: "/a", phase: "parked" }];
  const parking: LaterEntry[] = [{ path: "/a", phase: "parking" }];

  expect(reconcileLater(parked, [{ ...tab, sessionPath: "/A" }], catalogue)).toEqual(parked);
  expect(reconcileLater([{ path: "/A", phase: "parked" }], [], catalogue)).toEqual([]);
  expect(reconcileLater(parking, [tab], catalogue, new Set(["/A"]))).toEqual([]);
});

it("uses real runtime status and catalogue context, without marking completed responses unread", () => {
  expect(inboxRows([tab], catalogue, new Set())[0]).toMatchObject({ title: "Open A", status: "idle", project: "Project", branch: "main", modified: 10 });
});

it.each(["idle", "blocked", "running"] as const)("uses repository context rather than the checkout name for %s live rows", status => {
  const linked = { projects: catalogue.projects.map(project => ({
    ...project, name: "checkout-folder", repositoryName: "my-project",
    worktree: { primary: false, detached: false, branch: "feature/setup" },
  })) };

  const rows = inboxRows([{ ...tab, projectName: "checkout-folder", status }], linked, new Set());

  expect(rows.find(row => row.sessionId === "runtime")).toMatchObject({
    project: "my-project", primaryLabel: "feature/setup", secondaryLabel: "Open A", status,
  });
});

it("uses repository context for unloaded Ready and Later history", () => {
  const linked = { projects: catalogue.projects.map(project => ({
    ...project, name: "checkout-folder", repositoryName: "my-project",
    worktree: { primary: false, detached: false, branch: "feature/setup" },
  })) };

  expect(historyRows(linked)).toMatchObject([
    { project: "my-project", primaryLabel: "feature/setup", secondaryLabel: "Saved A" },
    { project: "my-project", primaryLabel: "feature/setup", secondaryLabel: "Saved B" },
  ]);
  expect(inboxRows([], linked, new Set(["/b"]))).toMatchObject([{ path: "/a", project: "my-project" }]);
});

it("keeps catalogue names for ordinary projects and runtime names before discovery", () => {
  expect(inboxRows([{ ...tab, projectName: "Runtime name" }], catalogue, new Set())[0]).toMatchObject({ project: "Project" });
  expect(inboxRows([tab], { projects: [] }, new Set())[0]).toMatchObject({ project: "Project" });
  const quickChats = { projects: catalogue.projects.map(project => ({ ...project, name: "Quick Chats", worktree: undefined })) };
  expect(historyRows(quickChats)[0]).toMatchObject({ project: "Quick Chats" });
});

it("shows every unarchived saved conversation after restart without reopening runtimes", () => {
  expect(inboxRows([], catalogue, new Set())).toMatchObject([
    { path: "/a", status: "idle", title: "Saved A" },
    { path: "/b", status: "idle", title: "Saved B" },
  ]);
});

it("puts unsaved conversations first, then sorts live and unloaded history by recency", () => {
  const olderLive = { ...tab, sessionPath: "/b" };
  const unsaved = { ...tab, sessionId: "unsaved", sessionPath: undefined };

  const rows = inboxRows([olderLive, unsaved], catalogue, new Set());

  expect(rows.map(row => row.key)).toEqual(["unsaved", "/a", "runtime"]);
});

it("hides an exact live match while it is being moved out of Ready", () => {
  const other = { ...tab, sessionId: "other", sessionPath: "/A" };

  const rows = inboxRows([tab, other], catalogue, new Set(["/a"]));

  expect(rows.map(row => row.key)).toEqual(["other", "/b"]);
});

it("deduplicates history against live status and excludes parked and archived history", () => {
  const archived = { ...catalogue, projects: catalogue.projects.map(project => ({ ...project, sessions: [...project.sessions, { ...project.sessions[0]!, path: "/archived", archivedAt: 20 }] })) };
  const unsaved = { ...tab, sessionId: "unsaved", sessionPath: "/future", title: "Unsaved" };

  const rows = inboxRows([{ ...tab, status: "running" }, unsaved, { ...tab, sessionId: "archived", sessionPath: "/archived" }], archived, new Set(["/b"]));

  expect(rows).toHaveLength(2);
  expect(rows.find(row => row.path === "/a")).toMatchObject({ sessionId: "runtime", status: "running" });
  expect(rows.find(row => row.sessionId === "unsaved")).toMatchObject({ title: "Unsaved", path: undefined });
});

it.each(["idle", "blocked", "running"] as const)("promotes the linked-worktree branch for %s live rows without changing identity or title", status => {
  const linked = { projects: catalogue.projects.map(project => ({ ...project, worktree: { primary: false, detached: false, branch: "feat/worktree" } })) };

  const rows = inboxRows([{ ...tab, status }], linked, new Set());

  expect(rows.find(row => row.sessionId === "runtime")).toMatchObject({ primaryLabel: "feat/worktree", secondaryLabel: "Open A", title: "Open A", path: "/a", status });
});

it("retains distinct conversation subtitles for saved sessions sharing one worktree, including Later history", () => {
  const linked = { projects: catalogue.projects.map(project => ({ ...project, worktree: { primary: false, detached: false, branch: "feat/worktree" } })) };

  expect(historyRows(linked)).toMatchObject([
    { primaryLabel: "feat/worktree", secondaryLabel: "Saved A" },
    { primaryLabel: "feat/worktree", secondaryLabel: "Saved B" },
  ]);
  expect(inboxRows([], linked, new Set(["/b"]))).toMatchObject([{ path: "/a", primaryLabel: "feat/worktree", secondaryLabel: "Saved A" }]);
});

it.each(["idle", "blocked", "running"] as const)("hides the title of a single linked-worktree conversation (%s) while retaining identity", status => {
  const linked = { projects: catalogue.projects.map(project => ({ ...project, sessions: project.sessions.slice(0, 1), worktree: { primary: false, detached: false, branch: "feat/worktree" } })) };

  const rows = inboxRows([{ ...tab, status }], linked, new Set());

  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ title: "Open A", primaryLabel: "feat/worktree", path: "/a", status });
  expect(rows[0]?.secondaryLabel).toBeUndefined();
  expect(historyRows(linked)[0]?.secondaryLabel).toBeUndefined();
});

it("counts unsaved live siblings for Ready and Later labels, without counting archived history", () => {
  const linked = { projects: catalogue.projects.map(project => ({ ...project, sessions: project.sessions.map((session, index) => index ? { ...session, archivedAt: 20 } : session), worktree: { primary: false, detached: false, branch: "feat/worktree" } })) };
  const unsaved = { ...tab, sessionId: "new", sessionPath: "/future", title: "Unsaved" };

  expect(historyRows(linked)[0]?.secondaryLabel).toBeUndefined();
  expect(inboxRows([tab], linked, new Set())[0]?.secondaryLabel).toBeUndefined();
  expect(historyRows(linked, [unsaved])[0]?.secondaryLabel).toBe("Saved A");
  expect(inboxRows([unsaved], linked, new Set(["/a"]))[0]?.secondaryLabel).toBe("Unsaved");
  expect(inboxRows([tab, unsaved], linked, new Set()).map(row => row.secondaryLabel)).toEqual(expect.arrayContaining(["Open A", "Unsaved"]));
});

it("does not add a worktree subtitle when the only sibling runtime is archived", () => {
  const linked = { projects: catalogue.projects.map(project => ({
    ...project, sessions: project.sessions.map(session => session.path === "/b" ? { ...session, archivedAt: 20 } : session),
    worktree: { primary: false, detached: false, branch: "feat/worktree" },
  })) };
  const archived = { ...tab, sessionId: "archived", sessionPath: "/b" };

  const rows = inboxRows([tab, archived], linked, new Set());

  expect(rows).toMatchObject([{ sessionId: "runtime", primaryLabel: "feat/worktree" }]);
  expect(rows[0]?.secondaryLabel).toBeUndefined();
});

it("never exposes the untitled placeholder as a subtitle when live worktree sessions share a checkout", () => {
  const project = { ...catalogue.projects[0]!, repositoryName: "my-project", sessions: [], worktree: { primary: false, detached: false, branch: "feat/worktree" } };
  const unsaved = { ...tab, sessionPath: undefined, title: "New session" };

  const rows = inboxRows([unsaved, { ...unsaved, sessionId: "second" }], { projects: [project] }, new Set());

  expect(rows).toHaveLength(2);
  expect(rows.every(row => row.primaryLabel === "feat/worktree" && row.project === "my-project")).toBe(true);
  expect(rows.every(row => row.secondaryLabel === undefined)).toBe(true);
});

it("distinguishes multiple unsaved sessions and does not mix different worktree checkouts", () => {
  const project = { ...catalogue.projects[0]!, sessions: [], worktree: { primary: false, detached: false, branch: "feat/worktree" } };
  const linked = { projects: [project, { ...project, path: "/other" }] };
  const unsaved = { ...tab, sessionPath: undefined };

  expect(inboxRows([unsaved], linked, new Set())[0]?.secondaryLabel).toBeUndefined();
  expect(inboxRows([unsaved, { ...unsaved, sessionId: "second" }], linked, new Set()).every(row => row.secondaryLabel === "Open A")).toBe(true);
  expect(inboxRows([unsaved, { ...unsaved, sessionId: "other", projectPath: "/other" }], linked, new Set()).every(row => row.secondaryLabel === undefined)).toBe(true);
});

it.each([
  { primary: true, detached: false, branch: "main" },
  { primary: false, detached: false, branch: "" },
  { primary: false, detached: true },
  undefined,
])("keeps conversation titles primary without a named linked worktree (%j)", worktree => {
  const history = { projects: catalogue.projects.map(project => ({ ...project, worktree })) };

  const rows = inboxRows([tab], history, new Set());

  expect(rows[0]).toMatchObject({ primaryLabel: "Open A" });
  expect(rows[0]?.secondaryLabel).toBeUndefined();
  expect(rows[1]).toMatchObject({ primaryLabel: "Saved B" });
});

it("does not repeat a session title identical to the promoted branch", () => {
  const linked = { projects: catalogue.projects.map(project => ({ ...project, worktree: { primary: false, detached: false, branch: "feat/worktree" } })) };

  const row = inboxRows([{ ...tab, title: "feat/worktree" }], linked, new Set())[0];

  expect(row).toMatchObject({ primaryLabel: "feat/worktree" });
  expect(row?.secondaryLabel).toBeUndefined();
});

it("keeps only closed unarchived history in Later and resolves pending parking from inventory", () => {
  const entries: LaterEntry[] = [ { path: "/a", phase: "parked" }, { path: "/b", phase: "parking" }, { path: "/gone", phase: "parked" } ];
  expect(reconcileLater(entries, [tab], catalogue)).toEqual([{ path: "/b", phase: "parked" }]);
  expect(reconcileLater([{ path: "/a", phase: "parking" }], [tab], catalogue)).toEqual([]);
});

it("retains a pending parking intent while a reconnected runtime is still closing", () => {
  expect(reconcileLater([{ path: "/a", phase: "parking" }], [tab], catalogue, new Set(["/a"]))).toEqual([{ path: "/a", phase: "parking" }]);
});

it("never retains archived conversations", () => {
  const archived: ProjectCatalogue = { projects: catalogue.projects.map(p => ({ ...p, sessions: p.sessions.map(s => ({ ...s, archivedAt: 20 })) })) };
  expect(reconcileLater([{ path: "/b", phase: "parked" }], [], archived)).toEqual([]);
});

it("validates persisted membership and isolates normalized server endpoints", () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); } };
  saveLater("ws://localhost:80/ws", [{ path: "/a", phase: "parking" }], storage);
  expect(loadLater("ws://localhost/ws", storage)).toEqual([{ path: "/a", phase: "parking" }]);
  expect(loadLater("ws://other/ws", storage)).toEqual([]);
  values.set(laterStorageKey("ws://localhost/ws"), '[{"path":3,"phase":"parked"}]');
  expect(() => loadLater("ws://localhost/ws", storage)).toThrow(/Later/);
});

it("reports storage failures instead of pretending a session was durably parked", () => {
  expect(() => saveLater("ws://localhost/ws", [], { setItem: () => { throw new Error("denied"); } })).toThrow(/Later/);
});
