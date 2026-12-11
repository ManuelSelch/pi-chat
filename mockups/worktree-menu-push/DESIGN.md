# Worktree quickswitcher

- Revision: 3. Status: approved (quickswitcher variant). Replaces revision 1's long popup.
- Goal: keyboard-first worktree actions in the existing quickswitcher visual language.
- No separate plus or branch dropdown. Clicking the branch opens quickswitcher filtered to `/ worktree`; Push is searchable there too.
- Cmd/Ctrl+O (also Shift+O) opens All. Type `push` or `new worktree`, use arrows/Enter; Tab cycles existing scopes. Escape closes. Keyboard shortcuts act within the feature iframe; click the feature first when focus is on the outer review toolbar.
- Existing scopes retained: All, Folders, Worktrees, Sessions, Actions. Fake entities make scope changes reviewable; no production catalogue connection.
- Repository and branch use spacing and a branch icon, not slash separators. Push status/commit count sits separately on the right; actual slashes inside branch names remain intact.
- Action rows identify the active repository/branch. Create/Move open forms in the same modal; Back preserves search. Merge/Remove retain confirmation dialogs.
- Configured upstream: Push starts directly with inline progress. First push: choose remote and explicitly push/set upstream. No force push.
- States: worktree actions, header only, all results, search push, first push, rejection, up to date, no remote, primary checkout, creation.
- Merge/Remove disabled on primary checkout. Up-to-date/no-remote Push is disabled with context.
- Responsive modal and truncating result context; preserve conversation and core header controls.
- All Git, session and composer actions are local simulations. No real Git/backend requests; simulated rejection remains rejected on retry.
- Reuses prior lifecycle confirmation dialogs for context; does not authorize changes to their production behavior.
- Assumptions: remotes origin/upstream and three committed changes to push. Real action contribution wiring, context capture and safety rules need scenario approval.
- Toolbar changes reload the feature and reset local interactions. Agentation development-only.
- Verification: HTTP/module serving only; browser interactions and visual review pending.
- Approval: user explicitly said “approved” after reviewing revision 3's separate repository/branch context and Push badge. This approves visual/interaction intent, not production scenario outcomes. Prior approved lifecycle mockup preserved unchanged.
