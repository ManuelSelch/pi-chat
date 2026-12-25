import { selectQuickOpen } from "../../../../app/stores/chat-selectors.js";
import { useMemo, type ReactNode } from "react";
import { useHotkeys } from "@mantine/hooks";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { atHome, visibleTabs } from "../../../../app/stores/app-state.js";
import { useOverlays } from "../../../../app/overlays/OverlayController.js";
import { useSessionActions } from "../../actions/stores/SessionActionsProvider.js";
import { hasVisibleDialog } from "../../../../hooks/composer-focus.js";
import { QuickOpen } from "./QuickOpen.js";

export function QuickOpenContainer({ render }: { render?: (content: ReactNode) => ReactNode }) {
  const { app, state, openSession, openProject, newSession, inbox, focusTab, prompt, completeCommandArguments } = useAppController(selectQuickOpen);
  const { actions } = useSessionActions();
  const overlays = useOverlays();
  const opened = overlays.state.quickOpen;
  const laterPaths = useMemo(() => new Set(inbox.later.map(row => row.path)), [inbox.later]);

  function openQuickSwitcher() {
    if (overlays.state.settings) return;
    if (overlays.projectsPresentation === "drawer") overlays.close("projects");
    overlays.open("quickOpen");
  }

  useHotkeys(
    [
      ["mod+K", () => { if (overlays.state.quickOpen || (!overlays.anyOpen && !hasVisibleDialog())) overlays.openQuickSwitcher("/"); }],
      ["mod+shift+O", openQuickSwitcher],
      ["mod+O", openQuickSwitcher],
    ],
    [],
  );

  const content = <QuickOpen
        embedded={!!render}
        opened={opened}
        onClose={() => overlays.close("quickOpen")}
        onOpenSettings={() => {
          if (overlays.projectsPresentation === "drawer") overlays.close("projects");
          overlays.openSettings("quickOpen");
        }}
        resume={overlays.resumeQuickOpen}
        initialQuery={overlays.quickOpenQuery}
        request={overlays.quickOpenRequest}
        catalogue={app.catalogue}
        tabs={visibleTabs(app)}
        onOpenSession={openSession}
        onFocusSession={focusTab}
        onOpenProject={openProject}
        onNewSession={(path) => { void newSession(path); }}
        actions={actions}
        piCommands={!atHome(app) && app.connection === "open" && (state.status === "idle" || state.status === "running") && !state.prompts?.length ? state.actions?.commands : undefined}
        sessionId={app.activeSessionId}
        completeArguments={completeCommandArguments}
        runPiCommand={prompt}
        laterPaths={laterPaths}
      />;
  return render ? render(content) : content;
}
