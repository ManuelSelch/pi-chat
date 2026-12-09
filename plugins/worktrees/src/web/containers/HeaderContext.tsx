import { useState } from "react";
import { HeaderContext as HeaderContextView } from "../components/HeaderContext.js";
import { WorktreesForm } from "../components/WorktreesForm.js";
import { useWorktrees } from "../stores/WorktreesProvider.js";

export function HeaderContext() {
  const w = useWorktrees();
  const [menuOpened, setMenuOpened] = useState(false);
  return <HeaderContextView
    branch={w.currentBranch}
    disabled={!w.sessionId}
    submitting={w.submitting}
    menuOpened={menuOpened && !w.mode}
    moveOpened={w.mode === "move"}
    failure={!w.mode ? w.sessionFailure?.message : undefined}
    onMenuChange={opened => { if (opened) w.dismiss(); setMenuOpened(opened); }}
    onClose={w.close}
    onMove={() => { setMenuOpened(false); w.open("move"); }}
    onFreshSession={w.freshSession}
  >
    <div role="dialog" aria-label="Move session to worktree"><WorktreesForm /></div>
  </HeaderContextView>;
}
