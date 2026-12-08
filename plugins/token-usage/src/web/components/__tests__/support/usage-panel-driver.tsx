import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, vi } from "vitest";
import { aggregateUsage, type UsagePoint } from "../../../../domain/aggregate.js";
import { useUsage } from "../../../hooks/use-usage.js";
import { formatCost } from "../../../lib/format.js";
import { UsagePanel } from "../../UsagePanel.js";

export class UsagePanelDriver {
  open() {
    const now = new Date(2026, 11, 7, 18).getTime();
    const point = (day: number, hour: number, model: string, input: number): UsagePoint => ({
      timestamp: new Date(2026, 11, day, hour).getTime(), provider: "provider", model, cwd: "/project",
      usage: { input, output: 0, cacheRead: 0, cacheWrite: 0, reasoning: 0, cost: input / 100, calls: 1 },
    });
    const value = aggregateUsage([
      point(7, 10, "alpha", 100), point(7, 11, "alpha", 200), point(7, 11, "beta", 300),
      point(6, 10, "alpha", 400), point(-33, 10, "beta", 500),
    ], { sessionCount: 1, mainSessionCount: 1, subagentSessionCount: 0 }, now);
    vi.mocked(useUsage).mockReturnValue({ state: { status: "ready", value }, refresh: vi.fn() });
    render(<MantineProvider env="test"><UsagePanel /></MantineProvider>);
  }

  chooseRange(label: string) { fireEvent.click(screen.getByRole("radio", { name: label })); }
  chooseDimension(label: string) { fireEvent.click(screen.getByRole("radio", { name: label })); }
  chooseMetric(label: string) { fireEvent.click(screen.getByRole("radio", { name: label })); }
  hoverBucket(index: number) { fireEvent.mouseEnter(this.bucket(index)); }
  focusBucket(index: number) { fireEvent.focus(this.bucket(index)); }
  blurBucket(index: number) { fireEvent.blur(this.bucket(index)); }
  leaveChart() { fireEvent.mouseLeave(this.chart()); }
  clickBucket(index: number) { fireEvent.click(this.bucket(index)); }
  latestBucket() { return this.chart().querySelectorAll("[data-bucket-index]").length - 1; }

  shouldSelectRange(label: string) { expect((screen.getByRole("radio", { name: label }) as HTMLInputElement).checked).toBe(true); }
  shouldShowAreasOnly() {
    const chart = this.chart();
    expect(chart.querySelector("path")?.getAttribute("d")).toContain("C");
    expect(screen.queryByRole("radio", { name: "Bars" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Areas" })).toBeNull();
    expect(chart.querySelector("line")).toBeNull();
  }
  shouldShowHeading(label: string) { expect(screen.getByText(label)).toBeTruthy(); }
  shouldShowRow(label: string, tokens: string, cost: number) {
    const region = screen.getByRole("region", { name: "Usage breakdown" });
    const row = within(region).getByText(label).closest("li")!;
    expect(within(row).getByText(tokens)).toBeTruthy();
    expect(within(row).getByText(formatCost(cost))).toBeTruthy();
  }
  shouldShowReadout(value: string) {
    expect(within(screen.getByRole("status", { name: "Chart total" })).getByText(value)).toBeTruthy();
  }
  shouldShowWeekdays() {
    for (const day of ["Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon"]) expect(screen.getByText(day)).toBeTruthy();
  }
  shouldKeepFooterOutsideScroll() {
    const footer = screen.getByRole("contentinfo", { name: "Usage diagnostics" });
    const scroll = screen.getByRole("region", { name: "Usage content" });
    expect(scroll.contains(footer)).toBe(false);
    expect(footer.parentElement).toBe(scroll.parentElement);
    expect(footer.className).toContain("shrink-0");
    expect(scroll.className).toContain("overflow-auto");
  }
  private chart() { return screen.getByRole("group", { name: "Usage as stacked areas" }); }
  private bucket(index: number) {
    const bucket = this.chart().querySelector(`[data-bucket-index="${index}"]`);
    if (!bucket) throw new Error(`Missing usage bucket ${index}`);
    return bucket;
  }
}
