import { createElement, type ReactNode } from "react";
import { IconBrowser, IconLayoutDashboard } from "@tabler/icons-react";
import { definePlugin, type PluginUI, type PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { useWidgetLinkAction } from "./stores/use-widget-link-action.js";
import { BrowserProvider, useBrowser } from "./stores/BrowserProvider.js";
import { usePreviewTabs } from "./stores/use-preview-tabs.js";
import { BrowserContainer } from "./components/BrowserContainer.js";
import { OpenPreviewDialog } from "./components/OpenPreviewDialog.js";
import { ProjectWidgetPanel } from "./components/ProjectWidgetPanel.js";
import { ProjectWidgetsProvider, useProjectWidgetTabs } from "./stores/project-widgets.js";

function Provider({ children, host }: PluginUIProviderProps<ReactNode>) {
  return createElement(BrowserProvider, { host, children: createElement(ProjectWidgetsProvider, { host, children }) });
}

export const browserUI = {
  Provider,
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
  }, {
    id: "browser.project-widgets",
    placement: "side-panel",
    label: "Project Widgets",
    tabOnly: true,
    keepMounted: true,
    Icon: () => createElement(IconLayoutDashboard, { size: 16 }),
    available: context => context.view === "transcript",
    useTabs: useProjectWidgetTabs,
    Component: ProjectWidgetPanel,
  }],
} satisfies PluginUI<ReactNode>;

export const browserPlugin = definePlugin({ id: "browser", web: () => browserUI });
