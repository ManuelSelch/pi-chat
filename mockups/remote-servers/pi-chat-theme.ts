// Snapshot of the Pi Chat application theme for this isolated mockup.
import { createTheme, defaultVariantColorsResolver, type CSSVariablesResolver, type MantineColorsTuple } from "@mantine/core";

/** Roam-inspired application palette. Not a runtime Pi theme. */
export const PI_CHAT_THEME_COLORS = {
  page: "#1b1b1b",
  panel: "#2e2e2e",
  sidebar: "#161616",
  text: "#f6f6f6",
  muted: "#ababab",
  border: "#464646",
  hover: "#353535",
  accent: "#61a9cd",
  selected: "#243946",
  ready: "#7bbda4",
  blocked: "#f08080",
  working: "#e8a05b",
  later: "#919191",
  removed: "#eb969b",
} as const;

type AppPalette = Record<keyof typeof PI_CHAT_THEME_COLORS, string>;
export const PI_CHAT_LIGHT_COLORS: AppPalette = {
  page: "#f7f8fa",
  panel: "#ffffff",
  sidebar: "#eef0f3",
  text: "#252731",
  muted: "#626674",
  border: "#d7dbe2",
  hover: "#e9ecf1",
  accent: "#375ea5",
  selected: "#e0e7ef",
  ready: "#28735a",
  blocked: "#bc0031",
  working: "#b07500",
  later: "#626674",
  removed: "#b63e49",
};

function mix(color: string, target: string, amount: number): string {
  const channels = [1, 3, 5].map(offset => Math.round(
    Number.parseInt(color.slice(offset, offset + 2), 16) * (1 - amount)
    + Number.parseInt(target.slice(offset, offset + 2), 16) * amount,
  ).toString(16).padStart(2, "0"));
  return `#${channels.join("")}`;
}
function shades(anchor: string): MantineColorsTuple {
  return Array.from({ length: 10 }, (_, index) => index === 6 ? anchor
    : index < 6 ? mix(anchor, "#ffffff", (6 - index) / 7)
      : mix(anchor, "#000000", (index - 6) / 5)) as unknown as MantineColorsTuple;
}

// Existing named-color props retain their semantic meaning.
function paletteAnchors(c: AppPalette) {
  return { blue: c.accent, violet: c.accent, green: c.ready, red: c.blocked, orange: c.working, yellow: c.working, teal: c.accent, gray: c.muted };
}

// Light-mode status markers, text and surfaces need different strengths.
const lightWarmColors: Record<string, { ink: string; fill: string }> = {
  red: { ink: "#a63142", fill: "#f6b9c1" },
  orange: { ink: "#8b4e14", fill: "#f7c38c" },
  yellow: { ink: "#8b4e14", fill: "#f7c38c" },
};

function paletteVariables(c: AppPalette, light = false): Record<string, string> {
  const anchors = paletteAnchors(c);
  const variables: Record<string, string> = {
    "--mantine-color-body": c.page,
    "--mantine-color-default": c.panel,
    "--mantine-color-default-hover": c.hover,
    "--mantine-color-default-color": c.text,
    "--mantine-color-text": c.text,
    "--mantine-color-bright": c.text,
    "--mantine-color-dimmed": c.muted,
    "--mantine-color-placeholder": c.muted,
    "--mantine-color-default-border": c.border,
    "--mantine-color-anchor": c.accent,
    "--mantine-color-error": light ? lightWarmColors.red!.ink : c.blocked,
    "--mantine-color-success": c.ready,
    "--mantine-color-disabled": c.hover,
    "--mantine-color-disabled-color": c.later,
    "--mantine-color-disabled-border": c.border,
    "--mantine-primary-color-contrast": light ? c.panel : c.page,
    "--pi-sidebar-bg": c.sidebar,
    "--pi-selected-bg": c.selected,
    "--pi-user-bg": c.hover,
    "--pi-user-text": c.text,
    "--pi-thinking-text": c.muted,
    "--pi-diff-added": c.ready,
    "--pi-diff-removed": c.removed,
    "--pi-info-bg": c.selected,
    "--pi-status-later": c.later,
  };
  for (const [name, anchor] of Object.entries(anchors)) {
    const warm = light ? lightWarmColors[name] : undefined;
    const ink = warm?.ink ?? anchor;
    const fill = warm?.fill ?? anchor;
    Object.assign(variables, {
      [`--mantine-color-${name}-filled`]: fill,
      [`--mantine-color-${name}-filled-hover`]: mix(fill, c.text, 0.12),
      [`--mantine-color-${name}-light`]: name === "blue" || name === "violet" ? c.selected : mix(c.panel, anchor, warm ? 0.08 : 0.15),
      [`--mantine-color-${name}-light-hover`]: mix(c.panel, anchor, warm ? 0.15 : 0.23),
      [`--mantine-color-${name}-light-color`]: ink,
      [`--mantine-color-${name}-outline`]: ink,
      [`--mantine-color-${name}-outline-hover`]: mix(c.panel, anchor, 0.12),
      [`--mantine-color-${name}-text`]: ink,
      [`--mantine-color-${name}-contrast`]: light ? (warm ? c.text : c.panel) : "#000000",
    });
    // Direct numbered colors (status dots, icons, etc.) must switch as well.
    shades(anchor).forEach((shade, index) => {
      variables[`--mantine-color-${name}-${index}`] = shade;
    });
  }
  const gray = light
    ? ["#f7f8fa", c.panel, c.hover, c.border, c.border, c.muted, c.muted, c.text, c.text, c.text]
    : [c.hover, c.panel, c.hover, c.border, c.border, c.muted, c.muted, c.text, c.text, c.text];
  gray.forEach((shade, index) => { variables[`--mantine-color-gray-${index}`] = shade; });
  return variables;
}

const c = PI_CHAT_THEME_COLORS;
const anchors = paletteAnchors(c);
const darkVariables = paletteVariables(c);
const lightVariables = paletteVariables(PI_CHAT_LIGHT_COLORS, true);

export const piChatTheme = createTheme({
  primaryColor: "blue",
  primaryShade: 6,
  autoContrast: true,
  luminanceThreshold: 0.179,
  variantColorResolver: input => {
    const result = defaultVariantColorsResolver(input);
    const name = input.color || input.theme.primaryColor;
    // Mantine's auto contrast reads the static (dark) palette, not the live CSS fill.
    if (input.variant !== "filled" || !(input.autoContrast ?? input.theme.autoContrast) || !Object.hasOwn(anchors, name)) return result;
    return { ...result, color: `var(--mantine-color-${name}-contrast)` };
  },
  colors: {
    ...Object.fromEntries(Object.entries(anchors).map(([name, anchor]) => [name, shades(anchor)])),
    dark: [c.text, c.text, c.muted, c.muted, c.border, c.hover, c.panel, c.page, c.sidebar, c.sidebar],
    gray: [c.hover, c.panel, c.hover, c.border, c.border, c.muted, c.muted, c.text, c.text, c.text],
  },
});

/** Root variables also apply to body portals, before any session opens. */
export const piChatVariables: CSSVariablesResolver = () => ({ variables: {}, light: lightVariables, dark: darkVariables });
