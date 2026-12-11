import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";

export const MAX_HISTORY_BYTES = 512 * 1024;
export const MAX_READ_BYTES = 64 * 1024;
export const MAX_INPUT_BYTES = 16 * 1024;
export const READ_WAIT_MS = 1000;
const session = z.object({ sessionId: z.string().min(1).max(128) }).strict();
const target = session.extend({ generation: z.string().min(1).max(128) }).strict();
export const terminalStateSchema = z.object({
  generation: z.string(), status: z.enum(["running", "stopped"]),
  cols: z.number().int().min(2).max(500), rows: z.number().int().min(1).max(300),
  exitCode: z.number().int().nullable(),
}).strict();
export const terminalErrorSchema = z.object({
  ok: z.literal(false), error: z.object({
    code: z.enum(["sessionUnavailable", "staleGeneration", "startFailed", "stopped", "invalidInput", "unavailable"]),
    message: z.string(),
  }).strict(),
}).strict();
const result = <T extends z.ZodType>(value: T) => z.union([z.object({ ok: z.literal(true), value }).strict(), terminalErrorSchema]);
export const terminalReadSchema = z.object({
  state: terminalStateSchema, data: z.string(), cursor: z.number().int().nonnegative(), endCursor: z.number().int().nonnegative(), historyGap: z.boolean(),
}).strict();
export const terminalContract = defineRemoteContract({
  id: "terminal", version: 1,
  methods: {
    open: { input: session, output: result(terminalStateSchema) },
    start: { input: target, output: result(terminalStateSchema) },
    stop: { input: target, output: result(terminalStateSchema) },
    restart: { input: target, output: result(terminalStateSchema) },
    write: { input: target.extend({ data: z.string().min(1).max(MAX_INPUT_BYTES) }).strict(), output: result(terminalStateSchema) },
    resize: { input: target.extend({ cols: terminalStateSchema.shape.cols, rows: terminalStateSchema.shape.rows }).strict(), output: result(terminalStateSchema) },
    read: { input: target.extend({ cursor: z.number().int().nonnegative(), wait: z.boolean() }).strict(), output: result(terminalReadSchema) },
  },
});
export type TerminalState = z.infer<typeof terminalStateSchema>;
export type TerminalRead = z.infer<typeof terminalReadSchema>;
export type TerminalFailure = z.infer<typeof terminalErrorSchema>;
export type TerminalResult<T> = { ok: true; value: T } | TerminalFailure;
