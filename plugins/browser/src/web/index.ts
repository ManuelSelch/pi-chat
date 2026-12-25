import { createElement, type ReactNode } from "react";
import { IconBrowser } from "@tabler/icons-react";
import { definePlugin, type PluginUI } from "@manuelselch/pi-sdk/plugins";
import { useWidgetLinkAction } from "./stores/use-widget-link-action.js";
import { BrowserProvider, useBrowser } from "./stores/BrowserProvider.js";
import { usePreviewTabs } from "./stores/use-preview-tabs.js";
import { BrowserContainer } from "./components/BrowserContainer.js";
import { OpenPreviewDialog } from "./components/OpenPreviewDialog.js";

export const browserUI = {
  Provider: BrowserProvider,
  Overlay: OpenPreviewDialog,
  useOverlayOpen: () => useBrowser().dialogOpen,
  widgetLinkActions: [{
    id: "browser.open-widget-link",
    label: "Open in sidebar",
    Icon: () => createElement(IconBrowser, { size: 14 }),
    useAction: useWidgetLinkAction,
  }],
  contributions: [{
    id: "browser.preview",
    placement: "side-panel",
    label: "Previews",
    tabOnly: true,
    keepMounted: true,
    Icon: () => createElement(IconBrowser, { size: 16 }),
    available: context => context.view === "transcript",
    useTabs: usePreviewTabs,
    Component: BrowserContainer,
  }],
} satisfies PluginUI<ReactNode>;

export const browserPlugin = definePlugin({ id: "browser", web: () => browserUI });
