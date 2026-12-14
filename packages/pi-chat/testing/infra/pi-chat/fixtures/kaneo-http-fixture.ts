import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export type FixtureProject = "Pi Chat" | "StudioPilot";
const projectId = (name: FixtureProject) => name === "Pi Chat" ? "pi-chat" : "studio-pilot";
const timestamp = "2026-01-01T00:00:00.000Z";
// Required fields follow https://cloud.kaneo.app/api/openapi, not the host adapter's projection.
const workspace = { id: "personal", name: "Personal", slug: "personal", role: "owner", description: null, logo: null, createdAt: timestamp };
const projects = [
  { id: "pi-chat", name: "Pi Chat", slug: "PIC" },
  { id: "studio-pilot", name: "StudioPilot", slug: "STU" },
].map((project, position) => ({ ...project, workspaceId: workspace.id, description: "", icon: null, createdAt: timestamp, backgroundVersion: null, isPublic: false, archivedAt: null, position, lastTaskNumber: project.id === "pi-chat" ? 48 : 18, includeSubtasks: false }));
const description = "Browse project tasks beside the conversation.\n\n## Acceptance criteria\n- One project mapping per repository, including all worktrees.\n- Show Todo, In progress, In review and Backlog.";
const sampleTasks = [
  ["pic-42", "pi-chat", 42, "Bring Kaneo into the workspace", "in-progress", description],
  ["pic-44", "pi-chat", 44, "Search across conversations", "todo", ""],
  ["pic-45", "pi-chat", 45, "Keyboard shortcuts for panels", "todo", ""],
  ["pic-39", "pi-chat", 39, "Open source links in Files", "in-review", ""],
  ["pic-47", "pi-chat", 47, "Task creation from a conversation", "backlog", ""],
  ["pic-48", "pi-chat", 48, "Saved task filters", "backlog", ""],
  ["stu-18", "studio-pilot", 18, "Collect prepared material", "in-progress", ""],
].map(([id, projectId, number, title, status, description]) => ({ id, projectId, number, title, status, description, userId: "manuel", assigneeId: "manuel", assigneeName: "Manuel", priority: "medium", startDate: null, dueDate: null, recurrence: null, position: number, createdAt: timestamp, assigneeImage: null, isSubtask: false, subtaskCounts: { completed: 0, total: 0 }, labels: [], externalLinks: [] }));

const boardColumns = [["todo", "Todo"], ["in-progress", "In progress"], ["in-review", "In review"], ["backlog", "Backlog"], ["done", "Done"]] as const;

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}
interface Gate { claimed: boolean; entered: ReturnType<typeof deferred>; release: ReturnType<typeof deferred>; settled: ReturnType<typeof deferred> }

/** Real HTTP boundary, owned by the root harness rather than any backend instance. */
export class KaneoHttpFixture {
  readonly apiKey = "kaneo-test-only-secret-do-not-send-to-browser";
  readonly requests: { method: string; path: string; authorization: string | undefined }[] = [];
  private server?: Server;
  private origin?: string;
  readonly statusWrites: { id: string; status: string }[] = [];
  private readonly tasks = sampleTasks.map(task => ({ ...task }));
  private subtasksEnabled = false;
  private failure?: 401 | 503;
  private statusFailure = false;
  private readonly empty = new Set<string>();
  private readonly gates = new Map<string, Gate>();
  get apiUrl(): string { return `${this.origin ?? "http://127.0.0.1:1"}/api`; }
  get started(): boolean { return this.server !== undefined; }

