import { DEFAULT_THEME, mergeMantineTheme } from "@mantine/core";
import { expect, it } from "vitest";
import { piChatTheme, piChatVariables } from "../pi-chat-theme.js";

const theme = mergeMantineTheme(DEFAULT_THEME, piChatTheme);
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

it("provides the approved light palette without changing the dark palette", () => {
  const { light, dark } = piChatVariables(theme);
  expect(light).toMatchObject({
    "--mantine-color-body": "#f7f8fa",
    "--mantine-color-default": "#ffffff",
    "--mantine-color-text": "#252731",
    "--mantine-color-dimmed": "#626674",
    "--mantine-color-default-border": "#d7dbe2",
    "--pi-sidebar-bg": "#eef0f3",
    "--pi-selected-bg": "#e0e7ef",
    "--mantine-color-blue-filled": "#506780",
    "--mantine-color-green-6": "#28735a",
    "--mantine-color-red-6": "#b63e49",
    "--mantine-color-orange-6": "#965414",
  });
  expect(dark["--mantine-color-body"]).toBe("#18191e");
});

it.each(["light", "dark"] as const)("%s normal, muted and filled-control text have accessible contrast", mode => {
  const vars = piChatVariables(theme)[mode];
  const value = (name: `--${string}`) => vars[name]!;
  for (const bg of ["--mantine-color-body", "--mantine-color-default", "--pi-sidebar-bg", "--pi-selected-bg"] as const) {
    expect(contrast(value("--mantine-color-text"), value(bg))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(value("--mantine-color-dimmed"), value(bg))).toBeGreaterThanOrEqual(4.5);
  }
  for (const name of ["blue", "green", "red", "orange", "yellow", "teal", "gray", "violet"])
    expect(contrast(value(`--mantine-color-${name}-filled`), value(`--mantine-color-${name}-contrast`))).toBeGreaterThanOrEqual(4.5);
});
