import { selectLayout } from "./stores/chat-selectors.js";
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { SettingsContainer } from "../features/settings/components/SettingsContainer.js";
import { focusComposer, hasVisibleDialog } from "../hooks/composer-focus.js";
import { AgentationFeedback } from "../features/settings/components/AgentationFeedback.js";
import { AppShell } from "@mantine/core";
import { useViewportSize } from "@mantine/hooks";
import { ConfirmDialogProvider } from "../components/confirm/ConfirmDialogProvider.js";
import { WORKSPACE_HEADER_HEIGHT as headerHeight } from "../components/WorkspaceHeader.js";
import { MessageListContainer } from "../features/chat/transcript/components/MessageListContainer.js";
import { WidgetDock } from "../features/extensions/widgets/components/WidgetDock.js";
import { WidgetDisclosureProvider } from "../features/extensions/widgets/stores/WidgetDisclosureProvider.js";
import { placeWidgets } from "../features/extensions/widgets/utils/widget-placement.js";
import { AppControllerProvider, useAppController } from "./AppControllerContext.js";
import { atHome } from "./stores/app-state.js";
import { AppOverlays } from "./overlays/AppOverlays.js";
import { Home } from "../features/sessions/home/components/Home.js";
import { InboxPageContainer } from "../features/sessions/inbox/components/InboxPageContainer.js";
import { HeaderContainer } from "./components/HeaderContainer.js";
import { WorkspaceConnectionRecovery } from "./components/WorkspaceConnectionRecovery.js";
import { useWorkspaceConnection } from "./WorkspaceConnectionContext.js";
import { ComposerContainer } from "../features/chat/composer/components/ComposerContainer.js";
import { OverlayController, useOverlays } from "./overlays/OverlayController.js";
import { SessionActionsProvider } from "../features/sessions/actions/stores/SessionActionsProvider.js";
import { GlobalKeyboardController } from "./keyboard/GlobalKeyboardController.js";
import { InboxNoticeContainer } from "../features/sessions/inbox/components/InboxNoticeContainer.js";
import { PluginFileActionsProvider } from "./plugins/PluginFileActionsProvider.js";
import { WorkspaceNavigationProvider } from "./overlays/WorkspaceNavigationContext.js";
import { RegisteredPlugins } from "./plugins/RegisteredPlugins.js";
import { workspaceLayout } from "./utils/workspace-layout.js";
import { SidePanelProvider, PluginSidePanel, useSidePanel } from "./plugins/SidePanelProvider.js";

/** Breathing room between the last message and the composer. */
const FOOTER_GAP = 24;

export function App() {
  return (
    <AppControllerProvider>
      <ConfirmDialogProvider>
        <WorkspaceNavigationProvider><RegisteredPlugins>
          <OverlayController>
            <SessionActionsProvider>
              <Workspace />
            </SessionActionsProvider>
          </OverlayController>
        </RegisteredPlugins></WorkspaceNavigationProvider>
      </ConfirmDialogProvider>
    </AppControllerProvider>
  );
}

function Workspace() {
  const {app} = useAppController(selectLayout);
  const showingSettings = useOverlays().state.settings;
  const view = app.activeSessionId && !app.viewClosed && !app.closingSessionIds.includes(app.activeSessionId) ? "transcript" : "home";
  return <SidePanelProvider view={view}><GlobalKeyboardController /><PluginFileActionsProvider agentViewVisible={!showingSettings}><WidgetDisclosureProvider><AppContent /></WidgetDisclosureProvider></PluginFileActionsProvider></SidePanelProvider>;
}

function AppContent() {
  const chat = useAppController(selectLayout);
  const { app, state } = chat;
  const connection = useWorkspaceConnection();
  const unreachable = !!connection?.target.switched && app.connection !== "open" && !!app.error;
  const overlays = useOverlays();
  const settings = overlays.state.settings;
  const previousSettings = useRef(settings);
  useLayoutEffect(() => {
    const returned = previousSettings.current && !settings;
    previousSettings.current = settings;
    if (!returned || overlays.state.quickOpen || hasVisibleDialog()) return;
    if (!focusComposer()) document.querySelector<HTMLElement>("[data-projects-toggle]")?.focus({ preventScroll: true });
  }, [settings, overlays.state.quickOpen]);
  const [footerHeight, setFooterHeight] = useState(170);
  const home = atHome(app);
  const blockingConnection = unreachable && (home || !app.activeSessionId);
  const fullPage = home || blockingConnection;
  const { width } = useViewportSize();
  const panel = useSidePanel();
  const layout = workspaceLayout(width, overlays.state.projects, panel.opened, panel.expanded, panel.keepChat);
  const panelWidth = layout.right;
  const widgetsCanDock = layout.widgetsDocked;
  const { docked: widgetsDocked } = placeWidgets(state.widgets, widgetsCanDock);
  const workspaceLeft = typeof layout.left === "number" ? `${layout.left}px` : layout.left;

  return (
    <>
    <AgentationFeedback />
    <AppShell aria-hidden={settings || undefined} inert={settings || undefined} header={{ height: headerHeight }} padding={0} style={{
      visibility: settings ? "hidden" : undefined,
      "--pi-header-height": `${headerHeight}px`,
      "--pi-workspace-left": workspaceLeft,
      "--pi-workspace-right": `${panelWidth}px`,
      "--pi-projects-width": layout.sidebarWidth,
    } as CSSProperties}>
      <HeaderContainer />

      <div inert={layout.panelStacked || undefined} style={layout.panelStacked ? {visibility:"hidden"} : undefined}>
        {home ? null : <WidgetDock widgets={widgetsDocked} />}
      </div>

      <AppOverlays />

      <AppShell.Main inert={layout.panelStacked || undefined} style={layout.panelStacked ? {visibility:"hidden"} : undefined} ml={workspaceLeft} w={`calc(100% - ${workspaceLeft} - ${panelWidth}px)`} pb={fullPage ? 0 : footerHeight + FOOTER_GAP} h={fullPage ? `calc(100dvh - ${headerHeight}px)` : undefined}>
        <InboxNoticeContainer />
        <WorkspaceConnectionRecovery unreachable={unreachable} centered={fullPage} />
        {fullPage ? (!blockingConnection && (
          <Home>
            <InboxPageContainer />
          </Home>
        )) : (
          <MessageListContainer footerHeight={footerHeight + FOOTER_GAP} />
        )}
      </AppShell.Main>

      <div inert={layout.panelStacked || undefined} style={layout.panelStacked ? {visibility:"hidden"} : undefined}>
        {!blockingConnection && <ComposerContainer onHeightChange={setFooterHeight} widgetsDocked={widgetsCanDock} />}
      </div>
      <PluginSidePanel stacked={layout.panelStacked} />
    </AppShell>
    <SettingsContainer open={settings} onBack={overlays.backFromSettings} onDismiss={overlays.dismissSettings} />
    </>
  );
}
