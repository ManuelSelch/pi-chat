import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";

export const kaneoMappingSchema = z.object({ workspaceId: z.string(), workspaceName: z.string(), projectId: z.string(), projectName: z.string() }).strict();
export const kaneoGroupSchema = z.enum(["Todo", "In progress", "In review", "Backlog", "Done"]);
const taskStatus = z.object({ status: kaneoGroupSchema, statusId: z.string().min(1) }).strict();
const statusOption = taskStatus.extend({ name: z.string() });
export const kaneoTaskSchema = taskStatus.extend({ id: z.string(), ticketId: z.string(), title: z.string(), assignee: z.string().nullable(), parentId: z.string().min(1).nullable() });
export const kaneoTaskDetailSchema = kaneoTaskSchema.extend({ description: z.string(), comments: z.array(z.object({ id: z.string(), author: z.string(), content: z.string() }).strict()) });
export type KaneoMapping = z.infer<typeof kaneoMappingSchema>;
export type KaneoGroup = z.infer<typeof kaneoGroupSchema>;
export type KaneoStatusOption = z.infer<typeof statusOption>;
export type KaneoStatusChange = z.infer<typeof taskStatus>;
export type KaneoTask = z.infer<typeof kaneoTaskSchema>;
export type KaneoTaskDetail = z.infer<typeof kaneoTaskDetailSchema>;
export type KaneoResult<T> = { ok: true; value: T } | { ok: false; error: { code: string; message: string } };
const failure = z.object({ ok: z.literal(false), error: z.object({ code: z.string(), message: z.string() }).strict() }).strict();
function result<T extends z.ZodType>(value: T) {
  return z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), value }).strict(), failure]);
}
const id = z.string().min(1);
const session = z.object({ sessionId: id }).strict();
const readSession = session.extend({ fresh: z.boolean().optional() });
export const kaneoWorktreeSchema = z.object({ projectPath: id, branch: id }).strict();
export type KaneoWorktree = z.infer<typeof kaneoWorktreeSchema>;
const named = z.object({ id: z.string(), name: z.string() }).strict();
export const kaneoContract = defineRemoteContract({
  id: "kaneo", version: 4,
  methods: {
    context: { input: readSession, output: result(z.object({ repository: z.string(), mapping: kaneoMappingSchema.nullable() }).strict()) },
    workspaces: { input: z.object({}).strict(), output: result(z.array(named)) },
    projects: { input: z.object({ workspaceId: id }).strict(), output: result(z.array(named)) },
    "save-mapping": { input: session.extend({ workspaceId: id, projectId: id }), output: result(kaneoMappingSchema) },
    tasks: { input: readSession, output: result(z.object({ mapping: kaneoMappingSchema, tasks: z.array(kaneoTaskSchema), statuses: z.array(statusOption) }).strict()) },
    detail: { input: session.extend({ taskId: id }), output: result(kaneoTaskDetailSchema) },
    "worktree-link": { input: session.extend({ projectId: id, taskId: id }), output: result(kaneoWorktreeSchema.nullable()) },
    "save-worktree-link": { input: session.extend({ projectId: id, taskId: id, checkout: kaneoWorktreeSchema }), output: result(kaneoWorktreeSchema) },
    "change-status": { input: session.extend({ projectId: id, taskId: id, from: id, to: id }), output: result(taskStatus) },
  },
});
