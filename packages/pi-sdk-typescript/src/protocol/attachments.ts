import { z } from "zod";

/** References are resolved by the embedding host, never interpreted as file paths. */
export const attachmentReferenceSchema = z.object({ provider: z.string().min(1).max(128), id: z.string().min(1).max(128) });
export type AttachmentReference = z.infer<typeof attachmentReferenceSchema>;
export const messageImageSchema = z.object({ index: z.number().int().nonnegative(), mimeType: z.enum(["image/png", "image/jpeg", "image/webp", "image/gif"]) });
export type MessageImage = z.infer<typeof messageImageSchema>;
export const imageContentSchema = z.object({ type: z.literal("image"), mimeType: messageImageSchema.shape.mimeType, data: z.string().min(1).max(14_000_000) });
export type ImageContent = z.infer<typeof imageContentSchema>;
