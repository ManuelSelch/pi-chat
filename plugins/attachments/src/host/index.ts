import { definePlugin } from "@manuelselch/pi-sdk/plugins";
import type { AttachmentReference, ImageContent } from "@manuelselch/pi-sdk/protocol";
import { attachmentsContract } from "../contract.js";
import { UploadStore } from "./upload-store.js";
import { AttachmentError } from "./image-validation.js";

export interface AttachmentServices {
  sessionKey(sessionId: string): Promise<string>;
  readMessageImage(sessionId: string, messageId: string, index: number): Promise<ImageContent>;
}

export function createAttachmentsPlugin(services: AttachmentServices, store = new UploadStore()) {
  async function safely<T>(action: () => Promise<T>) {
    try { return { ok: true as const, value: await action() }; }
    catch (error) { return { ok: false as const, error: error instanceof AttachmentError ? error.message : "Attachment operation failed. Check the connection and try again." }; }
  }
  const plugin = definePlugin({
    id: "attachments", provides: [attachmentsContract],
    host: () => ({ async setup(ctx) {
      await store.cleanup();
      ctx.provide(attachmentsContract, {
        upload: input => safely(async () => store.upload(await services.sessionKey(input.sessionId), input)),
        remove: input => safely(async () => { await store.remove(await services.sessionKey(input.sessionId), input.id); return {}; }),
        read: input => safely(() => services.readMessageImage(input.sessionId, input.messageId, input.index)),
      });
    } }),
  });
  return {
    plugin,
    resolve: async (sessionId: string, references: readonly AttachmentReference[]) => store.resolve(await services.sessionKey(sessionId), references),
  };
}
export { UploadStore } from "./upload-store.js";
export * from "../contract.js";
