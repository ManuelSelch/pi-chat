import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import type { AttachmentReference, ImageContent } from "@manuelselch/pi-sdk/protocol";
import { MAX_BATCH_BYTES, uploadInputSchema, type UploadedImage } from "../contract.js";
import { AttachmentError, validateImage } from "./image-validation.js";

const recordSchema = uploadInputSchema.omit({ sessionId: true }).extend({ createdAt: z.number(), size: z.number().int().positive() });
const TTL = 24 * 60 * 60 * 1000;

/** Staging only: Pi's own saved user messages retain sent image bytes. */
export class UploadStore {
  private readonly pendingUploads = new Map<string, Promise<void>>();
  constructor(private readonly root = join(homedir(), ".pi", "agent", "attachments", "uploads"), private readonly now = Date.now) {}

  private directory(sessionKey: string) { return join(this.root, createHash("sha256").update(sessionKey).digest("hex")); }
  private path(sessionKey: string, id: string) {
    if (!z.uuid().safeParse(id).success) throw new AttachmentError("Invalid attachment reference.");
    return join(this.directory(sessionKey), id + ".json");
  }

  async upload(sessionKey: string, input: { name: string; mimeType: string; data: string }): Promise<UploadedImage> {
    const previous = this.pendingUploads.get(sessionKey) ?? Promise.resolve();
    const result = previous.then(() => this.saveUpload(sessionKey, input));
    const settled = result.then(() => {}, () => {});
    this.pendingUploads.set(sessionKey, settled);
    try { return await result; }
    finally { if (this.pendingUploads.get(sessionKey) === settled) this.pendingUploads.delete(sessionKey); }
  }

  private async saveUpload(sessionKey: string, input: { name: string; mimeType: string; data: string }): Promise<UploadedImage> {
    const parsed = uploadInputSchema.omit({ sessionId: true }).safeParse(input);
    if (!parsed.success) throw new AttachmentError("Invalid image or image larger than 5 MB.");
    const bytes = validateImage(parsed.data.data, parsed.data.mimeType);
    await this.cleanupDirectory(this.directory(sessionKey));
    const files = await readdir(this.directory(sessionKey)).catch(() => [] as string[]);
    if (files.length >= 16) throw new AttachmentError("Too many staged images. Remove unused attachments first.");
    await mkdir(this.directory(sessionKey), { recursive: true, mode: 0o700 });
    const id = randomUUID();
    await writeFile(this.path(sessionKey, id), JSON.stringify({ ...parsed.data, createdAt: this.now(), size: bytes.length }), { flag: "wx", mode: 0o600 });
    return { id, mimeType: parsed.data.mimeType, size: bytes.length };
  }

  async resolve(sessionKey: string, references: readonly AttachmentReference[]): Promise<ImageContent[]> {
    if (!references.length || references.length > 4) throw new AttachmentError("Attach up to four images.");
    let total = 0;
    const images: ImageContent[] = [];
    for (const reference of references) {
      if (reference.provider !== "attachments") throw new AttachmentError("Unknown attachment provider.");
      let record: z.infer<typeof recordSchema>;
      try { record = recordSchema.parse(JSON.parse(await readFile(this.path(sessionKey, reference.id), "utf8"))); }
      catch { throw new AttachmentError("Attachment is unavailable. Remove it and attach the image again."); }
      if (this.now() - record.createdAt > TTL) throw new AttachmentError("Attachment expired. Remove it and attach the image again.");
      total += validateImage(record.data, record.mimeType).length;
      if (total > MAX_BATCH_BYTES) throw new AttachmentError("Attachments must total less than 8 MB.");
      images.push({ type: "image", mimeType: record.mimeType, data: record.data });
    }
    return images;
  }

  async remove(sessionKey: string, id: string): Promise<void> {
    const path = this.path(sessionKey, id);
    // Missing files are an idempotent success only within the correct scope.
    await readFile(path).catch(() => { throw new AttachmentError("Attachment is unavailable."); });
    await rm(path, { force: true });
  }

  async cleanup(): Promise<void> {
    const directories = await readdir(this.root).catch(() => [] as string[]);
    await Promise.all(directories.filter(name => /^[a-f0-9]{64}$/.test(name)).map(name => this.cleanupDirectory(join(this.root, name))));
  }

  private async cleanupDirectory(directory: string): Promise<void> {
    const files = await readdir(directory).catch(() => [] as string[]);
    await Promise.all(files.filter(name => /^[a-f0-9-]+\.json$/.test(name)).map(async name => {
      const path = join(directory, name);
      try {
        const record = recordSchema.parse(JSON.parse(await readFile(path, "utf8")));
        if (this.now() - record.createdAt > TTL) await rm(path, { force: true });
      } catch { await rm(path, { force: true }); }
    }));
  }
}
