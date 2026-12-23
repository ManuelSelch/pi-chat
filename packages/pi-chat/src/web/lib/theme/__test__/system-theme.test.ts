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

it("keeps the light palette separate from the Roam-inspired dark palette", () => {
  const { light, dark } = piChatVariables(theme);
  expect(light).toMatchObject({
    "--mantine-color-body": "#f7f8fa",
    "--mantine-color-default": "#ffffff",
    "--mantine-color-text": "#252731",
    "--mantine-color-dimmed": "#626674",
    "--mantine-color-default-border": "#d7dbe2",
    "--pi-sidebar-bg": "#eef0f3",
    "--pi-selected-bg": "#e0e7ef",
    "--mantine-color-blue-filled": "#375ea5",
    "--mantine-color-green-6": "#28735a",
    "--mantine-color-red-6": "#bc0031",
    "--mantine-color-orange-6": "#b07500",
  });
  expect(dark["--mantine-color-body"]).toBe("#1b1b1b");
});

it.each(["blue", "red", "orange", "yellow"])("uses scheme-aware foregrounds for filled %s controls", name => {
  const { light, dark } = piChatVariables(theme);
  const colors = theme.variantColorResolver({ theme, color: name, variant: "filled" });
  const foreground = `--mantine-color-${name}-contrast` as const;

  expect(colors.color).toBe(`var(${foreground})`);
  expect(light[foreground]).toBe(name === "blue" ? "#ffffff" : "#252731");
  expect(dark[foreground]).toBe("#000000");
});

it("makes Needs you stand out from Working in light mode", () => {
  const { light } = piChatVariables(theme);
  const needsYou = light["--mantine-color-red-6"]!;
  const working = light["--mantine-color-orange-6"]!;

  // Keep the red dot punchier than amber even when hue is hard to distinguish.
  expect(contrast(needsYou, working)).toBeGreaterThanOrEqual(1.6);
  expect(contrast(needsYou, light["--pi-selected-bg"]!)).toBeGreaterThanOrEqual(5);
});

it.each(["red", "orange", "yellow"])("keeps light-mode %s status markers and soft notices readable", name => {
  const { light } = piChatVariables(theme);
  const marker = light[`--mantine-color-${name}-6`]!;
  const ink = light[`--mantine-color-${name}-light-color`]!;

  expect(marker).not.toBe(ink);
  expect(contrast(marker, light["--pi-selected-bg"]!)).toBeGreaterThanOrEqual(3);
  for (const suffix of ["light", "light-hover"])
    expect(contrast(ink, light[`--mantine-color-${name}-${suffix}`]!)).toBeGreaterThanOrEqual(4.5);
});

it("keeps dark-mode links readable on neutral and selected surfaces", () => {
  const { dark } = piChatVariables(theme);
  for (const bg of ["--mantine-color-body", "--mantine-color-default", "--mantine-color-default-hover", "--pi-sidebar-bg", "--pi-selected-bg"] as const)
    expect(contrast(dark["--mantine-color-anchor"]!, dark[bg]!)).toBeGreaterThanOrEqual(4.5);
});

it.each(["light", "dark"] as const)("%s normal, muted and filled-control text have accessible contrast", mode => {
  const vars = piChatVariables(theme)[mode];
  const value = (name: `--${string}`) => vars[name]!;
  for (const bg of ["--mantine-color-body", "--mantine-color-default", "--pi-sidebar-bg", "--pi-selected-bg"] as const) {
    expect(contrast(value("--mantine-color-text"), value(bg))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(value("--mantine-color-dimmed"), value(bg))).toBeGreaterThanOrEqual(4.5);
  }
  for (const name of ["blue", "green", "red", "orange", "yellow", "teal", "gray", "violet"]) {
    for (const suffix of ["filled", "filled-hover"])
      expect(contrast(value(`--mantine-color-${name}-${suffix}`), value(`--mantine-color-${name}-contrast`))).toBeGreaterThanOrEqual(4.5);
  }
});
