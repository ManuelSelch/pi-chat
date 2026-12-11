import { HeaderContext as HeaderContextView } from "../components/HeaderContext.js";
import { LifecycleDialog } from "../components/LifecycleDialog.js";
import { useWorktrees } from "../stores/WorktreesProvider.js";

export function HeaderContext() {
  const w = useWorktrees();
  return <>
    <HeaderContextView branch={w.currentBranch} disabled={!w.sessionId || !w.host.connected} onOpen={() => {
      w.dismiss();
      if (w.push.phase !== "reading" && w.push.phase !== "pushing") w.push.close();
      w.host.openQuickSwitcher("/ worktree");
    }} />
    <LifecycleDialog action={w.lifecycle} details={w.details} failure={w.lifecycleFailure?.message} blocked={w.lifecycleBlocked}
      submitting={w.submitting} removeAfterMerge={w.removeAfterMerge} discard={w.discard}
      onRemoveAfterMerge={w.setRemoveAfterMerge} onDiscard={w.setDiscard} onConfirm={w.submitLifecycle} onClose={w.dismissLifecycle} />
  </>;
}
