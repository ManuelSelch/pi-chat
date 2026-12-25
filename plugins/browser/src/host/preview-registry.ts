import { randomUUID } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";
import type { Preview, PreviewSnapshot } from "../contract.js";
import { launchPreview } from "./preview-process.js";

interface PreviewInput { name: string; cwd: string; command: string; url: string }
interface Run {
  key: string;
  process: ReturnType<typeof launchPreview>;
  pending: number;
  stopping: boolean;
}
interface Entry { preview: Preview; run: Run }
interface SessionPreviews {
  runs: Map<string, Run>;
  entries: Map<string, Entry>;
  reveal: PreviewSnapshot["reveal"];
}

function within(root: string, path: string) {
  const child = relative(root, path);
  return !isAbsolute(child) && child !== ".." && !child.startsWith(`..${sep}`);
}

async function previewDirectory(root: string, input: string) {
  const requested = resolve(root, input);
  if (!within(root, requested)) throw new Error("Preview directory must be inside the session directory.");
  const [base, cwd] = await Promise.all([realpath(root), realpath(requested)]);
  if (!within(base, cwd) || !(await stat(cwd)).isDirectory()) throw new Error("Preview directory must be inside the session directory.");
  return cwd;
}

function localPreviewUrl(input: string) {
  const message = "Use a full HTTP(S) URL on localhost, 127.0.0.1, or [::1], without credentials.";
  const value = input.trim();
  const url = URL.parse(value);
  if (!/^https?:\/\//i.test(value) || !url || url.username || url.password || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) throw new Error(message);
  return url;
}

export class PreviewRegistry {
  private readonly sessions = new Map<string, SessionPreviews>();
  private readonly releases = new Set<Promise<boolean>>();
  private disposed = false;

  snapshot(sessionId: string): PreviewSnapshot {
    const session = this.sessions.get(sessionId);
    if (!session) return { previews: [], reveal: null };
    return { previews: [...session.entries.values()].map(entry => entry.preview), reveal: session.reveal };
  }

  async start(sessionId: string, root: string, input: PreviewInput, canUse: () => boolean): Promise<Preview | null> {
    if (this.disposed || !canUse()) return null;
    const name = input.name.trim();
    const command = input.command.trim();
    if (!name || !input.cwd.trim() || !command) throw new Error("Provide a name, directory, and foreground command.");
    const url = localPreviewUrl(input.url);
    const session: SessionPreviews = this.sessions.get(sessionId) ?? { runs: new Map(), entries: new Map(), reveal: null };
    this.sessions.set(sessionId, session);
    const cwd = await previewDirectory(root, input.cwd);
    const current = () => this.sessions.get(sessionId) === session && canUse();
    if (!current()) return null;

    const key = JSON.stringify([cwd, command, url.origin]);
    const run = session.runs.get(key) ?? this.launch(session, key, cwd, command);
    if (run.stopping) return null;
    run.pending++;
    try {
      if (!await run.process.started || !current() || session.runs.get(key) !== run || run.stopping) return null;
      const existing = [...session.entries.values()].find(entry => entry.run === run && entry.preview.url === url.href);
      if (existing) return this.open(sessionId, existing.preview.id);
      const preview = { id: randomUUID(), name, url: url.href };
      session.entries.set(preview.id, { preview, run });
      return this.open(sessionId, preview.id);
    } finally {
      run.pending--;
      if (!run.pending && ![...session.entries.values()].some(entry => entry.run === run)) this.retire(session, run);
    }
  }

  open(sessionId: string, id: string): Preview | null {
    const session = this.sessions.get(sessionId);
    const entry = session?.entries.get(id);
    if (!session || !entry || entry.run.stopping) return null;
    session.reveal = { id, token: randomUUID() };
    return entry.preview;
  }

  async stop(sessionId: string, id: string): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    const run = session?.entries.get(id)?.run;
    if (!session || !run) return false;
    run.stopping = true;
    const stopped = await this.release(run);
    if (stopped) this.remove(session, run);
    else run.stopping = false;
    return stopped;
  }

  endSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.sessions.delete(sessionId);
    for (const run of session.runs.values()) this.retire(session, run);
  }

  async dispose() {
    this.disposed = true;
    for (const id of this.sessions.keys()) this.endSession(id);
    await Promise.all(this.releases);
  }

  private launch(session: SessionPreviews, key: string, cwd: string, command: string) {
    const run = { key, process: launchPreview(cwd, command), pending: 0, stopping: false };
    session.runs.set(key, run);
    void run.process.exited.then(() => this.retire(session, run));
    return run;
  }

  private remove(session: SessionPreviews, run: Run) {
    if (session.runs.get(run.key) !== run) return false;
    session.runs.delete(run.key);
    for (const [id, entry] of session.entries) {
      if (entry.run !== run) continue;
      session.entries.delete(id);
      if (session.reveal?.id === id) session.reveal = null;
    }
    return true;
  }

  private retire(session: SessionPreviews, run: Run) {
    if (this.remove(session, run)) void this.release(run);
  }

  private release(run: Run) {
    const stopping = run.process.stop();
    this.releases.add(stopping);
    void stopping.then(() => this.releases.delete(stopping));
    return stopping;
  }
}
