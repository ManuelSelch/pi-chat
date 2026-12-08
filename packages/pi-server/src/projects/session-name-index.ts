import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type { SessionNameInfo } from "./catalogue-types.js";
import { scanSessionNameInfo } from "./pi-session-store.js";

const nameSchema = z.union([
  z.object({ source: z.literal("none") }).strict(),
  z.object({ source: z.enum(["auto", "manual"]), name: z.string().trim().min(1) }).strict(),
]);
const indexSchema = z.object({ version: z.literal(1), entries: z.array(z.object({
  path: z.string(), fingerprint: z.string(), info: nameSchema,
}).strict()) }).strict();
interface IndexEntry { path: string; fingerprint: string; info: SessionNameInfo }

async function fingerprint(path: string): Promise<string> {
  const file = await stat(path, { bigint: true });
  return [file.dev, file.ino, file.size, file.mtimeNs, file.ctimeNs].join(":");
}

/** Disposable title/provenance cache, scoped to one catalogue metadata directory.
 * Stat every listed file; only successful reads of a stable version are indexed.
 * Serialize scans within this instance; cross-process atomic replacement can
 * lose cache hits, but every entry is still validated against the transcript.
 */
export class SessionNameIndex {
  private entries = new Map<string, IndexEntry>();
  private loaded = false;
  private dirty = false;
  private pending: Promise<void> = Promise.resolve();
  constructor(private readonly path: string) {}

  readAll(paths: readonly string[]): Promise<Map<string, SessionNameInfo>> {
    const task = this.pending.then(() => this.collect(paths));
    this.pending = task.then(() => undefined, () => undefined);
    return task;
  }

  private async collect(paths: readonly string[]): Promise<Map<string, SessionNameInfo>> {
    if (!this.loaded) {
      try {
        const index = indexSchema.parse(JSON.parse(await readFile(this.path, "utf8")));
        this.entries = new Map(index.entries.map(entry => [entry.path, entry]));
      } catch { /* Missing, malformed or unreadable cache: rebuild from history. */ }
      this.loaded = true;
    }
    const retained = new Map<string, IndexEntry>();
    const names = new Map<string, SessionNameInfo>();
    for (const path of paths) {
      try {
        const before = await fingerprint(path);
        const cached = this.entries.get(path);
        if (cached?.fingerprint === before) {
          retained.set(path, cached);
          names.set(path, { ...cached.info });
          continue;
        }
        const info = await scanSessionNameInfo(path);
        names.set(path, info);
        // A concurrent append/replacement may have escaped the reader. Never
        // associate old/partial bytes with the new file version.
        if (before === await fingerprint(path)) retained.set(path, { path, fingerprint: before, info: { ...info } });
      } catch {
        names.set(path, { source: "none" });
        // Do not retain the old entry or cache this transient failure.
      }
    }
    this.dirty ||= retained.size !== this.entries.size || [...retained].some(([path, entry]) => entry !== this.entries.get(path));
    this.entries = retained;
    if (this.dirty) await this.persist();
    return names;
  }

  private async persist(): Promise<void> {
    const temporary = `${this.path}.${crypto.randomUUID()}.tmp`;
    try {
      await mkdir(dirname(this.path), { recursive: true });
      await writeFile(temporary, JSON.stringify({ version: 1, entries: [...this.entries.values()] }) + "\n", { mode: 0o600, flag: "wx" });
      await rename(temporary, this.path);
      this.dirty = false;
    } catch { /* Cache storage failure must not prevent catalogue discovery. */ }
    finally { await rm(temporary, { force: true }).catch(() => undefined); }
  }
}
