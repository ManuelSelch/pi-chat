# T3 Code comparison

- Basis: current public source and user docs, not an automated browser inspection or screenshot comparison.
- [Workspace selector](https://github.com/pingdotgg/t3code/blob/main/apps/web/src/components/BranchToolbarEnvModeSelector.tsx): compact icon + label + chevron, grouped workspace options, no creation wizard.
- [Branch toolbar](https://github.com/pingdotgg/t3code/blob/main/apps/web/src/components/BranchToolbar.tsx) and [labels](https://github.com/pingdotgg/t3code/blob/main/apps/web/src/components/BranchToolbar.logic.ts): “New worktree”, “Current checkout”, “Current worktree”, and “From {branch}” distinguish workspace choice from base selection. Controls can appear near the composer or in details.
- [Thread documentation](https://github.com/pingdotgg/t3code/blob/main/docs/user/thread-sidebar.md): explicit “New thread in this worktree” preserves reuse without silently sharing a fresh worktree.
- [Source-control documentation](https://github.com/pingdotgg/t3code/blob/main/docs/user/source-control.md): documents PR review/merging; not evidence that T3 has our proposed local merge-and-remove dialog.

## Applied to revision 4

- Replace the centered creation modal with an anchored, compact popover: branch input, inline From selector, Create.
- Header plus directly opens creation, removing an intermediate action menu. This is our adaptation, not a claim about T3's exact plus-button behavior.
- Keep the user's preferred header placement rather than moving controls into the composer.
- Branch menu owns session reuse and current-worktree merge/remove actions; no duplicate creation entry.
- Simplify merge presentation to a plain source → target row, small summary, optional removal, conditional errors, and one action.
- Keep mock review controls collapsed in the lower-left, outside the proposed application interface. Remove the persistent path below the composer.

## Deliberately different

- Create immediately opens an empty session; no prompt or first-send requirement.
- Keep explicit local merge and removal rather than adding PR or automatic-cleanup flows.
- All referencing sessions must be idle. Confirmed removal closes them, retains branch/history, and returns to main checkout.
- No automatic branch generation, new defaults, branch deletion, or implicit cleanup added. Named branch and base remain user-controlled.
