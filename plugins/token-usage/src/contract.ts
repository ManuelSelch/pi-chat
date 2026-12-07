import { z } from "zod";
import { defineRemoteContract } from "@manuelselch/pi-sdk/plugins";

export const usageTotalsSchema = z.object({
  input: z.number().nonnegative(),
  output: z.number().nonnegative(),
  cacheRead: z.number().nonnegative(),
  cacheWrite: z.number().nonnegative(),
  reasoning: z.number().nonnegative(),
  cost: z.number().nonnegative(),
  calls: z.number().int().nonnegative(),
}).strict();

export const usageSeriesSchema = z.object({
  key: z.string(),
  label: z.string(),
  sublabel: z.string().optional(),
  color: z.string(),
  tokens: z.array(z.number().nonnegative()),
  cost: z.array(z.number().nonnegative()),
}).strict();

const dimensionSeriesSchema = z.object({
  model: z.array(usageSeriesSchema),
  provider: z.array(usageSeriesSchema),
  project: z.array(usageSeriesSchema),
}).strict();

const seriesTotalSchema = z.object({
  model: z.number().int().nonnegative(),
  provider: z.number().int().nonnegative(),
  project: z.number().int().nonnegative(),
}).strict();

export const rangeViewSchema = z.object({
  totals: usageTotalsSchema,
  buckets: z.array(z.string()),
  seriesTotal: seriesTotalSchema,
  series: dimensionSeriesSchema,
}).strict();

export const usageSnapshotSchema = z.object({
  ranges: z.object({
    today: rangeViewSchema,
    "7d": rangeViewSchema,
    "30d": rangeViewSchema,
    all: rangeViewSchema,
  }).strict(),
  meta: z.object({
    sessionCount: z.number().int().nonnegative(),
    mainSessionCount: z.number().int().nonnegative(),
    subagentSessionCount: z.number().int().nonnegative(),
    currentStreak: z.number().int().nonnegative(),
    generatedAt: z.number(),
  }).strict(),
}).strict();

const errorSchema = z.object({
  ok: z.literal(false),
  error: z.object({ code: z.literal("scanFailed"), message: z.string() }),
});
const result = <T extends z.ZodType>(value: T) => z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), value }),
  errorSchema,
]);

export const tokenUsageContract = defineRemoteContract({
  id: "token-usage",
  version: 1,
  methods: {
    snapshot: {
      input: z.object({ refresh: z.boolean() }).strict(),
      output: result(usageSnapshotSchema),
    },
  },
});

export type UsageSnapshot = z.infer<typeof usageSnapshotSchema>;
export type RangeView = z.infer<typeof rangeViewSchema>;
export type UsageSeries = z.infer<typeof usageSeriesSchema>;
export type UsageTotals = z.infer<typeof usageTotalsSchema>;
