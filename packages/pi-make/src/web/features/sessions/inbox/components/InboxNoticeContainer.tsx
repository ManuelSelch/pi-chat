import { useAppController } from "../../../../app/AppControllerContext.js";
import { selectInbox } from "../../../../app/stores/chat-selectors.js";
import { InboxNotice } from "./InboxNotice.js";

export function InboxNoticeContainer() {
  const inbox = useAppController(selectInbox);
  return <InboxNotice error={inbox.error} onDismiss={inbox.dismissError} />;
}
