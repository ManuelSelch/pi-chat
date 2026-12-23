import type { ReactNode } from "react";
import { WorkspaceModal } from "../../components/WorkspaceModal.js";
import { usePluginWorkspace } from "../plugins/PluginProvider.js";
import { useOverlays } from "./OverlayController.js";

/** One modal for the switcher and its plugin workspaces. */
export function WorkspaceNavigationContainer({ search }: { search: ReactNode }) {
  const overlays = useOverlays();
  const workspace = usePluginWorkspace();
  const settings = overlays.state.settings;
  const opened = !settings && (!!workspace || overlays.state.quickOpen);

  function back() {
    workspace?.onClose();
    overlays.resumeQuickSwitcher();
  }
  function close() {
    workspace?.onClose();
    overlays.close("quickOpen");
  }

  return <WorkspaceModal opened={opened} onClose={close}
    title={workspace?.title ?? "Quick switcher"} header={!!workspace} focusContent={!!workspace}
    onBack={workspace ? back : undefined} instantExit={settings} keepMounted>
    <div hidden={!!workspace}>{search}</div>
    {workspace?.content}
  </WorkspaceModal>;
}
