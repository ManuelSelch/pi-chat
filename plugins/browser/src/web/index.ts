import { createElement, type ReactNode } from "react";
import { IconBrowser } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { BrowserProvider } from "./stores/BrowserProvider.js";
import { BrowserContainer } from "./components/BrowserContainer.js";

export const browserUI = {
  Provider: BrowserProvider,
  contributions: [{
    id: "browser.preview",
    placement: "side-panel",
    label: "Browser",
    Icon: () => createElement(IconBrowser, { size: 16 }),
    available: context => context.view === "transcript",
    Component: BrowserContainer,
  }],
} satisfies PluginUI<ReactNode>;

export const browserPlugin = definePlugin({ id: "browser", web: () => browserUI });
