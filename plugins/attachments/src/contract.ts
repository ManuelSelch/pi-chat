import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";
import { imageContentSchema } from "@manuelselch/pi-sdk/protocol";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_BATCH_BYTES = 8 * 1024 * 1024;
export const uploadInputSchema = z.object({
  sessionId: z.string().min(1).max(128),
  name: z.string().max(255),
  mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
  data: z.string().min(1).max(Math.ceil(MAX_IMAGE_BYTES / 3) * 4),
});
export const uploadSchema = z.object({ id: z.uuid(), mimeType: uploadInputSchema.shape.mimeType, size: z.number().int().positive() });
const errorSchema = z.object({ ok: z.literal(false), error: z.string() });
const result = <T extends z.ZodType>(value: T) => z.union([z.object({ ok: z.literal(true), value }), errorSchema]);
export const attachmentsContract = defineRemoteContract({
  id: "attachments", version: 1,
  methods: {
    upload: { input: uploadInputSchema, output: result(uploadSchema) },
    remove: { input: z.object({ sessionId: z.string().min(1).max(128), id: z.uuid() }), output: result(z.object({})) },
    read: { input: z.object({ sessionId: z.string().min(1).max(128), messageId: z.string().min(1).max(128), index: z.number().int().nonnegative().max(99) }), output: result(imageContentSchema) },
  },
});
export type UploadedImage = z.infer<typeof uploadSchema>;
