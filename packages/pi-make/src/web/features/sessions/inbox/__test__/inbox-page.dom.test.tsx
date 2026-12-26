// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { InboxPage, type InboxPageProps } from "../components/InboxPage.js";

afterEach(cleanup);
const props = (): InboxPageProps => ({
  rows: [
    { key: "blocked", sessionId: "blocked", title: "Decision", primaryLabel: "Decision", project: "Pi", status: "blocked" },
    { key: "idle", path: "/saved", title: "Review", primaryLabel: "feature", worktreeLabel: "feature", project: "Pi", branch: "feature", status: "idle" },
    { key: "running", sessionId: "running", title: "Background", primaryLabel: "Background", project: "Pi", status: "running" },
  ],
  later: [{ key: "later", path: "/later", title: "Parked", primaryLabel: "Parked", project: "Pi", status: "idle" }],
  pending: false, laterOpen: false, onLaterToggle: vi.fn(), onOpen: vi.fn(), onPark: vi.fn(), onArchive: vi.fn(),
});

it("shows Blocked and Ready cards and keeps Working and Later collapsed", () => {
  const p = props();
  render(<MantineProvider><InboxPage {...p} /></MantineProvider>);

  expect(screen.queryByRole("heading", { name: "Inbox" })).toBeNull();
  expect(screen.getAllByRole("region").map(region => region.getAttribute("aria-label"))).toEqual(["Blocked", "Ready", "Working", "Later"]);
  expect(within(screen.getByRole("region", { name: "Working" })).queryByRole("button", { name: "Open Background" })).toBeNull();
  expect(screen.getByRole("button", { name: /^Working/ }).getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(screen.getByRole("button", { name: /^Working/ }));
  fireEvent.click(within(screen.getByRole("region", { name: "Working" })).getByRole("button", { name: "Open Background" }));
  expect(p.onOpen).toHaveBeenCalledWith(p.rows[2], false);
  expect(screen.queryByRole("button", { name: "Archive Background" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Resume Parked" })).toBeNull();
  expect(screen.getByRole("button", { name: /^Later/ }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: "Move Decision to Later" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Archive Decision" })).toBeNull();
  expect(screen.getByRole("button", { name: "Move Review to Later" })).toHaveProperty("disabled", false);

  fireEvent.click(screen.getByRole("button", { name: "Open Review" }));
  expect(p.onOpen).toHaveBeenCalledWith(p.rows[1], false);
  fireEvent.click(screen.getByRole("button", { name: "Move Review to Later" }));
  expect(p.onPark).toHaveBeenCalledWith(p.rows[1]);
  fireEvent.click(screen.getByRole("button", { name: /^Later/ }));
  expect(p.onLaterToggle).toHaveBeenCalledOnce();
});

it("leads with the worktree or project and shows titles only to distinguish shared checkouts", () => {
  const p = props();
  const review = { ...p.rows[1]!, checkoutSessionTitle: "Review" };
  render(<MantineProvider><InboxPage {...p} rows={[p.rows[0]!, review, {
    ...review, key: "implement", title: "Implement", checkoutSessionTitle: "Implement",
  }, {
    ...review, key: "solo", title: "Solo", primaryLabel: "feature/solo", worktreeLabel: "feature/solo", checkoutSessionTitle: undefined,
  }]} /></MantineProvider>);

  const blocked = screen.getByRole("button", { name: "Open Decision" });
  expect(within(blocked).getByText("Pi").tagName).toBe("STRONG");
  expect(within(blocked).queryByText("Decision")).toBeNull();

  const ready = screen.getByRole("button", { name: "Open Review" });
  expect(within(ready).getByText("feature").tagName).toBe("STRONG");
  expect(within(ready).getByText("Review")).toBeTruthy();
  expect(within(screen.getByRole("button", { name: "Open Implement" })).getByText("Implement")).toBeTruthy();
  expect(within(screen.getByRole("button", { name: "Open Solo" })).queryByText("Solo")).toBeNull();
});

it("restores parked conversations explicitly and retains archive access", () => {
  const p = props();
  render(<MantineProvider><InboxPage {...p} laterOpen /></MantineProvider>);

  fireEvent.click(screen.getByRole("button", { name: "Resume Parked" }));
  expect(p.onOpen).toHaveBeenCalledWith(p.later[0], true);
  fireEvent.click(screen.getByRole("button", { name: "Archive Parked" }));
  expect(p.onArchive).toHaveBeenCalledWith(p.later[0]);
});

it("shows no caught-up message or duplicate start actions when nothing is waiting", () => {
  const p = props();
  render(<MantineProvider><InboxPage {...p} rows={p.rows.filter(row => row.status === "running")} later={[]} /></MantineProvider>);

  expect(screen.queryByText("Nothing waiting here. Start a session above.")).toBeNull();
  expect(screen.getByRole("button", { name: /^Working/ }).getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("button", { name: /Later/ })).toBeNull();
  expect(screen.queryByRole("button", { name: "New session" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Start a session" })).toBeNull();
});
