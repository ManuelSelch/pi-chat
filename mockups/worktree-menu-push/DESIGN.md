# Worktree menu & push

- Revision: 1. Status: in review; not approved.
- Goal: make creation discoverable in the existing left branch popup and add branch push.
- One branch trigger; remove the separate header plus. Preserve core header actions and the conversation layout.
- Popup groups: Sessions (New session, New in main), Worktrees (New worktree, Move session), Git (Push branch, Merge, Remove).
- Create/Move replace the popup contents at the same anchor, with Back and Close controls; branch and base form retained.
- Configured upstream: Push starts directly with inline progress. First push: choose remote and explicitly push/set upstream. No force push.
- States: ready, first push, rejection, up to date, no remote, primary checkout, creation. Merge/Remove disabled on primary checkout; creation and Push remain available.
- Responsive: popup limited to viewport width; branch truncates; retain existing compact mobile layout.
- All Git, session and composer actions are local simulations. No real Git or backend requests; simulated rejection remains rejected on retry.
- Reuses prior lifecycle confirmation dialogs for context; does not authorize changes to their production behavior.
- Assumptions for review: remotes origin/upstream; normal state has three committed changes to push. Real remote resolution and safety rules require scenario approval.
- Toolbar state changes reload the feature and reset local interactions. Agentation is development-only.
- Validation: HTTP/module serving checks only; user visual and interaction review pending.
- Approval: none. Prior approved lifecycle mockup preserved unchanged.
