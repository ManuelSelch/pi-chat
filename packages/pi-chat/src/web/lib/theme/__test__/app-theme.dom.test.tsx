// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { Modal, useMantineTheme } from "@mantine/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppThemeProvider } from "../AppThemeProvider.js";
import { PI_CHAT_THEME_COLORS } from "../pi-chat-theme.js";
import { themeData } from "../../../../../testing/infra/v2-fixtures.js";

function Probe() {
  const theme = useMantineTheme();
  return <Modal opened onClose={() => {}} title="Theme portal">{theme.colors.blue[6]}</Modal>;
}
function shouldFollowDarkSystemAppearance() {
  expect(document.documentElement.dataset.mantineColorScheme).toBe("dark");
}
beforeEach(() => {
  localStorage.clear();
  const matchMedia = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation(query => ({
    ...matchMedia(query), matches: query === "(prefers-color-scheme: dark)",
  }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("uses AppTheme on first visit, including portalled dialogs and after remount", () => {
  const view = render(<AppThemeProvider><Probe /></AppThemeProvider>);
  shouldFollowDarkSystemAppearance();
  expect(screen.getByRole("dialog").textContent).toContain(PI_CHAT_THEME_COLORS.accent);

  view.unmount();
  render(<AppThemeProvider><Probe /></AppThemeProvider>);
  shouldFollowDarkSystemAppearance();
  expect(screen.getByRole("dialog").textContent).toContain(PI_CHAT_THEME_COLORS.accent);
});

it.each([JSON.stringify({ ...themeData(), appearance: "light" }), "invalid JSON"])("ignores old remembered appearance (%s)", value => {
  localStorage.setItem("pi-chat:lastTheme", value);
  localStorage.setItem("mantine-color-scheme-value", "light");
  render(<AppThemeProvider>{null}</AppThemeProvider>);

  shouldFollowDarkSystemAppearance();
});

it("does not read or write any appearance storage, even when storage throws", () => {
  const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("Storage unavailable"); });
  render(<AppThemeProvider>{null}</AppThemeProvider>);

  shouldFollowDarkSystemAppearance();
  expect(read).not.toHaveBeenCalled();
  expect(write).not.toHaveBeenCalled();
});
