import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { userInfo } from "node:os";
import * as pty from "node-pty";
import { MAX_INPUT_BYTES, READ_WAIT_MS, type TerminalState, type TerminalFailure, type TerminalResult, type TerminalRead } from "../contract.js";
import { OutputHistory } from "./output-history.js";
import { ExitChannel } from "./exit-channel.js";
import { ProcessTree, sessionExecutable } from "./process-tree.js";

export interface TerminalServices {
  getSession(sessionId: string): Promise<{ projectPath: string }>;
  onSessionEnded(listener: (sessionId: string) => void): () => void;
}
export interface TerminalHostOptions { spawn?: typeof pty.spawn }
type Entry = {
  state: TerminalState; history: OutputHistory; child: pty.IPty; tree: ProcessTree;
  wake: Set<() => void>; cleanup?: Promise<void>;
};
class TerminalError extends Error {
  constructor(readonly code: TerminalFailure["error"]["code"], message: string) { super(message); }
}
const failure = (error: unknown): TerminalFailure => ({ ok: false, error: error instanceof TerminalError
  ? { code: error.code, message: error.message }
  : { code: "unavailable", message: "Terminal operation failed. Try opening the terminal again." } });

export class TerminalHost {
  private readonly entries = new Map<string, Entry>();
  private readonly queues = new Map<string, Promise<unknown>>();
  private readonly epochs = new Map<string, number>();
  private readonly cleanupTasks = new Set<Promise<void>>();
  private readonly unsubscribe: () => void;
  private disposed = false;
  private cleanupError: unknown;
  constructor(private readonly services: TerminalServices, private readonly options: TerminalHostOptions = {}) {
    this.unsubscribe = services.onSessionEnded(id => {
      this.epochs.set(id, (this.epochs.get(id) ?? 0) + 1);
      const entry = this.entries.get(id);
      this.entries.delete(id);
      if (entry) this.track(this.stopEntry(entry));
    });
  }
  private track(task: Promise<void>) {
    this.cleanupTasks.add(task);
    void task.then(() => this.cleanupTasks.delete(task), error => { this.cleanupError = error; this.cleanupTasks.delete(task); });
  }
  private async result<T>(operation: () => Promise<T>): Promise<TerminalResult<T>> {
    try { return { ok: true, value: await operation() }; }
    catch (error) { return failure(error); }
  }
  private serial<T>(id: string, operation: () => Promise<T>): Promise<TerminalResult<T>> {
    const task = (this.queues.get(id) ?? Promise.resolve()).catch(() => {}).then(() => this.result(operation));
    this.queues.set(id, task);
    void task.finally(() => { if (this.queues.get(id) === task) this.queues.delete(id); });
    return task;
  }
  private async project(id: string) {
    if (this.disposed || this.cleanupError) throw new TerminalError("unavailable", "Terminal plugin is stopping or requires a server restart.");
    const epoch = this.epochs.get(id) ?? 0;
    let project: { projectPath: string };
    try { project = await this.services.getSession(id); }
    catch { throw new TerminalError("sessionUnavailable", "This session is no longer available."); }
    if (this.disposed || epoch !== (this.epochs.get(id) ?? 0)) throw new TerminalError("sessionUnavailable", "This session changed while opening its terminal.");
    return { ...project, epoch };
  }
  private wake(entry: Entry) { for (const listener of [...entry.wake]) listener(); }
  private current(id: string, generation: string) {
    const entry = this.entries.get(id);
    if (!entry || entry.state.generation !== generation) throw new TerminalError("staleGeneration", "This terminal changed. Reopen it before sending more input.");
    return entry;
  }
  private async spawn(id: string): Promise<Entry> {
    const { projectPath, epoch } = await this.project(id);
    if (process.platform !== "darwin" && process.platform !== "linux") throw new TerminalError("startFailed", "Terminal currently requires macOS or Linux.");
    const shell = process.env.SHELL || userInfo().shell;
    if (!shell) throw new TerminalError("startFailed", "No host shell is configured.");
    const name = basename(shell);
    const args = name === "zsh" ? ["-f", "-i"] : name === "bash" ? ["--noprofile", "--norc", "-i"] : name === "sh" ? ["-i"] : null;
    if (!args) throw new TerminalError("startFailed", "Choose zsh, bash or sh as your host shell, then retry.");
    const generation = randomUUID();
    const channel = new ExitChannel(generation);
    let child: pty.IPty;
    try {
      child = (this.options.spawn ?? pty.spawn)(sessionExecutable, ["--shell", generation, shell, ...args], { cwd: projectPath, name: "xterm-256color", cols: 80, rows: 24,
        env: { ...process.env, PS1: "$ ", PROMPT: "$ ", RPROMPT: "", PROMPT_EOL_MARK: "", ENV: "", BASH_ENV: "" },
      });
    } catch {
      throw new TerminalError("startFailed", "Could not start the host shell. Check shell access and node-pty installation, then retry.");
    }
    let ownershipReady = false;
    let reportedExit: number | null = null;
    const shellExited = () => {
      if (!ownershipReady || reportedExit === null || entry.cleanup) return;
      entry.state = { ...entry.state, status: "stopped", exitCode: reportedExit };
      this.wake(entry);
      this.track(this.stopEntry(entry));
    };
    const entry: Entry = {
      child, tree: new ProcessTree(child.pid), history: new OutputHistory(), wake: new Set(),
      state: { generation, status: "running", cols: 80, rows: 24, exitCode: null },
    };
    child.onData(chunk => {
      const result = channel.push(chunk);
      entry.history.append(result.data);
      if (result.exitCode !== null) reportedExit = result.exitCode;
      shellExited();
      this.wake(entry);
    });
    child.onExit(({ exitCode }) => {
      entry.state = { ...entry.state, status: "stopped", exitCode: entry.state.exitCode ?? exitCode };
      this.wake(entry);
      this.track(this.stopEntry(entry));
    });
    try {
      await entry.tree.capture();
      ownershipReady = true;
      shellExited();
      await this.services.getSession(id);
      if (this.disposed || epoch !== (this.epochs.get(id) ?? 0)) throw new Error("Session ended");
    } catch {
      await this.stopEntry(entry);
      throw new TerminalError("sessionUnavailable", "This session is no longer available.");
    }
    return entry;
  }
  private stopEntry(entry: Entry): Promise<void> {
    if (entry.cleanup) return entry.cleanup;
    entry.state = { ...entry.state, status: "stopped" };
    this.wake(entry);
    entry.cleanup = entry.tree.stop().finally(() => { this.wake(entry); });
    return entry.cleanup;
  }
  open(id: string) {
    return this.serial(id, async () => {
      await this.project(id);
      let entry = this.entries.get(id);
      if (!entry) { entry = await this.spawn(id); this.entries.set(id, entry); }
      return { ...entry.state };
    });
  }
  control(id: string, generation: string, action: "start" | "stop" | "restart") {
    return this.serial(id, async () => {
      await this.project(id);
      const entry = this.current(id, generation);
      if (action === "start" && entry.state.status === "running") return { ...entry.state };
      await this.stopEntry(entry);
      if (action === "stop") return { ...entry.state };
      const next = await this.spawn(id);
      this.entries.set(id, next);
      return { ...next.state };
    });
  }
  write(id: string, generation: string, data: string) {
    return this.serial(id, async () => {
      await this.project(id);
      const entry = this.current(id, generation);
      if (entry.state.status !== "running") throw new TerminalError("stopped", "Start the terminal before typing.");
      if (Buffer.byteLength(data) > MAX_INPUT_BYTES) throw new TerminalError("invalidInput", "Terminal input is too large. Paste a smaller block.");
      entry.child.write(data);
      return { ...entry.state };
    });
  }
  resize(id: string, generation: string, cols: number, rows: number) {
    return this.serial(id, async () => {
      await this.project(id);
      const entry = this.current(id, generation);
      if (entry.state.status === "running") entry.child.resize(cols, rows);
      entry.state = { ...entry.state, cols, rows };
      return { ...entry.state };
    });
  }
  read(id: string, generation: string, cursor: number, wait: boolean): Promise<TerminalResult<TerminalRead>> {
    return this.result(async () => {
      await this.project(id);
      const entry = this.current(id, generation);
      if (cursor > entry.history.end) throw new TerminalError("invalidInput", "Output cursor is ahead of this terminal.");
      if (wait && cursor === entry.history.end && entry.state.status === "running") await new Promise<void>(resolve => {
        const finish = () => { clearTimeout(timer); entry.wake.delete(finish); resolve(); };
        const timer = setTimeout(finish, READ_WAIT_MS);
        entry.wake.add(finish);
      });
      if (this.disposed || this.entries.get(id) !== entry) throw new TerminalError("staleGeneration", "This terminal is no longer attached.");
      return { state: { ...entry.state }, ...entry.history.read(cursor) };
    });
  }
  async dispose(): Promise<void> {
    this.disposed = true;
    this.unsubscribe();
    await Promise.all([...this.queues.values()]);
    const entries = [...this.entries.values()];
    this.entries.clear();
    const outcomes = await Promise.allSettled([...entries.map(entry => this.stopEntry(entry)), ...this.cleanupTasks]);
    if (this.cleanupError || outcomes.some(value => value.status === "rejected")) throw new Error("Terminal process cleanup failed.");
  }
}
