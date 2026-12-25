import { homedir } from "node:os";
import { join } from "node:path";
import type { ProjectWidget, ProjectWidgetDetails, ProjectWidgetTarget } from "../project-widget-contract.js";
import { launchPreview } from "./preview-process.js";
import { checkoutIdentity, readWidgets, widgetDirectory, type WidgetDefinition } from "./widget-config.js";
import { availablePort, waitForWidget, widgetHost } from "./widget-readiness.js";

const defaultFile = () => process.env.PI_CHAT_PROJECT_WIDGETS_FILE || join(homedir(), ".pi", "pi-chat", "plugins", "browser", "project-widgets.json");
const maxLogChars = 12_000;
interface Run {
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

export function createProjectWidgets(getSession: (id: string) => Promise<{ projectPath: string }>, file = defaultFile()) {
  const runs = new Map<string, Run>();
  const occupied = new Set<number>();
  let disposed = false;
  const scope = async (sessionId: string) => {
    try { return await checkoutIdentity((await getSession(sessionId)).projectPath); }
    catch { return null; }
  };
  const keyFor = (context: NonNullable<Awaited<ReturnType<typeof scope>>>, id: string) => JSON.stringify([context.repository, context.worktree, id]);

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
      if (!item || disposed) return false;
      const key = keyFor(context, id);
      const previous = runs.get(key);
      if (previous?.status === "stopping") return false;
      if (previous && (previous.status !== "failed" || previous.process)) return previous.status !== "failed";
      const run: Run = { status: "starting", url: null, error: null, logs: "", abort: new AbortController() };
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
    async dispose() {
      disposed = true;
      await Promise.all([...runs].map(([key, run]) => stopRun(key, run)));
    },
  };
}
