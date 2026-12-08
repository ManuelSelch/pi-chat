import type { ChartSeries } from "./usage-view.js";

export type UsageRange = "today" | "7d" | "30d" | "all";

interface Point { x: number; y: number }

/** Identical easing on every boundary prevents crossing, negative bands and overshoot. */
function boundary(points: readonly Point[]): string {
  const first = points[0];
  if (!first) return "";
  let path = `M${first.x},${first.y}`;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1]!;
    const current = points[index]!;
    const third = (current.x - previous.x) / 3;
    path += ` C${previous.x + third},${previous.y} ${current.x - third},${current.y} ${current.x},${current.y}`;
  }
  return path;
}

export function axisIndices(range: UsageRange, count: number): number[] {
  if (!count) return [];
  if (range === "today") return [...new Set([0, 6, 12, 18, count - 1].filter((index) => index < count))];
  if (count <= 7) return Array.from({ length: count }, (_, index) => index);
  return [0, Math.floor((count - 1) / 2), count - 1];
}

function hitRanges(count: number) {
  const x = (index: number) => index / Math.max(count - 1, 1) * 700;
  return Array.from({ length: count }, (_, index) => {
    const left = index === 0 ? 0 : (x(index - 1) + x(index)) / 2;
    const right = index === count - 1 ? 700 : (x(index) + x(index + 1)) / 2;
    return { x: left, width: right - left };
  });
}

/**
 * Independent lines for series whose values must not be stacked, such as model time
 * and tool time: they share one work scale instead of adding up to a wall-clock total.
 */
export function lineGeometry(series: readonly ChartSeries[], count: number) {
  const maximum = Math.max(1, ...series.flatMap(entry => entry.values));
  const x = (index: number) => index / Math.max(count - 1, 1) * 700;
  const y = (value: number) => 140 - value / maximum * 134;
  const points = (values: number[]): Point[] => count === 1
    ? [{ x: 0, y: y(values[0] ?? 0) }, { x: 700, y: y(values[0] ?? 0) }]
    : values.map((value, index) => ({ x: x(index), y: y(value) }));
  return {
    layers: series.map(entry => ({ key: entry.key, color: entry.color, area: "", line: boundary(points(entry.values)) })),
    hits: hitRanges(count),
  };
}

/** Coordinates are SVG viewBox units, independent of the panel's rendered width. */
export function stackedAreaGeometry(series: readonly ChartSeries[], count: number) {
  const totals = Array.from({ length: count }, (_, index) => series.reduce((sum, entry) => sum + (entry.values[index] ?? 0), 0));
  const maximum = Math.max(...totals, 1);
  const x = (index: number) => index / Math.max(count - 1, 1) * 700;
  const y = (value: number) => 140 - value / maximum * 134;
  const cumulative = new Array<number>(count).fill(0);
  const points = (values: number[]): Point[] => count === 1
    ? [{ x: 0, y: y(values[0]!) }, { x: 700, y: y(values[0]!) }]
    : values.map((value, index) => ({ x: x(index), y: y(value) }));
  const layers = [...series].reverse().map((entry) => {
    const bottom = points(cumulative);
    for (let index = 0; index < count; index++) cumulative[index] = cumulative[index]! + (entry.values[index] ?? 0);
    const line = boundary(points(cumulative));
    const base = boundary(bottom.reverse());
    return { key: entry.key, color: entry.color, line, area: count ? `${line} ${base.replace(/^M/, "L")} Z` : "" };
  });
  return { totals, layers, hits: hitRanges(count) };
}
