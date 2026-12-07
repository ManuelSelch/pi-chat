import { describe, expect, it } from "vitest";
import type { RangeView, UsageSeries } from "../../../contract.js";
import { collapseRows, collapseSeries } from "../usage-view.js";

function series(key: string, tokens: number[], cost = tokens.map(() => 0)): UsageSeries {
  return { key, label: key, color: "#000", tokens, cost };
}

function view(project: UsageSeries[], seriesTotal: number): RangeView {
  return {
    totals: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: 0, calls: 0 },
    buckets: ["a", "b"],
    seriesTotal: { model: 0, provider: 0, project: seriesTotal },
    series: { model: [], provider: [], project },
  };
}

describe("collapseSeries", () => {
  it("keeps every series when the dimension fits", () => {
    const result = collapseSeries(view([series("a", [1, 2]), series("b", [1, 1])], 2), "project", "tokens", 5);

    expect(result.map((entry) => entry.key)).toEqual(["a", "b"]);
  });

  it("folds the tail into an honest Other chart", () => {
    const rows = Array.from({ length: 11 }, (_, index) => series(`p${index}`, [11 - index, 0]));
    const result = collapseSeries(view([...rows, series("__other__", [100, 0])], 20), "project", "tokens", 5);

    expect(result).toHaveLength(5);
    expect(result.at(-1)).toMatchObject({ key: "__other__", label: "Other (16)" });
    expect(result.at(-1)?.values).toEqual([sum(rows.slice(4).map((row) => row.tokens[0]!)) + 100, 0]);
  });

  it("keeps the server Other bucket when the dimension fits", () => {
    const result = collapseSeries(view([series("a", [1, 2]), series("__other__", [3, 0])], 1), "project", "tokens", 5);

    expect(result.map((entry) => entry.key)).toEqual(["a", "__other__"]);
  });
});

describe("collapseRows", () => {
  it("ranks rows and folds the tail", () => {
    const rows = Array.from({ length: 10 }, (_, index) => series(`p${index}`, [10 - index]));
    const result = collapseRows(view(rows, 10), "project", 8);

    expect(result).toHaveLength(8);
    expect(result[0]?.key).toBe("p0");
    expect(result.at(-1)?.key).toBe("__other__");
    expect(result.at(-1)?.share).toBeCloseTo(6 / 55);
  });
});

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
