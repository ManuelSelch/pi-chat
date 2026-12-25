import { selectNavigation } from "../../../../app/stores/chat-selectors.js";
import { useState } from "react";
import { useAppController } from "../../../../app/AppControllerContext.js";
import { useInboxRows } from "../hooks/use-inbox-rows.js";
import { useSessionArchive } from "../../actions/stores/SessionActionsProvider.js";
import { InboxPage } from "./InboxPage.js";

export function InboxPageContainer() {
  const chat = useAppController(selectNavigation);
  const archive = useSessionArchive(chat.inbox.archive);
  const rows = useInboxRows(chat.app, chat.inbox.later, chat.inbox.archivingPaths);
  const [laterOpen, setLaterOpen] = useState(false);
  return <InboxPage rows={rows} later={chat.inbox.later} pending={chat.inbox.pending || chat.app.connection !== "open"} error={chat.inbox.error}
    laterOpen={laterOpen} onLaterToggle={() => setLaterOpen(value => !value)}
    onOpen={(row, later) => {
      if (later && row.path) void chat.inbox.resume(row.path);
      else if (row.sessionId) chat.focusTab(row.sessionId);
      else if (row.path) void chat.inbox.select(row.path);
    }}
    onPark={row => { const target = row.sessionId ?? row.path; if (target) void chat.inbox.park(target); }}
    onArchive={row => { if (row.path) archive(row.path); }} />;
}
