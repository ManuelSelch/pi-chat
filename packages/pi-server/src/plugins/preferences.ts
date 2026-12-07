import { open, readFile, mkdir, rename, rm } from "node:fs/promises";
import { dirname } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { idSchema } from "@manuelselch/pi-sdk/protocol";

const preferencesSchema = z.record(idSchema, z.boolean());
export type PluginPreferences = Record<string, boolean>;

/** Dedicated server-instance desired state; never reads or writes Pi session settings. */
export class PluginPreferenceStore {
  private pending: Promise<void> = Promise.resolve();
  constructor(private readonly path: string) {}

  async load(): Promise<PluginPreferences> {
    try {
      return preferencesSchema.parse(JSON.parse(await readFile(this.path, "utf8")));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
      throw new Error("Unable to read plugin preferences; existing data was not changed.", { cause: error });
    }
  }

  /** Merge, rather than replace, so preferences for absent catalog IDs survive. */
  save(preferences: PluginPreferences): Promise<void> {
    const changes = preferencesSchema.parse(preferences);
    const write = this.pending.then(async () => {
      // Always validate the existing file, including when save is called before load.
      const merged = { ...await this.load(), ...changes };
      await mkdir(dirname(this.path), { recursive: true });
      const temporary = `${this.path}.${randomUUID()}.tmp`;
      try {
        const file = await open(temporary, "wx", 0o600);
        try {
          await file.writeFile(`${JSON.stringify(merged, null, 2)}\n`, "utf8");
          await file.sync();
        } finally { await file.close(); }
        await rename(temporary, this.path);
      } finally { await rm(temporary, { force: true }); }
    });
    this.pending = write.catch(() => {});
    return write;
  }
}
