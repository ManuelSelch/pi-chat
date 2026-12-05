import { createElement, type ReactNode } from "react";
import { IconBrowser } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { useWidgetLinkAction } from "./stores/use-widget-link-action.js";
import { BrowserProvider } from "./stores/BrowserProvider.js";
import { BrowserContainer } from "./components/BrowserContainer.js";
import { BrowserToolbarContainer } from "./components/BrowserToolbarContainer.js";

export const browserUI = {
  Provider: BrowserProvider,
  widgetLinkActions: [{
    id: "browser.open-widget-link",
    label: "Open in sidebar",
    Icon: () => createElement(IconBrowser, { size: 14 }),
    useAction: useWidgetLinkAction,
  }],
  contributions: [{
    id: "browser.preview",
    placement: "side-panel",
    label: "Browser",
    Icon: () => createElement(IconBrowser, { size: 16 }),
    available: context => context.view === "transcript",
    Component: BrowserContainer,
    Header: BrowserToolbarContainer,
  }],
} satisfies PluginUI<ReactNode>;

export const browserPlugin = definePlugin({ id: "browser", web: () => browserUI });
