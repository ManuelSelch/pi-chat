# Worktree lifecycle

- Revision: 3. Status: in review. Approval: none.
- Preferred direction: header menu, per user feedback. This preference is not implementation approval.
- Creation is branch + base + Create only; no first-message field, path, or redundant Cancel button. Header close dismisses it; successful creation opens an empty session.
- Feedback applied: removal always closes referencing idle sessions; no separate session-closing toggle. Smaller confirmation with branch, conditional warnings, one consequence summary, and actions.
- Goal: quickly create a worktree session, merge it back, and remove it safely. Session organization is not the goal.
- Scope: isolated mockups; no production changes or real Git operations.

## Alternatives

- `?concept=menu`: branch menu holds merge/remove; header plus opens quick creation. Least persistent UI.
- `?concept=bar`: compact worktree action bar keeps merge and removal visible beside the branch.
- `?concept=panel`: worktree side panel shows target, status, sessions, and lifecycle actions together.
- Each alternative supports the same creation, merge, and removal dialogs. Flat existing session sidebar is unchanged in intent and only minimally represented.

## Review paths

- Header plus → New worktree session → branch/base → Create → empty session in the new worktree. No message is sent.
- Branch menu/action bar/side panel → Merge → inspect source/target and summary → Merge, optionally remove afterward.
- Removal explicitly retains branch and saved conversations. Confirming removal always closes referencing idle sessions and returns to main checkout before directory deletion; there is no separate closure consent toggle. Merge-and-remove follows the same rule.
- Multiple sessions per worktree remain valid. Newly created worktrees start with one session.
- Removal without merging warns that commits remain only on the retained branch.
- Dirty state blocks merge and requires explicit discard consent for removal. Working sessions block merge/removal.
- Conflict simulation aborts the merge, reports target unchanged, and keeps the worktree; change the mock Git-state selector to Clean to simulate resolving it.
- Setup failure keeps the worktree without opening the session; retry simulates successful setup and session opening.
- Narrow viewports use overlay side panels; header controls close them. No animation beyond Mantine defaults.

## Direct states

- `?concept=menu&state=create`: quick-create dialog.
- `?concept=bar&state=merge`: merge confirmation.
- `?concept=panel&state=remove`: removal confirmation.
- `state=dirty`, `state=conflict`, `state=running`: merge with the selected safety condition.
- `state=setup-error`: creation dialog in recoverable setup-error state.
- `state=merged`: worktree already merged, ready for removal.
- Top Git-state selector is a prototype review control, not proposed production UI.

## Proposed behavior and limitations

- Uses named branches and the existing ~/.worktrees location convention.
- New creation/bootstrap and closing idle sessions before removal are design proposals, not approved extension behavior. The current extension refuses removal while its own session runs there; safe navigation/session release requires technical design and executable scenario approval.
- Real merge targets must reflect the primary checkout's actual branch, not blindly reuse creation base. Both are main/develop consistently in this fake environment.
- Create/setup delay, sessions, commits, files, dirty state, conflicts, and all success results are simulated locally. No filesystem, editor, Git, agent, or setup calls.
- Git summaries are fixed illustrative data, not recalculated history. Session sidebar/history and New session here are abbreviated context, not a complete session-management implementation.
- No branch deletion, push, PR workflow, automatic commit, automatic session stopping, bulk cleanup, or production persistence.
- Existing archive/Later and other app capabilities are omitted, not removed. Saved conversations surviving directory deletion does not imply they can execute without a valid checkout.
- Agentation is local/copy-and-paste only. HTTP/module checks are not browser rendering or interaction verification.

## Review

- Review the preferred header-menu direction, creation friction, and merge/removal confirmation.
- Copy Agentation annotations as one Markdown batch and paste into chat.
- No design or scenario approval received. Earlier organization-focused concepts are superseded, not implementation requirements.
