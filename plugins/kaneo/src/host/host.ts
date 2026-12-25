import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { KaneoGroup, KaneoMapping, KaneoResult, KaneoStatusChange, KaneoStatusOption, KaneoTask, KaneoTaskDetail, KaneoWorktree } from "../contract.js";
import { boardSchema, createApi, namedSchema, projectSchema, taskRelationsSchema, taskSchema, type KaneoOptions } from "./api.js";
import { KaneoFailure, incompatible } from "./errors.js";
import { createReadCache } from "./read-cache.js";
import { canonicalLinkedCheckout, createStorage, createWorktreeStorage, repositoryIdentity, type SavedMapping } from "./storage.js";

export interface KaneoServices { getSession(sessionId: string): Promise<{ projectPath: string }> }
const encode = encodeURIComponent;
const groups = new Map<string, KaneoGroup>([
  ["to-do", "Todo"], ["todo", "Todo"], ["in-progress", "In progress"], ["in-review", "In review"], ["backlog", "Backlog"], ["planned", "Backlog"],
]);
interface Board {
  tasks: Map<string, KaneoTask>;
  statuses: Map<string, KaneoStatusOption>;
}
const descriptionPage = z.object({ content: z.string(), version: z.string(), nextOffset: z.number().int().nonnegative().nullable() });
const activities = z.array(z.object({ id: z.string(), type: z.string(), userId: z.string().nullable(), content: z.string().nullable(), externalUserName: z.string().nullable().optional() }));

