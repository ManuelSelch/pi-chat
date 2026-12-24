import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";

const count = z.number().int().nonnegative();
const counts = z.array(count);
const totals = z.object({ human: count, assistant: count, toolCalls: count, failed: count }).strict();
const scope = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("all") }).strict(),
  z.object({ kind: z.literal("session"), sessionPath: z.string().min(1) }).strict(),
  z.object({ kind: z.literal("project"), project: z.string() }).strict(),
]);
const range = z.enum(["today", "7d", "30d", "all"]);
const series = z.object({ key: z.string(), label: z.string(), color: z.string(), calls: counts, failed: counts }).strict();
/** Recorded execution time per bucket plus how many records carried none. */
const durations = z.object({ agent: counts, tool: counts, missingAgent: count, missingTool: count }).strict();
const amount = z.number().nonnegative().nullable();
const context = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("session"), calls: counts, peak: amount, cost: amount }).strict(),
  z.object({
    kind: z.literal("distribution"), sampled: count, median: amount, p90: amount, medianCost: amount,
    groups: z.array(z.string()).max(6),
    bands: z.array(z.object({ label: z.string(), count, medianCost: amount, counts }).strict()),
    trend: z.array(z.object({ count, mean: amount }).strict()),
  }).strict(),
]);
export const activitySnapshotSchema = z.object({
  buckets: z.array(z.string()), totals,
  tools: z.array(series), projects: z.array(series),
  messages: z.object({ human: counts, assistant: counts, toolCalls: counts }).strict(),
  durations, context,
  availableProjects: z.array(z.object({ key: z.string(), label: z.string() }).strict()),
  sessionCount: count, generatedAt: z.number(),
}).strict();
export const activityContract = defineRemoteContract({
  id: "token-usage.activity", version: 3,
  methods: { snapshot: {
    input: z.object({ refresh: z.boolean(), range, scope }).strict(),
    output: z.discriminatedUnion("ok", [
      z.object({ ok: z.literal(true), value: activitySnapshotSchema }).strict(),
      z.object({ ok: z.literal(false), error: z.object({ code: z.literal("scanFailed"), message: z.string() }).strict() }).strict(),
    ]),
  } },
});
export type ActivitySnapshot = z.infer<typeof activitySnapshotSchema>;
export type ActivityContext = z.infer<typeof context>;
export type ActivityTotals = z.infer<typeof totals>;
export type ActivityScope = z.infer<typeof scope>;
export type ActivityRange = z.infer<typeof range>;
