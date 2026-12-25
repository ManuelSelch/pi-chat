import { homedir } from "node:os";
import { join } from "node:path";
import type { ProjectWidget, ProjectWidgetArchiveResult, ProjectWidgetDetails, ProjectWidgetTarget } from "../project-widget-contract.js";
import { launchPreview } from "./preview-process.js";
import { checkoutIdentity, readWidgets, widgetDirectory, type WidgetDefinition } from "./widget-config.js";
import { availablePort, waitForWidget, widgetHost } from "./widget-readiness.js";

const defaultFile = () => process.env.PI_CHAT_PROJECT_WIDGETS_FILE || join(homedir(), ".pi", "pi-chat", "plugins", "browser", "project-widgets.json");
const maxLogChars = 12_000;
interface Run {
  worktree: string;
  status: ProjectWidget["status"];
  url: string | null;
  error: string | null;
  logs: string;
  abort: AbortController;
  task?: Promise<void>;
  port?: number;
  process?: ReturnType<typeof launchPreview>;
  stop?: Promise<boolean>;
}

interface ScopedSession {
  sessionId: string;
  projectPath: string;
  saved: boolean;
  status: "idle" | "running" | "blocked";
}

export interface WidgetSessionServices {
  getSession(id: string): Promise<{ projectPath: string }>;
  getSessions(paths: readonly string[], options: { includeDescendants: boolean }): Promise<ScopedSession[]>;
  withSessionScope<T>(paths: readonly string[], operation: (scope: {
    sessions: readonly ScopedSession[];
    archiveAndClose<R>(ids: readonly string[], action: () => Promise<R>): Promise<R>;
  }) => Promise<T>, options: { includeDescendants: boolean }): Promise<T>;
}

const descendants = { includeDescendants: true };

