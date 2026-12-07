import { createAttachmentsPlugin, attachmentsContract, type AttachmentServices } from "../host/index.js";

export function createPlugin(services: AttachmentServices) {
  const { plugin, resolve } = createAttachmentsPlugin(services);
  return { plugin, rpcContracts: [attachmentsContract], resolveAttachments: resolve };
}
