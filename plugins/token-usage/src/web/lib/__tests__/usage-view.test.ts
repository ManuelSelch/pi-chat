import { describe, expect, it } from "vitest";
import type { RangeView, UsageSeries } from "../../../contract.js";
import { chartHeading, collapseRows, collapseSeries } from "../usage-view.js";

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

describe("chartHeading", () => {
  it.each([
    ["today", "Today"],
    ["7d", "Last 7 days"],
    ["30d", "Last 30 days"],
    ["all", "All time"],
  ] as const)("identifies the %s range without implying a bucket size", (range, label) => {
    expect(chartHeading(range, false, 5)).toBe(label);
    expect(chartHeading(range, true, 5)).toBe(`${label} (top 4)`);
  });
});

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
  it.each(["tokens", "cost"] as const)("keeps hovered row identities and colours aligned with the %s chart", (metric) => {
    const source = view([
      ...Array.from({ length: 5 }, (_, index) => ({ ...series(`p${index}`, [100 - index * 10, 0], [10 - index, 0]), color: `color-${index}` })),
      { ...series("purple", [0, 20], [0, 2]), color: "purple" },
    ], 6);
    const charts = collapseSeries(source, "project", metric, 5);

    const rows = collapseRows(source, "project", 5, 1, metric);

    expect(rows.map((row) => row.key).sort()).toEqual(charts.map((entry) => entry.key).sort());
    expect(rows.find((row) => row.key === "purple")).toBeUndefined();
    expect(rows.find((row) => row.key === "__other__")).toMatchObject({ total: 20, cost: 2 });
    for (const row of rows) expect(row.color).toBe(charts.find((entry) => entry.key === row.key)?.color);
    expect(rows.reduce((total, row) => total + row.total, 0)).toBe(20);
  });


  it("uses only the active bucket for tokens, cost, ranking and shares", () => {
    const source = view([series("a", [100, 1], [10, 0.1]), series("b", [2, 20], [0.2, 2])], 2);

    const result = collapseRows(source, "project", 8, 1);

    expect(result.map((row) => row.key)).toEqual(["b", "a"]);
    expect(result[0]).toMatchObject({ total: 20, cost: 2 });
    expect(result[0]?.share).toBeCloseTo(20 / 21);
    expect(collapseRows(source, "project", 8)[0]).toMatchObject({ key: "a", total: 101, cost: 10.1 });
  });

  it("preserves server Other and the client tail in a hovered bucket", () => {
    const source = view([series("a", [100, 10]), series("b", [20, 2]), series("c", [30, 3]), series("__other__", [50, 5])], 20);

    const result = collapseRows(source, "project", 2, 1);

    expect(result.map((row) => row.total)).toEqual([10, 10]);
    expect(result[1]).toMatchObject({ label: "Other (19)", share: 0.5 });
  });

  it("keeps shares finite in an empty bucket", () => {
    const result = collapseRows(view([series("a", [10, 0])], 1), "project", 8, 1);

    expect(result[0]).toMatchObject({ total: 0, cost: 0, share: 0 });
  });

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
