import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";
import { idSchema } from "@manuelselch/pi-sdk/protocol";
import { z } from "zod";

const session = z.object({ sessionId: idSchema }).strict();
const target = session.extend({ id: z.string().min(1).max(80) });
const widget = z.object({
  id: z.string(), name: z.string(),
  status: z.enum(["stopped", "starting", "ready", "stopping", "failed"]),
  url: z.string().nullable(), error: z.string().nullable(),
});
const details = z.object({ command: z.string(), cwd: z.string(), address: z.string(), logs: z.string() });

const archiveResult = z.discriminatedUnion("status", [
  z.object({ status: z.literal("unavailable") }),
  z.object({ status: z.literal("archiveFailed") }),
  z.object({ status: z.literal("archived"), stopped: z.boolean() }),
]);

export const projectWidgetContract = defineRemoteContract({
  id: "browser.project-widgets",
  version: 1,
  methods: {
    list: { input: session, output: z.object({ widgets: z.array(widget), error: z.string().optional() }) },
    start: { input: target, output: z.boolean() },
    stop: { input: target, output: z.boolean() },
    details: { input: target, output: details.nullable() },
    "can-stop-on-archive": { input: session, output: z.boolean() },
    "archive-and-stop": { input: session, output: archiveResult },
  },
});

export type ProjectWidgetArchiveResult = z.infer<typeof archiveResult>;
export type ProjectWidget = z.infer<typeof widget>;
export type ProjectWidgetDetails = z.infer<typeof details>;
export type ProjectWidgetTarget = z.infer<typeof target>;
