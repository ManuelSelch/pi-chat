import { selectNavigation } from "../../../../app/stores/chat-selectors.js";
import { useEffect, useRef, useState } from "react";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { useOverlays } from "../../../../app/overlays/OverlayController.js";
import { focusComposer } from "../../../../hooks/composer-focus.js";
import { useInboxRows } from "../hooks/use-inbox-rows.js";
import { InboxView } from "./InboxView.js";
import { useServerProfiles } from "../../../../app/ServerProfilesContext.js";
import { WorkspaceServerMenu } from "../../../../app/components/WorkspaceServerMenu.js";

export function InboxContainer() {
  const chat = useAppController(selectNavigation);
  const overlays = useOverlays();
  const profiles = useServerProfiles();
  const [laterOpen, setLaterOpen] = useState(false);
  const rows = useInboxRows(chat.app, chat.inbox.later, chat.inbox.archivingPaths);
  // Open session navigation once when the shell mounts.
  const open = useRef(overlays.open);
  useEffect(() => { open.current("projects"); }, []);
  return <InboxView opened={overlays.state.projects && (!overlays.state.settings || overlays.projectsPresentation === "sidebar")} presentation={overlays.projectsPresentation} immediateExit={overlays.state.settings}
    activeSessionId={chat.app.activeSessionId} pending={chat.inbox.pending || chat.app.connection !== "open"}
    rows={rows} later={chat.inbox.later}
    serverMenu={profiles && <WorkspaceServerMenu profiles={profiles}
      status={chat.app.connection === "open" ? "connected" : chat.app.error ? "disconnected" : "connecting"}
      dismissDrawer={() => { if (overlays.projectsPresentation === "drawer") overlays.close("projects"); }} />}
    error={chat.inbox.error}
    laterOpen={laterOpen} onLaterToggle={() => setLaterOpen(value => !value)}
    onClose={() => overlays.close("projects")} onCloseSession={chat.closeTab}
    onSettings={() => { if (overlays.projectsPresentation === "drawer") overlays.close("projects"); overlays.openSettings(); }}
    onSelect={id => { chat.focusTab(id); if (overlays.projectsPresentation === "sidebar") focusComposer(); }} onOpenSaved={path => void chat.inbox.select(path)} onPark={id => void chat.inbox.park(id)} onResume={path => void chat.inbox.resume(path)}
    onArchive={path => void chat.inbox.archive(path)} />;
}
