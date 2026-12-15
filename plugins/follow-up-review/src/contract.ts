import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";
import { z } from "zod";

export const sections = ["expected", "observed", "coverage", "prevention"] as const;
const source = z.object({
  kind: z.string().max(100),
  source: z.string().startsWith("file:///").max(4096),
  quote: z.string().max(960),
}).strict();
const packet = z.object({ role: z.enum(["user", "assistant", "toolResult"]), text: z.string().max(960) }).strict();
const candidate = z.object({ id: z.string(), evidence: z.array(source).min(1).max(8), jevPacket: z.array(packet).min(1).max(7) }).strict();
export const batch = z.object({
  version: z.literal(1), worktree: z.string(), model: z.string(), provider: z.enum(["openrouter", "typesafe"]),
  eligible: z.number().int().nonnegative(), cases: z.array(candidate).max(40),
}).strict();
const claim = z.object({ text: z.string().max(1200), inferred: z.boolean(), sources: z.array(z.number().int().positive()).min(1).max(5) }).strict();
const explanation = z.object({ title: z.string().max(240), expected: claim, observed: claim, coverage: claim, prevention: claim }).strict();
const card = z.object({ id: z.string(), evidence: z.array(source).max(8), explanation: explanation.nullable() }).strict();
export const cards = z.array(card).max(5);
const scope = z.object({ sessionId: z.string().min(1) });
const job = scope.extend({ jobId: z.uuid() }).strict();
const failure = z.object({ ok: z.literal(false), message: z.string() }).strict();
function result<T extends z.ZodType>(value: T) {
  return z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), value }).strict(), failure]);
}
const jobState = z.discriminatedUnion("status", [
  z.object({ status: z.literal("running") }).strict(),
  z.object({ status: z.literal("failed"), message: z.string() }).strict(),
  z.object({ status: z.literal("ready"), cards }).strict(),
]);
const preview = z.object({ jobId: z.uuid().nullable(), batch }).strict();

export const reviewContract = defineRemoteContract({
  id: "follow-up-review", version: 1,
  methods: {
    prepare: { input: scope.strict(), output: result(preview) },
    approve: { input: job, output: result(jobState) },
    cancel: { input: job, output: result(z.null()) },
    status: { input: job, output: result(jobState) },
  },
});

export type Batch = z.infer<typeof batch>;
export type Card = z.infer<typeof card>;
export type Claim = z.infer<typeof claim>;
export type Preview = z.infer<typeof preview>;
export type JobState = z.infer<typeof jobState>;
