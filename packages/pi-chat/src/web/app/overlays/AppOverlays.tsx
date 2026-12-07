import { selectPrompts } from "../stores/chat-selectors.js";
import { InboxContainer } from "../../features/sessions/inbox/components/InboxContainer.js";
import { useAppController } from "../AppControllerContext.js";
import { PromptModal } from "../../features/extensions/prompts/components/PromptModal.js";
import { QuickOpenContainer } from "../../features/sessions/quick-open/components/QuickOpenContainer.js";
import { PluginOverlayOutlet } from "../plugins/PluginProvider.js";
import { SettingsContainer } from "../../features/settings/components/SettingsContainer.js";
import { WorkspaceNavigationContainer } from "./WorkspaceNavigationContainer.js";

/** App-level assembly; search and Settings share a persistent modal surface. */
export function AppOverlays() {
  const chat = useAppController(selectPrompts);
  return (
    <>
      <PromptModal key={JSON.stringify([chat.app.serverInstanceId, chat.app.activeSessionId])} prompt={chat.promptPresentation.prompt} draft={chat.promptPresentation.draft}
        onDraftChange={chat.promptPresentation.update} minimized={chat.promptPresentation.minimized}
        onMinimize={chat.promptPresentation.minimize} disabled={chat.promptPresentation.disabled}
        onRespond={chat.promptPresentation.respond} />
      <SettingsContainer render={settings => <QuickOpenContainer render={search => <WorkspaceNavigationContainer search={search} settings={settings} />} />} />
      <InboxContainer />
      <PluginOverlayOutlet />
    </>
  );
}
