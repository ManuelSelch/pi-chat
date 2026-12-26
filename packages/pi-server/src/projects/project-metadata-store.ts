import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import { z } from "zod";

const archiveSchema = z.object({
  path: z.string().min(1), id: z.string().min(1), cwd: z.string().min(1),
  archivedAt: z.number().finite().nonnegative(),
  repositoryPath: z.string().optional(), repositoryName: z.string().optional(), branch: z.string().optional(),
});
const metadataSchema = z.object({ version: z.literal(1), archives: z.array(archiveSchema), removedProjects: z.array(z.string().min(1)).default([]) });
export type ProjectMetadata = z.infer<typeof metadataSchema>;
export type ArchivedSession = ProjectMetadata["archives"][number];
export type ArchiveDescriptor = Omit<ArchivedSession, "archivedAt">;

/** Pi Chat metadata only: never changes the original Pi session files.
 * One writer per agent directory. Writes within this process are serialized.
 */
export class ProjectMetadataStore {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(readonly path = resolve(getAgentDir(), "pi-chat", "projects.json")) {}

  async read(): Promise<ProjectMetadata> {
    await this.pending.catch(() => undefined);
    return this.load();
  }

  rememberProject(path: string): Promise<void> {
    return this.update(data => { data.removedProjects = data.removedProjects.filter(removed => removed !== path); });
  }

  removeProject(path: string): Promise<void> {
    return this.update(data => {
      if (!data.removedProjects.includes(path)) data.removedProjects.push(path);
    });
  }

  archive(session: ArchiveDescriptor, archived: boolean): Promise<void> {
    return this.update(data => {
      const previous = data.archives.find(a => a.path === session.path && a.id === session.id);
      data.archives = data.archives.filter(a => a.path !== session.path);
      if (archived) data.archives.push({ ...session, archivedAt: previous?.archivedAt ?? Date.now() });
    });
  }

  /** Prepare all archives in one atomic write; rollback only these paths. */
  async prepareArchives(sessions: readonly ArchiveDescriptor[]): Promise<{ archives: ArchivedSession[]; rollback: () => Promise<void> }> {
    if (!sessions.length) return { archives: [], rollback: async () => {} };
    const paths = new Set(sessions.map(session => session.path));
    let previous: ArchivedSession[] = [];
    let archives: ArchivedSession[] = [];
    await this.update(data => {
      previous = data.archives.filter(record => paths.has(record.path));
      archives = sessions.map(session => previous.find(record => record.path === session.path && record.id === session.id)
        ?? { ...session, archivedAt: Date.now() });
      data.archives = [...data.archives.filter(record => !paths.has(record.path)), ...archives];
    });
    return { archives, rollback: () => this.update(data => {
      data.archives = [...data.archives.filter(record => !paths.has(record.path)), ...previous];
    }) };
  }

  private async load(): Promise<ProjectMetadata> {
    let content: string;
    try { content = await readFile(this.path, "utf8"); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { version: 1, archives: [], removedProjects: [] };
      throw new Error("Unable to read Pi Chat project metadata.", { cause: error });
    }
    try { return metadataSchema.parse(JSON.parse(content)); }
    catch (error) { throw new Error("Pi Chat project metadata is malformed or unsupported. Repair it before changing project or archive metadata.", { cause: error }); }
  }

  private update(change: (data: ProjectMetadata) => void): Promise<void> {
    const task = this.pending.catch(() => undefined).then(async () => {
      const data = await this.load();
      change(data);
      await mkdir(dirname(this.path), { recursive: true });
      const temporary = `${this.path}.${crypto.randomUUID()}.tmp`;
      try {
        await writeFile(temporary, JSON.stringify(data, null, 2) + "\n", { mode: 0o600, flag: "wx" });
        await rename(temporary, this.path);
      } finally { await rm(temporary, { force: true }); }
    });
    this.pending = task;
    return task;
  }
}
