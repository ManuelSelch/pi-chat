import { MantineProvider, rem } from "@mantine/core";
import { act, fireEvent, render, screen, waitFor, within, type RenderResult } from "@testing-library/react";
import type { PiClient } from "@manuelselch/pi-sdk";
import type { ReactNode } from "react";
import type { PluginSidePanelProps, PluginUIHost } from "@manuelselch/pi-sdk/plugins";
import type { ActivityRange, ActivityScope } from "../../../../activity/contract.js";
import { ActivityContainer } from "../../../../activity/ui/ActivityContainer.js";
import { TokenUsageProvider } from "../../../stores/TokenUsageProvider.js";
import { activityPanelFixture, type DurationFixture } from "./activity-panel-fixture.js";
import { expect, vi } from "vitest";
import { aggregateUsage, type UsagePoint } from "../../../../domain/aggregate.js";
import { useUsage } from "../../../hooks/use-usage.js";
import { formatCost } from "../../../lib/format.js";
import { UsagePanel } from "../../UsagePanel.js";

const toolbar: PluginSidePanelProps<ReactNode> = {
  renderToolbar: actions => <div role="group" aria-label="Report toolbar">{actions}</div>,
  RefreshAction: ({ label, retryLabel, state, disabled, onRefresh }) =>
    <button aria-label={state === "error" ? retryLabel ?? label : label} disabled={disabled || state === "loading"} onClick={onRefresh}/>,
};

export class UsagePanelDriver {
  private activityMode = false;
  private activeSession: string | null = "runtime-current";
  private activityRender?: RenderResult;
  private appended = false;
  private includeSmallProjects = false;
  givenManyActiveProjects(): void { this.includeSmallProjects = true; }
  private nextScanFails = false;
  private activityHost?: PluginUIHost;
  private deferNextResponse = false;
  private releaseResponse?: () => void;
  private projectChoices?: { key: string; label: string }[];
  private durationKind: DurationFixture | null = null;
  private requestedProject?: string;

