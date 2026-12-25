import { useConfirmDialog } from "../../components/confirm/ConfirmDialogProvider.js";
import { useHasSessionDrafts } from "../../features/sessions/drafts/stores/SessionDraftProvider.js";
import { SavedServerMenu } from "../../features/settings/server/components/SavedServerMenu.js";
import type { ServerProfileControls } from "../ServerProfilesContext.js";
import { usePluginDraftIds } from "../plugins/PluginProvider.js";

export function WorkspaceServerMenu({ profiles, status, dismissDrawer }: {
  profiles: ServerProfileControls;
  status: "connected" | "connecting" | "disconnected";
  dismissDrawer(): void;
}) {
  const { confirm } = useConfirmDialog();
  const drafts = useHasSessionDrafts();
  const pluginDrafts = usePluginDraftIds();
  async function change(action: () => void) {
    dismissDrawer();
    if ((drafts || pluginDrafts.length > 0) && !await confirm({
      title: "Switch servers?",
      body: "Switching discards unsent drafts in all tabs. Running sessions stay on their server.",
      confirmLabel: "Continue",
    })) return;
    action();
  }
  return <SavedServerMenu servers={profiles.servers} local={profiles.local} active={profiles.active} status={status} error={profiles.error}
    onSelect={origin => { if (origin !== profiles.servers.selected) void change(() => profiles.select(origin)); }}
    onAdd={() => { void change(profiles.add); }} />;
}
