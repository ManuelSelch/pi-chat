import { expect, it } from "vitest";
import { DEFAULT_THEME, mergeMantineTheme } from "@mantine/core";
import { piChatTheme, piChatVariables } from "../pi-chat-theme.js";
import { STATUS_COLOR, THEME } from "../../../config/theme.js";

const theme = mergeMantineTheme(DEFAULT_THEME, piChatTheme);
const vars = piChatVariables(theme).dark;

it("matches the Roam-inspired AppTheme surfaces, text, accent and diffs", () => {
  expect(vars).toMatchObject({
    "--mantine-color-body": "#1b1b1b",
    "--mantine-color-default": "#2e2e2e",
    "--pi-sidebar-bg": "#161616",
    "--mantine-color-text": "#f6f6f6",
    "--mantine-color-dimmed": "#ababab",
    "--mantine-color-default-border": "#464646",
    "--mantine-color-default-hover": "#353535",
    "--mantine-color-blue-filled": "#61a9cd",
    "--pi-selected-bg": "#243946",
    "--pi-diff-added": "#7bbda4",
    "--pi-diff-removed": "#eb969b",
  });
});

it("matches the light AppTheme palette", () => {
  const { light } = piChatVariables(theme);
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
});

it("uses red blocked, green ready, orange working and gray later indicators", () => {
  expect(STATUS_COLOR).toEqual({
    idle: "var(--mantine-color-green-6)",
    running: "var(--mantine-color-orange-6)",
    blocked: "var(--mantine-color-red-6)",
  });
  expect(THEME.status.later).toBe("var(--pi-status-later)");
  expect(vars["--pi-status-later"]).toBe("#919191");
  expect(theme.colors.red[6]).toBe("#f08080");
  expect(theme.colors.green[6]).toBe("#7bbda4");
  expect(theme.colors.orange[6]).toBe("#e8a05b");
});

it("themes named controls, hover states and primary labels with readable contrast", () => {
  expect(theme.primaryColor).toBe("blue");
  expect(theme.primaryShade).toBe(6);
  expect(vars["--mantine-primary-color-contrast"]).toBe(vars["--mantine-color-body"]);
  for (const name of ["blue", "violet", "green", "red", "orange", "yellow", "teal", "gray"]) {
    expect(theme.colors[name]).toHaveLength(10);
    expect(vars[`--mantine-color-${name}-filled`]).toBe(theme.colors[name]![6]);
    expect(vars[`--mantine-color-${name}-filled-hover`]).not.toBe(vars[`--mantine-color-${name}-filled`]);
    expect(vars[`--mantine-color-${name}-light-hover`]).not.toBe(vars[`--mantine-color-${name}-light`]);
  }
});
