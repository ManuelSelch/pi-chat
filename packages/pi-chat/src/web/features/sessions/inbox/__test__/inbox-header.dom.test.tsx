// @vitest-environment jsdom
import { AppShell, MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { Tab } from "../../../../types/view-types.js";
import { InboxHeader } from "../components/InboxHeader.js";

vi.mock("../../../../app/plugins/SidePanelProvider.js",()=>({SidePanelToggle:()=> <button aria-label="Toggle side panel"/>}));

afterEach(cleanup);

function renderHeader(status: Tab["status"], saved = true, branch: string | undefined = undefined, overrides: Partial<ComponentProps<typeof InboxHeader>> = {}) {
  const props: ComponentProps<typeof InboxHeader> = {
    session: { sessionId: "runtime", sessionPath: "/saved", title: "Conversation", projectPath: "/project", projectName: "Project", status },
    title: "Conversation", branch, opened: true, disabled: false, pending: false, saved,
    onToggle: vi.fn(), onPark: vi.fn(), onArchive: vi.fn(), onCloseView: vi.fn(), ...overrides,
  };
  render(<MantineProvider><AppShell><InboxHeader {...props} /></AppShell></MantineProvider>);
  return props;
}

it("keeps direct actions and the side-panel toggle last without New session or an overflow menu", () => {
  renderHeader("idle");

  const buttons = screen.getAllByRole("button");
  expect(buttons.map(button => button.getAttribute("aria-label"))).toEqual([
    "Sessions", "Move current session to Later", "Archive current session", "Close current session view", "Toggle side panel",
  ]);
  expect(buttons.at(-1)?.nextElementSibling).toBeNull();
});

it("removes header branding without removing breadcrumbs or navigation", () => {
  renderHeader("idle");

  expect(screen.queryByText("Pi Chat", { exact: true })).toBeNull();
  expect(screen.getByText("Project", { exact: true })).toBeTruthy();
  expect(screen.getByText("Conversation", { exact: true })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Go to Home" })).toBeNull();
  expect(screen.getByRole("button", { name: "Sessions" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "New session" })).toBeNull();
});

it("shows the worktree branch instead of the session title and separate branch label", () => {
  renderHeader("idle", true, "feature/header");

  expect(screen.getByText("feature/header", { exact: true })).toBeTruthy();
  expect(screen.queryByText("Conversation", { exact: true })).toBeNull();
  expect(screen.queryByTitle("Branch: feature/header")).toBeNull();
});

it("falls back to the session title for a blank worktree branch", () => {
  renderHeader("idle", true, "  ");

  expect(screen.getByText("Conversation", { exact: true })).toBeTruthy();
});

it("omits session controls and the title placeholder when no session is selected", () => {
  renderHeader("idle", false, undefined, { session: undefined, title: undefined });

  expect(screen.queryByText("No session open")).toBeNull();
  expect(screen.getAllByRole("button").map(button => button.getAttribute("aria-label"))).toEqual(["Sessions", "Toggle side panel"]);
  expect(screen.queryByRole("img")).toBeNull();
});

it("omits pause and archive while running, but retains Close view", () => {
  renderHeader("running");

  expect(screen.queryByRole("button", { name: "Move current session to Later" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Archive current session" })).toBeNull();
  expect(screen.getByRole("button", { name: "Close current session view" })).toHaveProperty("disabled", false);
});

it.each([
  { status: "idle", saved: false, disabled: false, pending: false },
  { status: "blocked", saved: true, disabled: false, pending: false },
  { status: "idle", saved: true, disabled: true, pending: false },
  { status: "idle", saved: true, disabled: false, pending: true },
] as const)("hides unavailable actions for $status (saved=$saved, disabled=$disabled, pending=$pending)", ({ status, saved, disabled, pending }) => {
  renderHeader(status, saved, undefined, { disabled, pending });

  expect(screen.queryByRole("button", { name: "Move current session to Later" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Archive current session" })).toBeNull();
  expect(screen.getByRole("button", { name: "Close current session view" })).toHaveProperty("disabled", false);
});

it.each([["idle", "Ready"], ["running", "Working"], ["blocked", "Needs you"]] as const)("shows an accessible dot without a text label for %s", (status, label) => {
  renderHeader(status);

  expect(screen.getByRole("img", { name: label })).toBeTruthy();
  expect(screen.queryByText(label, { exact: true })).toBeNull();
});

it("retains the callbacks for available direct actions", () => {
  const props = renderHeader("idle");

  fireEvent.click(screen.getByRole("button", { name: "Move current session to Later" }));
  fireEvent.click(screen.getByRole("button", { name: "Archive current session" }));
  fireEvent.click(screen.getByRole("button", { name: "Close current session view" }));

  expect(props.onPark).toHaveBeenCalledOnce();
  expect(props.onArchive).toHaveBeenCalledOnce();
  expect(props.onCloseView).toHaveBeenCalledOnce();
});
