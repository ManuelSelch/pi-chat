import type { UsageTotals } from "../../contract.js";

export function totalTokens(totals: Pick<UsageTotals, "input" | "output" | "cacheRead" | "cacheWrite">): number {
  return totals.input + totals.output + totals.cacheRead + totals.cacheWrite;
}

export function cacheHitRate(totals: Pick<UsageTotals, "input" | "cacheRead" | "cacheWrite">): number {
  const denominator = totals.input + totals.cacheRead + totals.cacheWrite;
  return denominator > 0 ? totals.cacheRead / denominator : 0;
}

export function formatTokens(value: number): string {
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return `${Math.round(value)}`;
}

export function formatCost(value: number): string {
  if (value >= 1000) return `$${(value / 1000).toFixed(2)}k`;
  return `$${value.toFixed(2)}`;
}

export function formatCount(value: number): string {
  return value.toLocaleString("en-US");
}
