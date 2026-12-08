import { createReadStream } from "node:fs";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { expect, vi } from "vitest";
import type { ProjectCatalogue, SessionNameInfo } from "../../src/projects/catalogue-types.js";
import { ProjectMetadataStore } from "../../src/projects/project-metadata-store.js";
import { ProjectSessionService } from "../../src/projects/project-session-service.js";

vi.mock("node:fs", async importOriginal => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return { ...actual, createReadStream: vi.fn(actual.createReadStream) };
});

/** Real catalogue/filesystem boundary over a temporary sessions root. Counts
 * transcript body reads via the mocked `createReadStream`, so `reads` measures
 * exactly how many transcripts the incremental listing index reparsed. */
export class ProjectCatalogueDriver {
  private root!: string;
  private service!: ProjectSessionService;
  private catalogue!: ProjectCatalogue;
  private ids = new Set<string>();
  private reads = 0;
  private failId?: string;
  private pauseId?: string;
  private paused?: Promise<void>;
  private signalPaused?: () => void;
  private gate?: Promise<void>;
  private release?: () => void;
  private pending = new Set<Promise<void>>();
  private get sessionsRoot() { return join(this.root, "sessions"); }
  private get indexPath() { return join(this.root, "metadata", "projects.json.session-index.json"); }
  private path(id: string) { return join(this.sessionsRoot, "project", `${id}.jsonl`); }
  private nameEntry(name: SessionNameInfo) {
    return JSON.stringify({ type: "session_info", name: name.name ?? "", ...(name.source === "auto" ? { autoTitle: true } : {}) });
  }
  private messageEntry(text: string, at: number) {
    return JSON.stringify({ type: "message", timestamp: new Date(at).toISOString(), message: { role: "user", content: text, timestamp: at } });
  }

  async setup(): Promise<void> {
    this.root = await realpath(await mkdtemp(join(tmpdir(), "pi-catalogue-index-")));
    await mkdir(join(this.sessionsRoot, "project"), { recursive: true });
    await mkdir(join(this.root, "project"));
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    vi.mocked(createReadStream).mockImplementation((path, options) => {
      const id = [...this.ids].find(id => this.path(id) === path);
      if (!id) return actual.createReadStream(path, options);
      this.reads++;
      if (this.failId === id) {
        this.failId = undefined;
        return Readable.from((async function* () { throw new Error("Injected read failure"); })()) as ReturnType<typeof createReadStream>;
      }
      if (this.pauseId === id) {
        this.pauseId = undefined;
        const bytes = readFile(this.path(id));
        const driver = this;
        return Readable.from((async function* () {
          yield await bytes;
          driver.signalPaused!();
          await driver.gate;
        })()) as ReturnType<typeof createReadStream>;
      }
      return actual.createReadStream(path, options);
    });
    await this.restartService();
  }

  async dispose(): Promise<void> {
    this.release?.();
    await Promise.allSettled([...this.pending]);
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    vi.mocked(createReadStream).mockImplementation(actual.createReadStream);
    if (this.root) await rm(this.root, { recursive: true, force: true });
  }

  async saveSession(id: string, name: SessionNameInfo, options: { messageText?: string; messageTime?: number } = {}): Promise<void> {
    const cwd = join(this.root, "project");
    const lines = [JSON.stringify({ type: "session", version: 3, id, cwd, timestamp: new Date(0).toISOString() }), this.nameEntry(name)];
    if (options.messageText !== undefined) lines.push(this.messageEntry(options.messageText, options.messageTime ?? 5000));
    await writeFile(this.path(id), lines.join("\n") + "\n");
    // Exact representable timestamp makes equal-mtime replacement meaningful,
    // rather than accidentally invalidating on Date's millisecond truncation.
    await utimes(this.path(id), 1700000000, 1700000000);
    this.ids.add(id);
  }

  async appendMessage(id: string, text: string, at: number): Promise<void> {
    await appendFile(this.path(id), this.messageEntry(text, at) + "\n");
  }

  async appendName(id: string, name: SessionNameInfo): Promise<void> {
    await appendFile(this.path(id), this.nameEntry(name) + "\n");
  }

  async refresh(): Promise<void> {
    const task = this.service.catalogue().then(value => { this.catalogue = value; });
    this.pending.add(task);
    try { await task; } finally { this.pending.delete(task); }
  }

  async restartService(): Promise<void> {
    this.service = new ProjectSessionService(undefined, this.sessionsRoot, { forDirectory: async () => undefined },
      new ProjectMetadataStore(join(this.root, "metadata", "projects.json")), "");
  }

  private sessions() {
    return this.catalogue.projects.flatMap(project => project.sessions);
  }

  async shouldShowName(id: string, name: SessionNameInfo): Promise<void> {
    const session = this.sessions().find(session => session.id === id);
    expect(session, `session ${id} is present`).toBeDefined();
    expect(session).toMatchObject({ nameSource: name.source });
    expect(session?.name).toBe(name.name);
  }

  async shouldShowRecord(id: string, expected: { firstMessage?: string; messageCount?: number; modified?: number }): Promise<void> {
    const session = this.sessions().find(session => session.id === id);
    expect(session, `session ${id} is present`).toBeDefined();
    if (expected.firstMessage !== undefined) expect(session?.firstMessage).toBe(expected.firstMessage);
    if (expected.messageCount !== undefined) expect(session?.messageCount).toBe(expected.messageCount);
    if (expected.modified !== undefined) expect(session?.modified).toBe(expected.modified);
  }

  async shouldReadTranscripts(count: number): Promise<void> {
    expect(this.reads).toBe(count);
    this.reads = 0;
  }

  async replacePreservingSizeAndMtime(id: string, name: SessionNameInfo): Promise<void> {
    const path = this.path(id);
    const before = await stat(path);
    const original = await readFile(path, "utf8");
    const replacement = original.split("\n")[0] + "\n" + this.nameEntry(name) + "\n";
    expect(Buffer.byteLength(replacement)).toBe(before.size);
    await writeFile(path + ".replacement", replacement);
    await utimes(path + ".replacement", before.atime, before.mtime);
    await rename(path + ".replacement", path);
    const after = await stat(path);
    expect(after.size).toBe(before.size);
    expect(after.mtimeMs).toBe(before.mtimeMs);
    expect(after.ino).not.toBe(before.ino);
  }

  async removeSession(id: string): Promise<void> {
    await rm(this.path(id));
    this.ids.delete(id);
  }

  async shouldOmitSession(id: string): Promise<void> {
    expect(this.sessions().some(session => session.id === id)).toBe(false);
  }

  async damageIndex(mode: "missing" | "corrupt" | "unwritable"): Promise<void> {
    await rm(this.indexPath, { recursive: true, force: true });
    if (mode === "missing") return;
    await mkdir(join(this.root, "metadata"), { recursive: true });
    if (mode === "corrupt") await writeFile(this.indexPath, "not valid JSON");
    else await mkdir(this.indexPath); // Deterministic read/rename failure, even under root.
  }

  async failNextRead(id: string): Promise<void> { this.failId = id; }

  async pauseNextRead(id: string): Promise<void> {
    this.pauseId = id;
    this.paused = new Promise(resolve => { this.signalPaused = resolve; });
    this.gate = new Promise(resolve => { this.release = resolve; });
  }
  async waitForPausedRead(): Promise<void> { await this.paused; }
  async resumeRead(): Promise<void> { this.release!(); }
}
