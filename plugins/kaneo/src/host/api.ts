import { z } from "zod";
import { KaneoFailure, incompatible } from "./errors.js";

export interface KaneoOptions { apiUrl?: string; apiKey?: string; storageFile?: string; fetch?: typeof globalThis.fetch }
export const namedSchema = z.object({ id: z.string().min(1), name: z.string() });
export const projectSchema = namedSchema.extend({ workspaceId: z.string(), slug: z.string().min(1) });
export const taskSchema = z.object({ id: z.string(), title: z.string(), number: z.number().int(), status: z.string(), projectId: z.string(), assigneeName: z.string().nullable(), description: z.string().nullable().optional(), descriptionDeferred: z.boolean().optional() });
export const taskRelationsSchema = z.array(z.object({
  sourceTaskId: z.string().min(1),
  targetTaskId: z.string().min(1),
  relationType: z.enum(["subtask", "blocks", "related"]),
}));
const statusReceiptSchema = taskSchema.pick({ id: true, projectId: true, status: true });
export const columnSchema = z.object({ id: z.string(), slug: z.string(), name: z.string(), isFinal: z.boolean(), tasks: z.array(taskSchema) });
export const boardSchema = z.object({ data: z.object({ columns: z.array(columnSchema), plannedTasks: z.array(taskSchema), archivedTasks: z.array(taskSchema) }), pagination: z.object({ totalPages: z.number().int().nonnegative(), page: z.number().int().positive(), relatedPage: z.number().int().positive(), relatedTotalPages: z.number().int().nonnegative() }) });

function retryDeadline(header: string | null, now: number): number {
  const value = header?.trim() ?? "";
  const deadline = /^\d+$/.test(value) ? now + Number(value) * 1_000
    : /\d{2}:\d{2}:\d{2}/.test(value) ? Date.parse(value) : Number.NaN;
  return Number.isFinite(deadline) ? Math.max(now, deadline) : now + 30_000;
}

export function createApi(options: KaneoOptions) {
  const configured = options.apiUrl ?? process.env.KANEO_API_URL;
  const key = options.apiKey ?? process.env.KANEO_API_KEY;
  let base: URL | undefined;
  if (configured) {
    try {
      const url = new URL(configured);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error();
      const { pathname } = url;
      let end = pathname.length;
      while (pathname[end - 1] === "/") end--;
      const path = pathname.slice(0, end);
      url.pathname = path.endsWith("/api") ? path : `${path}/api`;
      base = url;
    } catch { /* Invalid configuration is surfaced on RPC, never during startup. */ }
  }
  function ready() {
    if (!configured || !key?.trim()) throw new KaneoFailure("not-configured", "Set KANEO_API_URL and KANEO_API_KEY on the Pi Chat server to connect Kaneo.");
    if (!base || /[\r\n]/.test(key)) throw new KaneoFailure("invalid-config", "KANEO_API_URL must be an HTTP(S) URL without credentials, query or fragment; check KANEO_API_KEY.");
    return base;
  }
  let retryAt = 0;
  function rateLimited(now: number) {
    const seconds = Math.ceil((retryAt - now) / 1_000);
    return new KaneoFailure("http-429", seconds > 0 ? `Kaneo rate limit reached (429). Wait ${seconds}s before retrying.` : "Kaneo rate limit reached (429). Retry when ready.");
  }
  async function request<T extends z.ZodType>(path: string, schema: T, write?: { status: string }): Promise<z.infer<T>> {
    const url = new URL(ready().href);
    const now = Date.now();
    if (now < retryAt) throw rateLimited(now);
    // All paths are internally constructed; identifiers are encoded by callers.
    url.pathname += path.split("?")[0];
    url.search = path.includes("?") ? path.slice(path.indexOf("?")) : "";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await (options.fetch ?? globalThis.fetch)(url, {
        method: write ? "PUT" : "GET",
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json", ...(write && { "Content-Type": "application/json" }) },
        body: write ? JSON.stringify(write) : undefined,
        redirect: "error", signal: controller.signal,
      });
      if (!response.ok) {
        const status = response.status;
        if (status === 429) {
          const receivedAt = Date.now();
          retryAt = Math.max(retryAt, retryDeadline(response.headers.get("Retry-After"), receivedAt));
          throw rateLimited(receivedAt);
        }
        throw new KaneoFailure(`http-${status}`, status === 401 || status === 403 ? `Kaneo access failed (${status}). Check the server API key and project permissions, then Retry.` : `Kaneo ${write ? "status update" : "read"} failed (${status}). Retry when the service is available.`);
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) incompatible();
      return parsed.data;
    } catch (error) {
      if (error instanceof KaneoFailure) throw error;
      if (controller.signal.aborted) throw new KaneoFailure("timeout", write ? "Kaneo did not confirm the status update. Refresh before retrying." : "Kaneo read timed out. Retry when the service is available.");
      throw new KaneoFailure("network", write ? "Kaneo did not confirm the status update. Refresh before retrying." : "Kaneo could not be read. Check the server connection and URL, then Retry.");
    } finally { clearTimeout(timer); }
  }
  return {
    instance() { return ready().href; },
    get: <T extends z.ZodType>(path: string, schema: T) => request(path, schema),
    changeStatus: (taskId: string, status: string) => request(`/task/status/${encodeURIComponent(taskId)}`, statusReceiptSchema, { status }),
  };
}
