import type { AttachmentReference } from "@manuelselch/pi-sdk/protocol";
import type { ComposerFile } from "@manuelselch/pi-sdk/plugins";
import { MAX_IMAGE_BYTES, MAX_BATCH_BYTES, type UploadedImage } from "../../contract.js";

export interface DraftImage {
  readonly id: string;
  readonly file: ComposerFile;
  readonly url: string;
  readonly status: "uploading" | "ready" | "error";
  readonly reference?: AttachmentReference;
  readonly error?: string;
}
export interface AttachmentDraft { readonly items: readonly DraftImage[]; readonly error?: string }
const EMPTY: AttachmentDraft = { items: [] };
export interface UploadClient {
  upload(sessionId: string, file: ComposerFile): Promise<UploadedImage>;
  remove(sessionId: string, id: string): Promise<void>;
}
export interface PreviewURLs { create(file: ComposerFile): string; revoke(url: string): void }

/** Page-lifetime drafts. Every completion targets its captured draft, never the current tab. */
export class AttachmentDrafts {
  private readonly drafts = new Map<string, AttachmentDraft>();
  private readonly listeners = new Set<() => void>();
  private readonly owners = new Map<string, string>();
  private disposed = false;
  constructor(private readonly client: UploadClient, private readonly urls: PreviewURLs) {}
  snapshot = (key: string): AttachmentDraft => this.drafts.get(key) ?? EMPTY;
  hasSessionDraft = (sessionId: string): boolean => [...this.drafts.values()].some(draft => draft.items.some(item => this.owners.get(item.id) === sessionId));
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  private set(key: string, draft: AttachmentDraft) { this.drafts.set(key, draft); for (const listener of this.listeners) listener(); }

  add(key: string, sessionId: string, files: readonly ComposerFile[]): void {
    if (this.disposed) return;
    const previous = this.snapshot(key);
    if (previous.items.length + files.length > 4 || previous.items.reduce((size, item) => size + item.file.size, 0) + files.reduce((size, file) => size + file.size, 0) > MAX_BATCH_BYTES) {
      this.set(key, { ...previous, error: "Attach up to four images, totaling less than 8 MB." }); return;
    }
    const items: DraftImage[] = [];
    let error: string | undefined;
    for (const file of files) {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) { error = "Choose a PNG, JPEG or WebP image."; continue; }
      if (!file.size || file.size > MAX_IMAGE_BYTES) { error = "Images must be smaller than 5 MB."; continue; }
      const id = crypto.randomUUID();
      this.owners.set(id, sessionId);
      items.push({ id, file, url: this.urls.create(file), status: "uploading" });
    }
    this.set(key, { items: [...previous.items, ...items], error });
    for (const item of items) void this.upload(key, sessionId, item);
  }

  retry(key: string, sessionId: string, id: string): void {
    const item = this.snapshot(key).items.find(item => item.id === id);
    if (!item || item.status !== "error") return;
    this.owners.set(id, sessionId);
    const pending = { ...item, status: "uploading" as const, error: undefined };
    this.set(key, { items: this.snapshot(key).items.map(value => value.id === id ? pending : value) });
    void this.upload(key, sessionId, pending);
  }

  remove(key: string, id: string): void {
    const item = this.snapshot(key).items.find(item => item.id === id);
    if (!item) return;
    this.urls.revoke(item.url);
    this.set(key, { items: this.snapshot(key).items.filter(value => value.id !== id) });
    if (item.reference) void this.client.remove(this.owners.get(id)!, item.reference.id).catch(() => {});
    this.owners.delete(id);
  }

  delivered(key: string, references: readonly AttachmentReference[]): void {
    const ids = new Set(references.filter(ref => ref.provider === "attachments").map(ref => ref.id));
    for (const item of this.snapshot(key).items) if (item.reference && ids.has(item.reference.id)) this.remove(key, item.id);
  }

  private async upload(key: string, sessionId: string, item: DraftImage): Promise<void> {
    try {
      const uploaded = await this.client.upload(sessionId, item.file);
      if (this.disposed || !this.snapshot(key).items.includes(item)) {
        void this.client.remove(sessionId, uploaded.id).catch(() => {}); return;
      }
      this.set(key, { ...this.snapshot(key), items: this.snapshot(key).items.map(value => value === item ? { ...item, status: "ready", reference: { provider: "attachments", id: uploaded.id } } : value) });
    } catch (error) {
      if (this.disposed || !this.snapshot(key).items.includes(item)) return;
      this.set(key, { ...this.snapshot(key), items: this.snapshot(key).items.map(value => value === item ? { ...item, status: "error", error: error instanceof Error ? error.message : "Upload failed. Retry." } : value) });
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const draft of this.drafts.values()) for (const item of draft.items) this.urls.revoke(item.url);
    this.listeners.clear();
  }
}