export function createKaneoHost(services: KaneoServices, options: KaneoOptions = {}) {
  const api = createApi(options);
  const storageFile = options.storageFile ?? join(homedir(), ".pi", "pi-chat", "plugins", "kaneo", "mappings.json");
  const storage = createStorage(storageFile);
  const worktrees = createWorktreeStorage(`${storageFile}.worktrees.json`);
  const mappings = createReadCache<{ mapping: KaneoMapping; slug: string }>(60_000);
  const boards = createReadCache<Board>(15_000);
  const changing = new Set<string>();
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
  async function taskLinkScope(sessionId: string, projectId: string, taskId: string) {
    const { repository, key } = await scope(sessionId);
    const mapping = await storage.get(key);
    if (!mapping || mapping.projectId !== projectId) return projectChanged();
    return { repository, linkKey: JSON.stringify([key, mapping.workspaceId, projectId, taskId]) };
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
    return { ...await readMapping(saved), scopeKey: key };
  }
  const boardKey = (mapping: KaneoMapping, slug: string) => JSON.stringify([mapping.workspaceId, mapping.projectId, slug]);
  function present(task: z.infer<typeof taskSchema>, slug: string, statuses: Board["statuses"], parentId: string | null = null): KaneoTask {
    const status = statuses.get(task.status)?.status ?? groups.get(task.status);
    if (!status) incompatible();
    return { id: task.id, ticketId: `${slug.toUpperCase()}-${task.number}`, title: task.title, status, statusId: task.status, assignee: task.assigneeName, parentId };
  }
  async function boardTasks(projectId: string, slug: string): Promise<Board> {
    const tasks = new Map<string, z.infer<typeof taskSchema>>();
    const statuses = new Map<string, KaneoStatusOption>();
    let totalPages = 1;
    for (let page = 1; page <= totalPages; page++) {
      let relatedTotalPages = 1;
      for (let relatedPage = 1; relatedPage <= relatedTotalPages; relatedPage++) {
        const board = await api.get(`/task/tasks/${encode(projectId)}?page=${page}&limit=100&relatedPage=${relatedPage}`, boardSchema);
        if (board.pagination.page !== page || board.pagination.relatedPage !== relatedPage) incompatible();
        totalPages = Math.max(totalPages, board.pagination.totalPages);
        relatedTotalPages = Math.max(relatedTotalPages, board.pagination.relatedTotalPages);
        for (const column of board.data.columns) {
          const status = column.isFinal ? "Done" : groups.get(column.slug);
          if (status && column.slug !== "archived") statuses.set(column.slug, { statusId: column.slug, name: column.name, status });
          for (const task of column.tasks) tasks.set(task.id, task);
        }
        for (const task of board.data.plannedTasks) tasks.set(task.id, task);
      }
    }
    if (!statuses.has("planned")) statuses.set("planned", { statusId: "planned", name: "Planned (Backlog)", status: "Backlog" });
    const visible = new Map<string, KaneoTask>();
    for (const task of tasks.values()) {
      if (task.projectId !== projectId) incompatible();
      if (task.status !== "archived") visible.set(task.id, present(task, slug, statuses));
    }
    if (visible.size > 0) {
      const relations = await api.get(`/task-relation/project/${encode(projectId)}`, taskRelationsSchema);
      // Kaneo allows multiple parent links. Pick a stable parent without forming a cycle.
      for (const { sourceTaskId, targetTaskId, relationType } of relations.sort((a, b) => a.sourceTaskId.localeCompare(b.sourceTaskId))) {
        const child = visible.get(targetTaskId);
        if (relationType !== "subtask" || !child || child.parentId || !visible.has(sourceTaskId)) continue;
        let ancestor: string | null = sourceTaskId;
        while (ancestor !== null && ancestor !== targetTaskId) ancestor = visible.get(ancestor)?.parentId ?? null;
        if (ancestor === null) child.parentId = sourceTaskId;
      }
    }
    return { tasks: visible, statuses };
  }
  function assertTaskProject(task: z.infer<typeof taskSchema>, taskId: string, projectId: string) {
    if (task.id !== taskId || task.projectId !== projectId)
      throw new KaneoFailure("task-outside-project", "This task does not belong to the repository's mapped Kaneo project.");
  }
  function projectChanged(): never {
    throw new KaneoFailure("project-changed", "The repository’s Kaneo project changed. Refresh the task list.");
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
      return { mapping, tasks: Array.from(board.tasks.values()), statuses: Array.from(board.statuses.values()) };
    }),
    detail: ({ sessionId, taskId }: { sessionId: string; taskId: string }) => guarded<KaneoTaskDetail>(async () => {
      const { mapping, slug } = await mapped(sessionId);
      const task = await api.get(`/task/${encode(taskId)}`, taskSchema);
      assertTaskProject(task, taskId, mapping.projectId);
      // Reuse a recent board only while it agrees with the freshly read task's status.
      const key = boardKey(mapping, slug);
      let board = boards.peek(key);
      if (board?.tasks.get(taskId)?.statusId !== task.status)
        board = await boards.read(key, () => boardTasks(mapping.projectId, slug), true);
      if (board?.tasks.get(taskId)?.statusId !== task.status)
        throw new KaneoFailure("task-unavailable", "This task is no longer on the supported board. Refresh the task list.");
      const text = await description(task);
      const comments = (await api.get(`/activity/${encode(taskId)}`, activities)).filter(a => a.type === "comment");
      const needsMembers = comments.some(comment => !comment.externalUserName && comment.userId !== null);
      const members = needsMembers ? await memberLists.read(mapping.workspaceId, () => api.get(`/workspace/${encode(mapping.workspaceId)}/members`, z.array(namedSchema))) : [];
      return { ...present(task, slug, board.statuses, board.tasks.get(taskId)?.parentId), description: text, comments: comments.map(a => ({ id: a.id, author: a.externalUserName || members.find(m => m.id === a.userId)?.name || "Unknown author", content: a.content ?? "" })) };
    }),
    "worktree-link": ({ sessionId, projectId, taskId }: { sessionId: string; projectId: string; taskId: string }) => guarded(async () => {
      const { repository, linkKey } = await taskLinkScope(sessionId, projectId, taskId);
      const link = await worktrees.get(linkKey);
      if (!link || !await canonicalLinkedCheckout(link.projectPath, repository)) return null;
      return link;
    }),
    "save-worktree-link": ({ sessionId, projectId, taskId, checkout }: { sessionId: string; projectId: string; taskId: string; checkout: KaneoWorktree }) => guarded(async () => {
      const { linkKey, repository } = await taskLinkScope(sessionId, projectId, taskId);
      const task = await api.get(`/task/${encode(taskId)}`, taskSchema);
      assertTaskProject(task, taskId, projectId);
      if (task.status === "archived") throw new KaneoFailure("task-unavailable", "This task is archived.");
      const projectPath = await canonicalLinkedCheckout(checkout.projectPath, repository);
      if (!projectPath) throw new KaneoFailure("not-worktree", "The linked checkout must belong to this task’s repository.");
      if ((await taskLinkScope(sessionId, projectId, taskId)).linkKey !== linkKey) projectChanged();
      const link = { projectPath, branch: checkout.branch };
      await worktrees.save(linkKey, link, async old => old.projectPath === projectPath || !await canonicalLinkedCheckout(old.projectPath, repository));
      return link;
    }),
    "change-status": ({ sessionId, projectId, taskId, from, to }: { sessionId: string; projectId: string; taskId: string; from: string; to: string }) => guarded<KaneoStatusChange>(async () => {
      const { mapping, slug, scopeKey } = await mapped(sessionId);
      if (mapping.projectId !== projectId) projectChanged();
      if (changing.has(taskId)) throw new KaneoFailure("status-saving", "This task already has a status update in progress.");
      changing.add(taskId);
      const key = boardKey(mapping, slug);
      try {
        const board = await boards.read(key, () => boardTasks(projectId, slug));
        const destination = board.statuses.get(to);
        if (!destination) throw new KaneoFailure("invalid-status", "That status is not available in this project. Refresh the task list.");
        const task = await api.get(`/task/${encode(taskId)}`, taskSchema);
        assertTaskProject(task, taskId, projectId);
        if (task.status !== from || task.status === "archived") {
          boards.invalidate(key);
          throw new KaneoFailure("status-changed", "The task’s status changed in Kaneo. Refresh the task list.");
        }
        const saved = await storage.get(scopeKey);
        if (saved?.projectId !== projectId || saved.workspaceId !== mapping.workspaceId) projectChanged();
        const result = { statusId: to, status: destination.status };
        if (from === to) return result;
        try {
          const receipt = await api.changeStatus(taskId, to);
          if (receipt.id !== taskId || receipt.projectId !== projectId || receipt.status !== to) incompatible();
          return result;
        } finally {
          boards.invalidate(key);
        }
      } finally {
        changing.delete(taskId);
      }
    }),
  };
}

