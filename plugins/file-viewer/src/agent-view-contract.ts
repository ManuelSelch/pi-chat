import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";
import { idSchema } from "@manuelselch/pi-sdk/protocol";

const viewId = z.uuid();
export const openFileInput = z.object({
  path: z.string().min(1).max(4096).refine(value => !/[\u0000-\u001f\u007f]/.test(value), "Invalid path"),
  line: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
});
const action = z.discriminatedUnion("kind", [openFileInput.extend({ kind: z.literal("open") }), z.object({ kind: z.literal("see") })]);
export const maxSelectionCharacters = 4_000;
const response = z.discriminatedUnion("kind", [
  z.object({ kind: z.enum(["opened", "denied", "noView", "openFailed", "noSelection"]) }),
  z.object({ kind: z.literal("selection"), text: z.string().min(1).max(maxSelectionCharacters) }),
]);
const call = z.object({ id: z.uuid(), action });
export type FilesAction = z.infer<typeof action>;
export type FilesCall = z.infer<typeof call>;
export type FilesAnswer = z.infer<typeof response>;

export const filesAgentViewContract = defineRemoteContract({
  id: "file-viewer.agent-view",
  version: 1,
  methods: {
    listen: { input: z.object({ sessionId: idSchema, viewId }), output: call.nullable() },
    complete: { input: z.object({ viewId, id: z.uuid(), answer: response }), output: z.boolean() },
    leave: { input: z.object({ viewId }), output: z.boolean() },
  },
});