  async start(): Promise<void> {
    if (this.server) return;
    const server = createServer((request, response) => {
      void this.respond(request, response).catch(error => {
        response.destroy(error instanceof Error ? error : new Error(String(error)));
      });
    });
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", () => { server.off("error", reject); resolve(); });
    });
    this.server = server;
    this.origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }

  holdNextTasks(project: FixtureProject): void {
    const id = projectId(project);
    assert(!this.gates.has(id), "Tasks request already gated");
    this.gates.set(id, { claimed: false, entered: deferred(), release: deferred(), settled: deferred() });
  }
  hasPendingTasks(project: FixtureProject): boolean { return this.gates.get(projectId(project))?.claimed ?? false; }
  pendingTasks(project: FixtureProject): Promise<void> {
    const gate = this.gates.get(projectId(project));
    assert(gate, "No tasks gate installed");
    return gate.entered.promise;
  }
  async releaseTasks(project: FixtureProject): Promise<void> {
    const id = projectId(project);
    const gate = this.gates.get(id);
    assert(gate, "No tasks gate installed");
    await gate.entered.promise;
    gate.release.resolve();
    await gate.settled.promise;
    this.gates.delete(id);
  }
  failNextRead(status: 401 | 503): void { this.failure = status; }
  emptyProject(project: FixtureProject): void { this.empty.add(projectId(project)); }
  restore(): void { this.failure = undefined; this.empty.clear(); }

  enableSubtasks(): void {
    this.subtasksEnabled = true;
    const template = sampleTasks.find(task => task.id === "pic-44")!;
    this.tasks.push({ ...template, id: "pic-49", number: 49, position: 49, title: "Check compact task rows and make sure long titles wrap when the sidebar is narrow", description: "Verify the task panel layout.", status: "done", isSubtask: true });
  }
  failNextStatusChange(): void { this.statusFailure = true; }

  private async respond(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { method = "", url: path = "", headers: { authorization } } = request;
    this.requests.push({ method, path, authorization });
    const send = (status: number, value: unknown) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
    if (authorization !== `Bearer ${this.apiKey}`) { send(401, { message: "Unauthorized" }); return; }
    const url = new URL(path, "http://fixture.invalid");
    const segments = url.pathname.split("/").filter(Boolean);
    if (method === "PUT" && segments[0] === "api" && segments[1] === "task" && segments[2] === "status" && segments.length === 4) {
      const task = this.tasks.find(task => task.id === segments[3]);
      if (!task) { send(404, { message: "Task not found" }); return; }
      let body = "";
      for await (const chunk of request) body += String(chunk);
      const { status } = JSON.parse(body);
      if (!boardColumns.some(([slug]) => slug === status) && status !== "planned") { send(400, { message: "Invalid status" }); return; }
      this.statusWrites.push({ id: String(task.id), status });
      if (this.statusFailure) { this.statusFailure = false; send(503, { message: "Service unavailable" }); return; }
      task.status = status;
      send(200, { id: task.id, projectId: task.projectId, status: task.status }); return;
    }
    if (method !== "GET") { send(405, { message: "Unsupported method" }); return; }
    if (this.failure) { const status = this.failure; this.failure = undefined; send(status, { message: status === 401 ? "Unauthorized" : "Service unavailable" }); return; }
    if (url.pathname === "/api/workspace") { send(200, [workspace]); return; }
    if (url.pathname === "/api/project") { send(200, projects.filter(project => project.workspaceId === url.searchParams.get("workspaceId")).map(project => ({ ...project, statistics: { completionPercentage: 0, totalTasks: this.empty.has(project.id) ? 0 : this.tasks.filter(task => task.projectId === project.id).length, dueDate: null }, archivedTasks: [], plannedTasks: [], columns: [] }))); return; }
    if (segments[1] === "project" && segments.length === 3) {
      const project = projects.find(project => project.id === segments[2]);
      send(project ? 200 : 404, project ?? { message: "Project not found" }); return;
    }
    if (segments[1] === "workspace" && segments[3] === "members") {
      send(200, [{ id: "manuel", name: "Manuel", userId: "manuel", workspaceId: "personal", role: "owner", email: "manuel@example.invalid", image: null, createdAt: timestamp, updatedAt: timestamp }]); return;
    }
    if (segments[1] === "task-relation" && segments[2] === "project") {
      const project = projects.find(project => project.id === segments[3]);
      if (!project) { send(404, { message: "Project not found" }); return; }
      send(200, this.subtasksEnabled && project.id === "pi-chat" ? [
        { id: "relation-44", sourceTaskId: "pic-42", targetTaskId: "pic-44", relationType: "subtask", createdAt: timestamp },
        { id: "relation-49", sourceTaskId: "pic-42", targetTaskId: "pic-49", relationType: "subtask", createdAt: timestamp },
      ] : []); return;
    }
    if (segments[1] === "task" && segments[2] === "tasks") {
      const id = segments[3]!;
      const project = projects.find(project => project.id === id);
      if (!project) { send(404, { message: "Project not found" }); return; }
      const gate = this.gates.get(id);
      if (gate && !gate.claimed) {
        gate.claimed = true;
        gate.entered.resolve();
        // A cancelled browser RPC does not count as a settled upstream response.
        response.once("finish", gate.settled.resolve);
        response.once("close", gate.settled.resolve);
        await gate.release.promise;
      }
      const selected = this.empty.has(id) ? [] : this.tasks.filter(task => task.projectId === id);
      const columns = boardColumns.map(([slug, name], index) => ({ id: slug, slug, name, icon: null, isFinal: slug === "done", position: index, tasks: selected.filter(task => task.status === slug) }));
      send(200, { data: { ...project, columns, plannedTasks: selected.filter(task => task.status === "planned"), archivedTasks: [] }, pagination: { total: selected.length, page: 1, pageSize: 100, totalPages: 1, relatedPage: 1, relatedPageSize: 100, relatedTotalPages: 1 } }); return;
    }
    if (segments[1] === "task" && segments.length === 3) {
      const task = this.tasks.find(task => task.id === segments[2]);
      send(task ? 200 : 404, task ? { ...task, workspaceId: "personal", columnId: task.status, customFields: [], parentSubtaskCounts: [] } : { message: "Task not found" }); return;
    }
    if (segments[1] === "activity" && segments.length === 3) {
      send(200, segments[2] === "pic-42" ? [{ id: "comment-42", taskId: "pic-42", type: "comment", userId: "manuel", content: "Keep it compact. Backlog can stay collapsed until I need it.", externalUserName: null, externalUserAvatar: null, externalSource: null, externalUrl: null, eventData: null, createdAt: timestamp, updatedAt: timestamp }] : []); return;
    }
    send(404, { message: `Unhandled fixture endpoint: ${url.pathname}` });
  }

  async dispose(): Promise<void> {
    for (const gate of this.gates.values()) gate.release.resolve();
    const server = this.server;
    this.server = undefined;
    if (!server) return;
    await new Promise<void>((resolve, reject) => { server.close(error => error ? reject(error) : resolve()); server.closeAllConnections(); });
  }
}
