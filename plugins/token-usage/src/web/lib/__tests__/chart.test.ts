import { describe, expect, it } from "vitest";
import { axisIndices, lineGeometry, stackedAreaGeometry } from "../chart.js";

describe("stackedAreaGeometry", () => {
  it("uses shared smooth boundaries and spans both plot edges", () => {
    const chart = stackedAreaGeometry([
      { key: "a", label: "A", color: "red", values: [10, 0, 20] },
      { key: "b", label: "B", color: "blue", values: [0, 10, 5] },
    ], 3);

    expect(chart.totals).toEqual([10, 10, 25]);
    expect(chart.layers.map((layer) => layer.key)).toEqual(["b", "a"]);
    expect(chart.layers[0]?.line).toContain("C");
    expect(chart.layers[1]?.area).toContain("700,6");
    expect(chart.layers.every((layer) => !/NaN|Infinity/.test(layer.area))).toBe(true);
    expect(chart.hits).toEqual([
      { x: 0, width: 175 }, { x: 175, width: 350 }, { x: 525, width: 175 },
    ]);
  });

  it("shows a single bucket across the full width", () => {
    const chart = stackedAreaGeometry([{ key: "a", label: "A", color: "red", values: [10] }], 1);

    expect(chart.layers[0]?.line).toContain("700,6");
    expect(chart.hits).toEqual([{ x: 0, width: 700 }]);
  });

  it("handles empty and zero-valued ranges without invalid paths", () => {
    expect(stackedAreaGeometry([], 0)).toEqual({ totals: [], layers: [], hits: [] });
    const chart = stackedAreaGeometry([{ key: "a", label: "A", color: "red", values: [0, 0] }], 2);

    expect(chart.totals).toEqual([0, 0]);
    expect(chart.layers[0]?.area).not.toMatch(/NaN|Infinity/);
  });
});

describe("lineGeometry", () => {
  it("smooths each observed run without joining missing buckets", () => {
    const chart = lineGeometry([
      { key: "a", label: "A", color: "red", values: [0, 25, null, 50, 20, null, 5] },
      { key: "b", label: "B", color: "blue", values: [0, 0, null, 25, 30, null, null] },
    ], 7, true);

    expect(chart.maximum).toBe(50);
    expect(chart.layers[0]?.line.match(/M/g)).toHaveLength(2);
    expect(chart.layers[0]?.line.match(/C/g)).toHaveLength(2);
    expect(chart.layers[0]?.line).not.toMatch(/NaN|Infinity/);
    expect(chart.layers[0]?.dots).toHaveLength(5);
    expect(chart.layers[0]?.dots.at(-1)?.x).toBe(700);
  });
});

describe("axisIndices", () => {
  it("shows all seven weekdays and sparse labels for longer histories", () => {
    expect(axisIndices("7d", 7)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(axisIndices("30d", 30)).toEqual([0, 14, 29]);
    expect(axisIndices("all", 150)).toEqual([0, 74, 149]);
  });

  it("shows hourly anchors and handles short histories", () => {
    expect(axisIndices("today", 24)).toEqual([0, 6, 12, 18, 23]);
    expect(axisIndices("all", 1)).toEqual([0]);
    expect(axisIndices("all", 0)).toEqual([]);
  });
});
