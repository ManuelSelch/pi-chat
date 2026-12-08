import { createReadStream } from "node:fs";
import { appendFile, mkdir, mkdtemp, readFile, realpath, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { expect, vi } from "vitest";
import type { PersistedSessionRecord, ProjectCatalogue, SessionNameInfo } from "../../src/projects/catalogue-types.js";
import { ProjectMetadataStore } from "../../src/projects/project-metadata-store.js";
import { ProjectSessionService } from "../../src/projects/project-session-service.js";

vi.mock("node:fs", async importOriginal => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return { ...actual, createReadStream: vi.fn(actual.createReadStream) };
});

/** Real catalogue/filesystem boundary; listing is isolated and does not parse
 * transcripts, so counts measure only actual name-provenance body reads. */
export class ProjectCatalogueDriver {
  private root!: string;
  private service!: ProjectSessionService;
  private catalogue!: ProjectCatalogue;
  private records = new Map<string, PersistedSessionRecord>();
  private reads = 0;
  private failId?: string;
  private pauseId?: string;
  private paused?: Promise<void>;
  private signalPaused?: () => void;
  private gate?: Promise<void>;
  private release?: () => void;
  private pending = new Set<Promise<void>>();
  private get indexPath() { return join(this.root, "metadata", "projects.json.session-names.json"); }
  private path(id: string) { return join(this.root, "sessions", `${id}.jsonl`); }
  private nameEntry(name: SessionNameInfo) {
    return JSON.stringify({ type: "session_info", name: name.name ?? "", ...(name.source === "auto" ? { autoTitle: true } : {}) }) + "\n";
  }

  async setup(): Promise<void> {
    this.root = await realpath(await mkdtemp(join(tmpdir(), "pi-catalogue-index-")));
    await mkdir(join(this.root, "sessions"));
    await mkdir(join(this.root, "project"));
    const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
    vi.mocked(createReadStream).mockImplementation((path, options) => {
      const id = [...this.records.keys()].find(id => this.path(id) === path);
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
    vi.mocked(createReadStream).mockReset();
    if (this.root) await rm(this.root, { recursive: true, force: true });
  }

  async saveSession(id: string, name: SessionNameInfo): Promise<void> {
    const cwd = join(this.root, "project");
    await writeFile(this.path(id), JSON.stringify({ type: "session", version: 3, id, cwd, timestamp: new Date(0).toISOString() }) + "\n" + this.nameEntry(name));
    // Exact representable timestamp makes equal-mtime replacement meaningful,
    // rather than accidentally invalidating on Date's millisecond truncation.
    await utimes(this.path(id), 1700000000, 1700000000);
    this.records.set(id, { path: this.path(id), id, cwd, created: new Date(0), modified: new Date(1), messageCount: 1, firstMessage: `First message ${id}` });
  }

  async refresh(): Promise<void> {
    const task = this.service.catalogue().then(value => { this.catalogue = value; });
    this.pending.add(task);
    try { await task; } finally { this.pending.delete(task); }
  }

  async restartService(): Promise<void> {
    this.service = new ProjectSessionService({ listAll: async () => [...this.records.values()] },
      join(this.root, "sessions"), { forDirectory: async () => undefined },
      new ProjectMetadataStore(join(this.root, "metadata", "projects.json")), "");
  }

  async shouldShowName(id: string, name: SessionNameInfo): Promise<void> {
    const session = this.catalogue.projects.flatMap(project => project.sessions).find(session => session.id === id);
    expect(session).toMatchObject({ title: name.name || `First message ${id}`, nameSource: name.source });
    expect(session?.name).toBe(name.name);
  }

  async shouldReadNameTranscripts(count: number): Promise<void> {
    expect(this.reads).toBe(count);
    this.reads = 0;
  }

  async appendName(id: string, name: SessionNameInfo): Promise<void> {
    await appendFile(this.path(id), this.nameEntry(name));
  }

  async replacePreservingSizeAndMtime(id: string, name: SessionNameInfo): Promise<void> {
    const path = this.path(id);
    const before = await stat(path);
    const original = await readFile(path, "utf8");
    const replacement = original.split("\n")[0] + "\n" + this.nameEntry(name);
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
    this.records.delete(id);
  }

  async shouldOmitSession(id: string): Promise<void> {
    expect(this.catalogue.projects.flatMap(project => project.sessions).some(session => session.id === id)).toBe(false);
  }

  async damageIndex(mode: "missing" | "corrupt" | "unwritable"): Promise<void> {
    await rm(this.indexPath, { recursive: true, force: true });
    if (mode === "missing") return;
    await mkdir(join(this.root, "metadata"), { recursive: true });
    if (mode === "corrupt") await writeFile(this.indexPath, "not valid JSON");
    else await mkdir(this.indexPath); // Deterministic read/rename failure, even under root.
  }

  async failNextNameRead(id: string): Promise<void> { this.failId = id; }

  async pauseNextNameRead(id: string): Promise<void> {
    this.pauseId = id;
    this.paused = new Promise(resolve => { this.signalPaused = resolve; });
    this.gate = new Promise(resolve => { this.release = resolve; });
  }
  async waitForPausedRead(): Promise<void> { await this.paused; }
  async resumeNameRead(): Promise<void> { this.release!(); }
}