  async openActivity(state: "history" | "empty" | "loading" | "error" = "history"): Promise<void> {
    this.activityMode = true;
    this.nextScanFails = state === "error";
    this.activityHost = {
      connected: true, activeSessionId: this.activeSession, sessions: [], focusSession: () => {}, focusComposer: () => {},
      request: async invoke => invoke({
        getState: () => ({ sessions: {
          "runtime-current": { sessionPath: "/history/current.jsonl" },
          "runtime-sibling": { sessionPath: "/history/sibling.jsonl" },
        }, inventory: [] }),
        plugin: () => ({ snapshot: async (input: { scope: ActivityScope; range: ActivityRange }) => {
          if (state === "loading") return new Promise<never>(() => {});
          if (this.nextScanFails) {
            this.nextScanFails = false;
            return { ok: false, error: { code: "scanFailed", message: "Session scan failed" } };
          }
          const scope: ActivityScope = state === "empty" ? { kind: "session", sessionPath: "/history/missing.jsonl" } : input.scope;
          if (input.scope.kind === "project") this.requestedProject = input.scope.project;
          const value = activityPanelFixture(scope, input.range, this.appended, this.durationKind);
          if (this.includeSmallProjects) {
            for (const [label, calls, failed] of [["docs", 5, 0], ["billing", 4, 0], ["api", 3, 0], ["cli", 2, 0], ["sandbox", 1, 1]] as const) {
              const last = value.buckets.length - 1;
              value.projects.push({
                key: label, label, color: "#7bbda4",
                calls: value.buckets.map((_, i) => i === last ? calls : 0),
                failed: value.buckets.map((_, i) => i === last ? failed : 0),
              });
              value.totals.toolCalls += calls;
              value.totals.failed += failed;
              value.tools[1]!.calls[last]! += calls;
              value.tools[1]!.failed[last]! += failed;
              value.messages.toolCalls[last]! += calls;
              value.durations.missingTool += calls;
            }
          }
          if (this.projectChoices) value.availableProjects = this.projectChoices;
          const response = { ok: true, value };
          if (this.deferNextResponse) {
            this.deferNextResponse = false;
            return new Promise(resolve => { this.releaseResponse = () => resolve(response); });
          }
          return response;
        } }),
      } as unknown as PiClient),
      openQuickSwitcher: vi.fn(),
      createSession: async () => { throw new Error("Session navigation is not owned by the report driver"); },
      useOverlayFocus: () => ({ returnFocus: false, onExitTransitionEnd() {} }),
    };
    this.activityRender = render(this.activityTree());
    await this.shouldShowActivityState(state === "history" ? "ready" : state);
  }
  private activityTree() {
    return <MantineProvider env="test"><TokenUsageProvider host={this.activityHost!}><ActivityContainer {...toolbar}/></TokenUsageProvider></MantineProvider>;
  }
  chooseReport(label: "Tools" | "Duration" | "Messages" | "Context"): void { this.chooseMetric(label); }
  async chooseScope(label: "All projects" | "Current session" | "chat" | "server"): Promise<void> {
    const trigger = this.scopeTrigger();
    if (trigger.getAttribute("aria-expanded") !== "true") fireEvent.click(trigger);
    fireEvent.click(screen.getByRole("option", { name: label }));
    await this.shouldShowActivityState(label === "Current session" && this.activeSession === "runtime-unsaved" ? "noHistory" : "ready");
  }
  givenActiveSession(session: "current" | "sibling" | "unsaved" | null): void {
    this.activeSession = session === null ? null : `runtime-${session}`;
    if (!this.activityHost) return;
    this.activityHost = { ...this.activityHost, activeSessionId: this.activeSession };
    this.activityRender!.rerender(this.activityTree());
  }
  givenAppendedActivity(): void { this.appended = true; }
  refreshActivity(): void {
    fireEvent.click(screen.getByRole("button", { name: /Refresh activity|Retry activity/ }));
  }
  failNextActivityRefresh(): void { this.nextScanFails = true; }
  deferNextActivityResponse(): void { this.deferNextResponse = true; }
  async releaseDeferredActivityResponse(): Promise<void> {
    await act(async () => { this.releaseResponse!(); });
  }
  async shouldShowActivityTotals(totals: { human?: number; assistant?: number; toolCalls?: number; failed?: number; failureRate?: string }): Promise<void> {
    const labels = { human: "Human messages", assistant: "Assistant messages", toolCalls: "Tool calls", failed: "Failed", failureRate: "Failure rate" };
    await waitFor(() => {
      const region = screen.getByRole("region", { name: "Activity totals" });
      for (const [key, value] of Object.entries(totals)) {
        const group = within(region).getByRole("group", { name: labels[key as keyof typeof labels] });
        expect(within(group).getByText(String(value))).toBeTruthy();
      }
    });
  }
  async shouldShowActivityRow(label: string, value: string, counts?: string): Promise<void> {
    await waitFor(() => {
      const region = screen.getByRole("region", { name: "Activity breakdown" });
      const row = within(region).getByText(label).closest("li")!;
      expect(within(row).getByText(value)).toBeTruthy();
      if (counts) expect(within(row).getByText(counts)).toBeTruthy();
    });
  }
  shouldShowFailureRateLines(): void {
    const chart = screen.getByRole("group", { name: "Activity failure rate" });
    expect(chart.querySelectorAll('path[fill="none"], circle').length).toBeGreaterThan(0);
    expect(chart.querySelector('path:not([fill="none"])')).toBeNull();
  }
  shouldShowProjectRatesInOrder(labels: string[]): void {
    const breakdown = screen.getByRole("region", { name: "Activity breakdown" });
    expect(within(breakdown).getAllByRole("listitem").map(row => row.firstElementChild?.textContent)).toEqual(labels);
  }
  shouldShowUnlabeledPercentageScale(maximum: string): void {
    expect(screen.queryByText("Failure rate (%)")).toBeNull();
    expect(this.chart().parentElement?.previousElementSibling?.textContent).toBe(maximum);
  }
  shouldMatchDistinctChartColors(labels: string[]): void {
    const colors = [...this.chart().querySelectorAll('g[aria-hidden="true"]')].map(series =>
      series.querySelector("path")?.getAttribute("stroke") ?? series.querySelector("circle")?.getAttribute("fill"));
    expect(new Set(colors).size).toBe(labels.length);
    const breakdown = screen.getByRole("region", { name: "Activity breakdown" });
    const sample = document.createElement("span");
    labels.forEach((label, index) => {
      const row = within(breakdown).getByText(label).closest("li")!;
      const swatch = row.querySelector<HTMLElement>("[style]");
      sample.style.background = colors[index]!;
      expect(swatch?.style.background).toBe(sample.style.background);
    });
  }
  shouldHideChartReadout(): void {
    expect(screen.queryByRole("status", { name: "Chart total" })).toBeNull();
  }
  shouldAnnounceBucketRates(index: number, label: string): void {
    expect(this.chart().querySelector(`[data-bucket-index="${index}"]`)?.getAttribute("aria-label")).toBe(label);
  }
  async shouldShowSmoothActivityChart(): Promise<void> {
    await waitFor(() => {
      const paths = this.chart().querySelectorAll("path");
      expect(paths.length).toBeGreaterThan(0);
      for (const path of paths) expect(path.getAttribute("d")).toContain("C");
    });
  }
  async shouldShowActivitySeries(labels: string[]): Promise<void> {
    await waitFor(() => {
      const region = screen.getByRole("region", { name: "Activity breakdown" });
      for (const label of labels) expect(within(region).getByText(label)).toBeTruthy();
    });
  }
  async shouldShowActivityState(state: "empty" | "loading" | "error" | "ready" | "noHistory"): Promise<void> {
    await waitFor(() => {
      if (state === "ready") {
        if (screen.queryByRole("radio", { name: "Context", checked: true })) expect(screen.getByRole("region", { name: "Context report" })).toBeTruthy();
        else expect(screen.getByRole("region", { name: "Activity breakdown" })).toBeTruthy();
      }
      else {
        const name = { empty: "No activity in this range", loading: "Loading activity", error: "Could not read activity", noHistory: "No recorded activity yet" }[state];
        expect(screen.getByText(name)).toBeTruthy();
        expect(screen.queryByRole("region", { name: "Activity totals" })).toBeNull();
      }
    });
  }
  shouldDisableCurrentSession(): void {
    this.openScopePicker();
    const option = screen.getByRole("option", { name: "Current session" });
    expect(option.getAttribute("aria-disabled")).toBe("true");
    this.dismissScopePicker();
  }
  shouldShowProjectLegend(names: string[]): void {
    const legend = screen.queryByRole("list", { name: "Projects by sampled session count" });
    if (!names.length) { expect(legend).toBeNull(); return; }
    const items = within(legend!).getAllByRole("listitem");
    expect(items.map(item => item.textContent)).toEqual(names);
    const colors = items.map(item => item.querySelector("span")?.style.backgroundColor);
    expect(colors.every(Boolean)).toBe(true);
    expect(new Set(colors).size).toBe(items.length);
  }
  selectContextBand(band: string): void {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${band} tokens,`) }));
  }
  shouldShowContextCost(value: string): void {
    expect(within(screen.getByRole("status", { name: "Context cost" })).getByText(value)).toBeTruthy();
  }
  shouldShowContextMetric(label: string, value: string): void {
    expect(within(screen.getByRole("group", { name: label })).getByText(value)).toBeTruthy();
  }
  inspectContextPoint(chart: string, description: string, readout: string): void {
    const plot = screen.getByRole("group", { name: chart });
    fireEvent.focus(within(plot).getByRole("img", { name: description }));
    expect(screen.getByRole("status", { name: "Context chart value" }).textContent).toBe(readout);
  }
  shouldHaveNoContextSamples(): void { expect(screen.getByText("No recorded context samples in this range")).toBeTruthy(); }
  givenDurationActivity(kind: DurationFixture): void { this.durationKind = kind; }
  async shouldShowDurationTotals(agent: string, tool: string): Promise<void> {
    await waitFor(() => {
      const region = screen.getByRole("region", { name: "Activity totals" });
      for (const [label, value] of [["Agent (model)", agent], ["Tool execution", tool]] as const) {
        const metric = within(region).getByRole("group", { name: label });
        expect(within(metric).getByText(value)).toBeTruthy();
      }
    });
  }
  async shouldShowTimingUnavailable(): Promise<void> {
    await waitFor(() => expect(screen.getByText("Timing not recorded")).toBeTruthy());
  }
  givenLongDurationActivity(): void { this.givenDurationActivity("long"); }
  // jsdom checks layout configuration, not rendered geometry.
  shouldBalanceDurationTotals(): void {
    const region = screen.getByRole("region", { name: "Activity totals" });
    expect(region.classList.contains("grid-cols-2")).toBe(true);
    expect(region.classList.contains("@min-[560px]:grid-cols-4")).toBe(false);
    const metrics = within(region).getAllByRole("group");
    expect(metrics).toHaveLength(2);
    for (const metric of metrics) {
      expect(metric.classList.contains("items-center")).toBe(true);
      expect(metric.classList.contains("text-center")).toBe(true);
    }
  }
  shouldKeepStandardTotalsLayout(): void {
    const region = screen.getByRole("region", { name: "Activity totals" });
    expect(region.classList.contains("grid-cols-2")).toBe(true);
    expect(region.classList.contains("@min-[560px]:grid-cols-4")).toBe(true);
    for (const metric of within(region).getAllByRole("group")) {
      expect(metric.classList.contains("items-center")).toBe(false);
      expect(metric.classList.contains("text-center")).toBe(false);
    }
  }
  shouldOfferDuration(): void { expect(screen.getByRole("radio", { name: "Duration" })).toBeTruthy(); }

  // Paths are internal fixture identities, never displayed/searchable. Check
  // scroll configuration here; jsdom does not prove responsive geometry.
  givenManyProjects(): void {
    this.projectChoices = [
      { key: "/repo/chat", label: "chat" }, { key: "/repo/server", label: "server" },
      ...Array.from({ length: 76 }, (_, i) => ({ key: `/repo/research-${i}`, label: `Research ${i + 1}` })),
      { key: "/repo/first-shared", label: "shared" }, { key: "/repo/second-shared", label: "shared" },
    ];
  }
  private scopeTrigger() { return screen.getByRole("combobox", { name: "Session or project" }); }
  private projectSearch() { return screen.getByRole("textbox", { name: "Search projects" }); }
  openScopePicker(): void { fireEvent.click(this.scopeTrigger()); }
  searchProjects(query: string): void { fireEvent.change(this.projectSearch(), { target: { value: query } }); }
  async shouldFocusProjectSearch(): Promise<void> { await waitFor(() => expect(document.activeElement).toBe(this.projectSearch())); }
  shouldLimitProjectList(height: number): void {
    const list = screen.getByRole("region", { name: "Projects" });
    expect(list.style.maxHeight).toBe(rem(height));
    expect(list.contains(screen.getByRole("option", { name: "All projects" }))).toBe(false);
    expect(list.contains(screen.getByRole("option", { name: "Current session" }))).toBe(false);
  }
  shouldShowPinnedScopes(): void {
    expect(screen.getByRole("option", { name: "All projects" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Current session" })).toBeTruthy();
  }
  shouldHideProjectPaths(): void {
    const options = screen.getByRole("listbox");
    for (const project of this.projectChoices ?? []) expect(options.textContent).not.toContain(project.key);
    expect(options.querySelector("[title]")).toBeNull();
  }
  shouldShowProjectChoices(labels: string[]): void {
    const list = screen.getByRole("region", { name: "Projects" });
    expect(within(list).getAllByRole("option").map(option => option.textContent)).toEqual(labels);
  }
  shouldShowSelectedScope(label: string): void {
    expect(within(this.scopeTrigger()).getByText(label, { exact: true })).toBeTruthy();
    expect(screen.queryByRole("listbox")).toBeNull();
  }
  shouldShowNoMatchingProjects(): void { expect(screen.getByText("No projects found")).toBeTruthy(); }
  shouldHaveProjectSearch(value: string): void { expect((this.projectSearch() as HTMLInputElement).value).toBe(value); }
  dismissScopePicker(): void { fireEvent.keyDown(this.projectSearch(), { key: "Escape", code: "Escape" }); }
  async shouldFocusScopeTrigger(): Promise<void> { await waitFor(() => expect(document.activeElement).toBe(this.scopeTrigger())); }
  selectSecondMatchingProjectWithKeyboard(): void {
    const input = this.projectSearch();
    for (let i = 0; i < 4; i++) fireEvent.keyDown(input, { key: "ArrowDown", code: "ArrowDown" });
    fireEvent.keyDown(input, { key: "Enter", code: "Enter" });
  }
  async shouldRequestProject(identity: "second-shared"): Promise<void> {
    await waitFor(() => expect(this.requestedProject).toBe(`/repo/${identity}`));
  }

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
    vi.mocked(useUsage).mockReturnValue({ state: { status: "ready", value }, canRefresh: true, refresh: vi.fn() });
    render(<MantineProvider env="test"><UsagePanel {...toolbar}/></MantineProvider>);
  }

  chooseRange(label: string) {
    fireEvent.click(screen.getByRole("radio", { name: label }));
    if (this.activityMode) return this.shouldShowActivityState("ready");
  }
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
  // Duration renders independent lines under its own chart name; both are activity charts.
  private chart() { return screen.getByRole("group", { name: this.activityMode ? /^Activity (as stacked areas|duration|failure rate)$/ : "Usage as stacked areas" }); }
  private bucket(index: number) {
    const bucket = this.chart().querySelector(`[data-bucket-index="${index}"]`);
    if (!bucket) throw new Error(`Missing usage bucket ${index}`);
    return bucket;
  }
}
