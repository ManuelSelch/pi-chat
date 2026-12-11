import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { KaneoGroup, KaneoMapping, KaneoResult, KaneoTask, KaneoTaskDetail } from "../contract.js";
import { boardSchema, createApi, namedSchema, projectSchema, taskSchema, type KaneoOptions } from "./api.js";
import { KaneoFailure, incompatible } from "./errors.js";
import { createReadCache } from "./read-cache.js";
import { createStorage, repositoryIdentity, type SavedMapping } from "./storage.js";

export interface KaneoServices { getSession(sessionId: string): Promise<{ projectPath: string }> }
const encode = encodeURIComponent;
const groups: Record<string, KaneoGroup> = { "to-do": "Todo", todo: "Todo", "in-progress": "In progress", "in-review": "In review", backlog: "Backlog", planned: "Backlog" };
const descriptionPage = z.object({ content: z.string(), version: z.string(), nextOffset: z.number().int().nonnegative().nullable() });
const activities = z.array(z.object({ id: z.string(), type: z.string(), userId: z.string().nullable(), content: z.string().nullable(), externalUserName: z.string().nullable().optional() }));

export function createKaneoHost(services: KaneoServices, options: KaneoOptions = {}) {
  const api = createApi(options);
  const storage = createStorage(options.storageFile ?? join(homedir(), ".pi", "pi-chat", "plugins", "kaneo", "mappings.json"));
  const mappings = createReadCache<{ mapping: KaneoMapping; slug: string }>(60_000);
  const boards = createReadCache<Map<string, { task: KaneoTask; status: string }>>(15_000);
  const memberLists = createReadCache<z.infer<typeof namedSchema>[]>(60_000);
  let saveRevision = 0;
  const latestSave = new Map<string, number>();
  const superseded = () => new KaneoFailure("save-superseded", "A newer mapping was selected for this repository. Refresh to see the current project.");
  async function guarded<T>(operation: () => Promise<T>): Promise<KaneoResult<T>> {
    try { return { ok: true, value: await operation() }; }
    catch (error) {
      if (error instanceof KaneoFailure) return { ok: false, error: { code: error.code, message: error.message } };
      return { ok: false, error: { code: "unavailable", message: "Kaneo context is unavailable. Check the current session and server configuration, then Retry." } };
    }
  }
  async function scope(sessionId: string) {
    const instance = api.instance();
    const session = await services.getSession(sessionId);
    const repository = await repositoryIdentity(session.projectPath);
    return { repository, key: JSON.stringify([instance, repository]) };
  }
  const workspaces = () => api.get("/workspace", z.array(namedSchema));
  const projects = (workspaceId: string) => api.get(`/project?workspaceId=${encode(workspaceId)}`, z.array(namedSchema));
  async function resolveMapping(saved: SavedMapping): Promise<{ mapping: KaneoMapping; slug: string }> {
    const workspace = (await workspaces()).find(w => w.id === saved.workspaceId);
    if (!workspace) throw new KaneoFailure("invalid-selection", "The selected Kaneo workspace is unavailable. Choose a workspace and project again.");
    const available = await projects(saved.workspaceId);
    if (!available.some(p => p.id === saved.projectId)) throw new KaneoFailure("invalid-selection", "The selected project does not belong to this workspace. Choose the project again.");
    const project = await api.get(`/project/${encode(saved.projectId)}`, projectSchema);
    if (project.id !== saved.projectId || project.workspaceId !== saved.workspaceId) throw new KaneoFailure("invalid-selection", "The selected project does not belong to this workspace. Choose the project again.");
    return { mapping: { ...saved, workspaceName: workspace.name, projectName: project.name }, slug: project.slug };
  }
  function readMapping(saved: SavedMapping, fresh = false) {
    return mappings.read(JSON.stringify([saved.workspaceId, saved.projectId]), () => resolveMapping(saved), fresh);
  }
  async function mapped(sessionId: string) {
    const { key } = await scope(sessionId);
    const saved = await storage.get(key);
    if (!saved) throw new KaneoFailure("not-mapped", "Choose a Kaneo workspace and project for this repository.");
    return readMapping(saved);
  }
  const boardKey = (mapping: KaneoMapping, slug: string) => JSON.stringify([mapping.workspaceId, mapping.projectId, slug]);
  function present(task: z.infer<typeof taskSchema>, slug: string): KaneoTask {
    const status = groups[task.status];
    if (!status) incompatible();
    return { id: task.id, ticketId: `${slug.toUpperCase()}-${task.number}`, title: task.title, status, assignee: task.assigneeName };
  }
  async function boardTasks(projectId: string, slug: string) {
    const tasks = new Map<string, z.infer<typeof taskSchema>>();
    const finalStatuses = new Set<string>(["archived"]);
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page++) {
      let relatedTotalPages = 1;
      for (let relatedPage = 1; relatedPage <= relatedTotalPages; relatedPage++) {
        const board = await api.get(`/task/tasks/${encode(projectId)}?page=${page}&limit=100&relatedPage=${relatedPage}`, boardSchema);
        if (board.pagination.page !== page || board.pagination.relatedPage !== relatedPage) incompatible();
        totalPages = Math.max(totalPages, board.pagination.totalPages);
        relatedTotalPages = Math.max(relatedTotalPages, board.pagination.relatedTotalPages);
        for (const column of board.data.columns) {
          if (column.isFinal) finalStatuses.add(column.slug);
          for (const task of column.tasks) tasks.set(task.id, task);
        }
        for (const task of board.data.plannedTasks) tasks.set(task.id, task);
      }
    }
    const visible = new Map<string, { task: KaneoTask; status: string }>();
    for (const task of tasks.values()) {
      if (task.projectId !== projectId) incompatible();
      if (!finalStatuses.has(task.status)) visible.set(task.id, { task: present(task, slug), status: task.status });
    }
    return visible;
  }
  async function description(task: z.infer<typeof taskSchema>): Promise<string> {
    if (!task.descriptionDeferred) return task.description ?? "";
    let content = "";
    let offset = 0;
    let version: string | undefined;
    while (true) {
      const page = await api.get(`/task/${encode(task.id)}/description?offset=${offset}${version === undefined ? "" : `&version=${encode(version)}`}`, descriptionPage);
      if (version !== undefined && page.version !== version) throw new KaneoFailure("description-changed", "The task description changed while reading. Retry to load its current version.");
      content += page.content;
      version = page.version;
      if (page.nextOffset === null) return content;
      if (page.nextOffset <= offset) incompatible();
      offset = page.nextOffset;
    }
  }
  return {
    context: ({ sessionId, fresh }: { sessionId: string; fresh?: boolean }) => guarded(async () => {
      const { repository, key } = await scope(sessionId);
      const saved = await storage.get(key);
      return { repository, mapping: saved ? (await readMapping(saved, fresh)).mapping : null };
    }),
    workspaces: () => guarded(workspaces),
    projects: ({ workspaceId }: { workspaceId: string }) => guarded(() => projects(workspaceId)),
    "save-mapping": ({ sessionId, workspaceId, projectId }: { sessionId: string; workspaceId: string; projectId: string }) => {
      const revision = ++saveRevision;
      return guarded(async () => {
        const { key } = await scope(sessionId);
        if ((latestSave.get(key) ?? 0) > revision) throw superseded();
        latestSave.set(key, revision);
        const { mapping } = await readMapping({ workspaceId, projectId }, true);
        if (latestSave.get(key) !== revision) throw superseded();
        await storage.save(key, { workspaceId, projectId });
        return mapping;
      });
    },
    tasks: ({ sessionId, fresh }: { sessionId: string; fresh?: boolean }) => guarded(async () => {
      const { mapping, slug } = await mapped(sessionId);
      const board = await boards.read(boardKey(mapping, slug), () => boardTasks(mapping.projectId, slug), fresh);
      return { mapping, tasks: Array.from(board.values(), item => item.task) };
    }),
    detail: ({ sessionId, taskId }: { sessionId: string; taskId: string }) => guarded<KaneoTaskDetail>(async () => {
      const { mapping, slug } = await mapped(sessionId);
      const task = await api.get(`/task/${encode(taskId)}`, taskSchema);
      if (task.id !== taskId || task.projectId !== mapping.projectId) throw new KaneoFailure("task-outside-project", "This task does not belong to the repository's mapped Kaneo project.");
      // Reuse a recent board only while it agrees with the freshly read task's status.
      const key = boardKey(mapping, slug);
      const cached = boards.peek(key)?.get(taskId);
      if (cached?.status !== task.status) {
        const board = await boards.read(key, () => boardTasks(mapping.projectId, slug), true);
        if (board.get(taskId)?.status !== task.status)
          throw new KaneoFailure("task-unavailable", "This task is no longer in the project's supported active or backlog groups. Refresh the task list.");
      }
      const text = await description(task);
      const comments = (await api.get(`/activity/${encode(taskId)}`, activities)).filter(a => a.type === "comment");
      const needsMembers = comments.some(comment => !comment.externalUserName && comment.userId !== null);
      const members = needsMembers ? await memberLists.read(mapping.workspaceId, () => api.get(`/workspace/${encode(mapping.workspaceId)}/members`, z.array(namedSchema))) : [];
      return { ...present(task, slug), description: text, comments: comments.map(a => ({ id: a.id, author: a.externalUserName || members.find(m => m.id === a.userId)?.name || "Unknown author", content: a.content ?? "" })) };
    }),
  };
}

