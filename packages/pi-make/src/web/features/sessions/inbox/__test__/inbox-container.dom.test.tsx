// @vitest-environment jsdom
import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { initialAppState, type AppState } from "../../../../app/stores/app-state.js";
import { InboxContainer } from "../components/InboxContainer.js";

const chat = { app: initialAppState as AppState, inbox: { later: [], pending: false }, focusTab: vi.fn(), closeTab: vi.fn() };
const overlays = { open: vi.fn(), openSettings: vi.fn(), close: vi.fn(), state: { projects: true }, projectsPresentation: "sidebar" as "sidebar" | "drawer" };
vi.mock("../../../../app/AppControllerContext.js", () => ({ useAppController: () => chat }));
vi.mock("../../../../app/overlays/OverlayController.js", () => ({ useOverlays: () => overlays }));

beforeEach(() => {
  vi.clearAllMocks();
  overlays.projectsPresentation = "sidebar";
  chat.app = { ...initialAppState, tabsKnown: true, connection: "open" };
});
afterEach(cleanup);
const panel = () => <MantineProvider><InboxContainer /></MantineProvider>;

it.each(["sidebar", "drawer"] as const)("opens project navigation without redundant page destinations in the %s", presentation => {
  overlays.projectsPresentation = presentation;
  render(panel());

  expect(overlays.open).toHaveBeenCalledWith("projects");
  expect(screen.queryByRole("button", { name: "Home" })).toBeNull();
  expect(screen.queryByRole("button", { name: /^Inbox/ })).toBeNull();
  expect(chat.focusTab).not.toHaveBeenCalled();
  expect(overlays.close).not.toHaveBeenCalled();
});

it("keeps working sessions accessible alongside idle sessions in their project", () => {
  chat.app = { ...chat.app, activeSessionId: "running", tabs: [
    { sessionId: "running", title: "Work", projectName: "Project", projectPath: "/project", status: "running" },
    { sessionId: "idle", title: "Review", projectName: "Project", projectPath: "/project", status: "idle" },
  ] };
  render(panel());

  expect(screen.getAllByRole("region").map(region => region.getAttribute("aria-label"))).toEqual(["Project"]);
  expect(screen.getByRole("button", { name: "Open Work" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open Review" }));
  expect(chat.focusTab).toHaveBeenCalledWith("idle");
  expect(screen.queryByRole("button", { name: "Home" })).toBeNull();
});

it.each(["sidebar", "drawer"] as const)("closes an unsaved session from the %s instead of offering Later or Archive", presentation => {
  overlays.projectsPresentation = presentation;
  chat.app = { ...chat.app, tabs: [
    { sessionId: "draft", sessionPath: "/project/new.jsonl", title: "New session", projectName: "Project", projectPath: "/project", status: "idle" },
  ] };
  render(panel());

  expect(screen.queryByRole("button", { name: "Move New session to Later" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Archive New session" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Close New session" }));

  expect(chat.closeTab).toHaveBeenCalledExactlyOnceWith("draft");
  expect(chat.focusTab).not.toHaveBeenCalled();
});

it("disables closing an unsaved session while disconnected", () => {
  chat.app = { ...chat.app, connection: "connecting", tabs: [
    { sessionId: "draft", title: "New session", projectName: "Project", projectPath: "/project", status: "idle" },
  ] };
  render(panel());

  expect(screen.getByRole("button", { name: "Close New session" })).toHaveProperty("disabled", true);
});

it("opens Settings from phones after dismissing navigation", () => {
  overlays.projectsPresentation = "drawer";
  render(panel());

  fireEvent.click(screen.getByRole("button", { name: "Settings" }));

  expect(overlays.close).toHaveBeenCalledWith("projects");
  expect(overlays.openSettings).toHaveBeenCalledOnce();
});