export function createProjectWidgets(services: WidgetSessionServices, file = defaultFile()) {
  const runs = new Map<string, Run>();
  const occupied = new Set<number>();
  const archiving = new Set<string>();
  let disposed = false;
  const scope = async (sessionId: string) => {
    try { return await checkoutIdentity((await services.getSession(sessionId)).projectPath); }
    catch { return null; }
  };
  const keyFor = (context: NonNullable<Awaited<ReturnType<typeof scope>>>, id: string) => JSON.stringify([context.repository, context.worktree, id]);

  function worktreeRuns(worktree: string) {
    return [...runs].filter(([, run]) => run.worktree === worktree && (run.process || run.status === "starting" || run.status === "stopping"));
  }

  async function isOnlyLiveSession(sessions: readonly ScopedSession[], sessionId: string, worktree: string) {
    const target = sessions.find(session => session.sessionId === sessionId);
    if (!target?.saved || target.status !== "idle" || (await checkoutIdentity(target.projectPath)).worktree !== worktree) return false;
    for (const session of sessions) {
      if (session.sessionId === sessionId) continue;
      if (session.projectPath === worktree || (await checkoutIdentity(session.projectPath)).worktree === worktree) return false;
    }
    return true;
  }

  async function claimPort(port: WidgetDefinition["port"]) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const available = await availablePort(port === "auto" ? 0 : port);
      if (!occupied.has(available)) {
        occupied.add(available);
        return available;
      }
      if (port !== "auto") throw new Error(`Port ${port} is already assigned to another widget.`);
    }
    throw new Error("Could not assign a free port to the widget.");
  }

  async function release(run: Run) {
    if (run.process && !await run.process.stop()) return false;
    if (run.port !== undefined) occupied.delete(run.port);
    run.port = undefined;
    run.process = undefined;
    return true;
  }

  async function fail(run: Run, message: string) {
    run.url = null;
    const stopped = await release(run);
    if (run.abort.signal.aborted) return;
    run.error = stopped ? message : `${message} The process could not be stopped.`;
    run.status = "failed";
  }

  async function launch(run: Run, worktree: string, item: WidgetDefinition) {
    const { signal } = run.abort;
    try {
      const cwd = await widgetDirectory(worktree, item.cwd);
      signal.throwIfAborted();
      run.port = await claimPort(item.port);
      signal.throwIfAborted();
      const url = new URL(item.path, `http://${widgetHost}:${run.port}`);
      const app = launchPreview(cwd, item.command, {
        env: { ...process.env, HOST: widgetHost, PORT: String(run.port) },
        output: text => { run.logs = (run.logs + text).slice(-maxLogChars); },
      });
      run.process = app;
      const exit = new AbortController();
      void app.exited.then(() => {
        exit.abort();
        if (run.status === "ready") run.task = fail(run, "The app exited. Check its logs before retrying.");
      });
      if (!await app.started || !app.pid) throw new Error("The app exited during startup. Check its logs.");
      await waitForWidget(url, app.pid, AbortSignal.any([signal, exit.signal]));
      signal.throwIfAborted();
      if (exit.signal.aborted) throw new Error("The app exited during startup. Check its logs.");
      run.url = url.href;
      run.status = "ready";
    } catch (error) {
      if (!signal.aborted) {
        const message = error instanceof Error && error.name !== "AbortError" ? error.message : "The app exited during startup. Check its logs.";
        await fail(run, message);
      }
    }
  }

  function stopRun(key: string, run: Run) {
    return run.stop ??= (async () => {
      run.status = "stopping";
      run.url = null;
      run.abort.abort();
      await run.task;
      const stopped = await release(run);
      if (stopped) runs.delete(key);
      else {
        run.stop = undefined;
        run.status = "failed";
        run.error = "The app could not be stopped. Try Stop again.";
      }
      return stopped;
    })();
  }

  return {
    async list({ sessionId }: { sessionId: string }): Promise<{ widgets: ProjectWidget[]; error?: string }> {
      const context = await scope(sessionId);
      if (!context || disposed) return { widgets: [] };
      try {
        const definitions = await readWidgets(file, context.repository);
        return { widgets: definitions.map(({ id, name }) => {
          const run = runs.get(keyFor(context, id));
          return { id, name, status: run?.status ?? "stopped", url: run?.url ?? null, error: run?.error ?? null };
        }) };
      } catch { return { widgets: [], error: "Could not read the host’s project-widgets.json configuration." }; }
    },
    async start({ sessionId, id }: ProjectWidgetTarget) {
      const context = await scope(sessionId);
      if (!context || disposed) return false;
      const item = (await readWidgets(file, context.repository).catch(() => [])).find(item => item.id === id);
      if (!item || disposed || archiving.has(context.worktree)) return false;
      const key = keyFor(context, id);
      const previous = runs.get(key);
      if (previous?.status === "stopping") return false;
      if (previous && (previous.status !== "failed" || previous.process)) return previous.status !== "failed";
      const run: Run = { worktree: context.worktree, status: "starting", url: null, error: null, logs: "", abort: new AbortController() };
      runs.set(key, run);
      run.task = launch(run, context.worktree, item);
      return true;
    },
    async stop({ sessionId, id }: ProjectWidgetTarget) {
      const context = await scope(sessionId);
      if (!context || disposed) return false;
      const key = keyFor(context, id);
      const run = runs.get(key);
      return run ? stopRun(key, run) : true;
    },
    async details({ sessionId, id }: ProjectWidgetTarget): Promise<ProjectWidgetDetails | null> {
      const context = await scope(sessionId);
      if (!context || disposed) return null;
      const item = (await readWidgets(file, context.repository).catch(() => [])).find(item => item.id === id);
      if (!item) return null;
      const run = runs.get(keyFor(context, id));
      return { command: item.command, cwd: item.cwd, address: `http://${widgetHost}:${run?.port ?? item.port}${item.path}`, logs: run?.logs ?? "" };
    },
    async "can-stop-on-archive"({ sessionId }: { sessionId: string }) {
      const context = await scope(sessionId);
      if (!context || disposed || archiving.has(context.worktree) || !worktreeRuns(context.worktree).length) return false;
      try {
        const sessions = await services.getSessions([context.worktree], descendants);
        return !disposed && await isOnlyLiveSession(sessions, sessionId, context.worktree);
      } catch { return false; }
    },
    async "archive-and-stop"({ sessionId }: { sessionId: string }): Promise<ProjectWidgetArchiveResult> {
      const context = await scope(sessionId);
      if (!context || disposed || archiving.has(context.worktree)) return { status: "unavailable" };
      const { worktree } = context;
      archiving.add(worktree);
      try {
        return await services.withSessionScope([worktree], async ({ sessions, archiveAndClose }) => {
          if (disposed || !await isOnlyLiveSession(sessions, sessionId, worktree)) return { status: "unavailable" };
          try { await archiveAndClose([sessionId], async () => {}); }
          catch { return { status: "archiveFailed" }; }
          const results = await Promise.allSettled(worktreeRuns(worktree).map(([key, run]) => stopRun(key, run)));
          return { status: "archived", stopped: results.every(result => result.status === "fulfilled" && result.value) };
        }, descendants);
      } catch { return { status: "unavailable" }; }
      finally { archiving.delete(worktree); }
    },
    async dispose() {
      disposed = true;
      await Promise.all([...runs].map(([key, run]) => stopRun(key, run)));
    },
  };
}
