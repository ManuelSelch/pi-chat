import { HeaderContext as HeaderContextView } from "../components/HeaderContext.js";
import { useWorktrees } from "../stores/WorktreesProvider.js";

export function HeaderContext() {
  const w = useWorktrees();
  return <HeaderContextView branch={w.currentBranch} disabled={!w.sessionId || !w.host.connected} onOpen={() => {
      w.dismiss();
      if (w.push.phase !== "reading" && w.push.phase !== "pushing") w.push.close();
      w.host.openQuickSwitcher("/ worktree");
    }} />;
}
