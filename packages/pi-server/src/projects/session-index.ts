import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import type { PersistedSessionRecord, SessionNameInfo } from "./catalogue-types.js";
import { scanSessionFile } from "./session-transcript.js";

const nameSchema = z.union([
  z.object({ source: z.literal("none") }).strict(),
  z.object({ source: z.enum(["auto", "manual"]), name: z.string().trim().min(1) }).strict(),
]);
const recordSchema = z.object({
  id: z.string(),
  cwd: z.string(),
  modified: z.number(),
  created: z.number().nullable(),
  messageCount: z.number().int().nonnegative(),
  firstMessage: z.string(),
}).strict();
const indexSchema = z.object({
  version: z.literal(1),
  entries: z.array(z.object({ path: z.string(), fingerprint: z.string(), record: recordSchema, name: nameSchema }).strict()),
}).strict();

interface CachedRecord {
  id: string;
  cwd: string;
  modified: number;
  created: number | null;
  messageCount: number;
  firstMessage: string;
}
interface IndexEntry { path: string; fingerprint: string; record: CachedRecord; name: SessionNameInfo }

/** Listing records and name/provenance extracted from the same transcript read. */
export interface SessionIndexResult {
  records: Map<string, PersistedSessionRecord>;
  names: Map<string, SessionNameInfo>;
}

const MAX_CONCURRENT_TRANSCRIPT_LOADS = 10;

async function fingerprint(path: string): Promise<string> {
  const file = await stat(path, { bigint: true });
  return [file.dev, file.ino, file.size, file.mtimeNs, file.ctimeNs].join(":");
}

function toCached(record: PersistedSessionRecord): CachedRecord {
  const created = record.created.getTime();
  return {
    id: record.id,
    cwd: record.cwd ?? "",
    modified: record.modified.getTime(),
    created: Number.isNaN(created) ? null : created,
    messageCount: record.messageCount,
    firstMessage: record.firstMessage ?? "",
  };
}

function fromCached(path: string, record: CachedRecord): PersistedSessionRecord {
  return {
    path,
    id: record.id,
    cwd: record.cwd,
    modified: new Date(record.modified),
    created: record.created === null ? new Date(Number.NaN) : new Date(record.created),
    messageCount: record.messageCount,
    firstMessage: record.firstMessage,
  };
}

/** Disposable listing + name cache, scoped to one catalogue metadata directory.
 * Stat every listed file; only successful reads of a stable version are indexed.
 * Serialize scans within this instance; cross-process atomic replacement can
 * lose cache hits, but every entry is still validated against the transcript.
 */
export class SessionIndex {
  private entries = new Map<string, IndexEntry>();
  private loaded = false;
  private dirty = false;
  private pending: Promise<void> = Promise.resolve();
  constructor(private readonly path: string) {}

  readAll(paths: readonly string[]): Promise<SessionIndexResult> {
    const task = this.pending.then(() => this.collect(paths));
    this.pending = task.then(() => undefined, () => undefined);
    return task;
  }

  private async collect(paths: readonly string[]): Promise<SessionIndexResult> {
    if (!this.loaded) {
      try {
        const index = indexSchema.parse(JSON.parse(await readFile(this.path, "utf8")));
        this.entries = new Map(index.entries.map(entry => [entry.path, entry]));
      } catch { /* Missing, malformed or unreadable cache: rebuild from history. */ }
      this.loaded = true;
    }
    const retained = new Map<string, IndexEntry>();
    const records = new Map<string, PersistedSessionRecord>();
    const names = new Map<string, SessionNameInfo>();
    await mapWithConcurrency(paths, MAX_CONCURRENT_TRANSCRIPT_LOADS, async (path) => {
      try {
        const before = await fingerprint(path);
        const cached = this.entries.get(path);
        if (cached?.fingerprint === before) {
          retained.set(path, cached);
          records.set(path, fromCached(path, cached.record));
          names.set(path, { ...cached.name });
          return;
        }
        const parsed = await scanSessionFile(path);
        if (!parsed) { names.set(path, { source: "none" }); return; }
        records.set(path, parsed.record);
        names.set(path, parsed.name);
        // A concurrent append/replacement may have escaped the reader. Never
        // associate old/partial bytes with the new file version.
        if (before === await fingerprint(path)) retained.set(path, { path, fingerprint: before, record: toCached(parsed.record), name: { ...parsed.name } });
      } catch {
        names.set(path, { source: "none" });
        // Do not retain the old entry or cache this transient failure.
      }
    });
    this.dirty ||= retained.size !== this.entries.size || [...retained].some(([path, entry]) => entry !== this.entries.get(path));
    this.entries = retained;
    if (this.dirty) await this.persist();
    return { records, names };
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

async function mapWithConcurrency<T>(items: readonly T[], limit: number, map: (item: T) => Promise<void>): Promise<void> {
  let nextIndex = 0;
  const worker = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      await map(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
}
