import { createElement, type ReactNode } from "react";
import { IconBrowser, IconLayoutDashboard } from "@tabler/icons-react";
import { definePlugin, type PluginUI, type PluginUIHost, type PluginUIProviderProps } from "@manuelselch/pi-sdk/plugins";
import { projectWidgetContract } from "../project-widget-contract.js";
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
  async resolveSessionArchiveOption(sessionId: string, request: PluginUIHost["request"]) {
    const target = { sessionId };
    if (!await request(client => client.plugin(projectWidgetContract)["can-stop-on-archive"](target))) return null;
    return {
      label: "Also stop Managed Apps in this worktree",
      async archive() {
        const result = await request(client => client.plugin(projectWidgetContract)["archive-and-stop"](target));
        if (result.status === "unavailable") throw new Error("Could not archive and stop Managed Apps. Check that this is still the only open session in the worktree.");
        if (result.status === "archiveFailed") throw new Error("Could not finish archiving the session. Managed Apps were not stopped.");
        return result.stopped ? {} : { warning: "Session archived, but some Managed Apps could not be stopped." };
      },
    };
  },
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
