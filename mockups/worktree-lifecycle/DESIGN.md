# Worktree lifecycle

- Revision: 8. Status: in review for moving an existing session into a new worktree. Prior revision 6 header-menu approval remains the baseline, not approval of this addition.
- Approval evidence: user said “mockup approved. use variant 01 header menu”. Approved source: revision 6, Git commit 3226204.
- Scenario approval and production implementation authorization remain separate.
- Goal: quickly create a worktree session, merge it back, and remove it safely. Session organization is not the goal.
- Scope: isolated mockups; no production changes or real Git operations.
- Reference: [T3 Code comparison and deliberate differences](T3-COMPARISON.md).

## Current design

- Header plus directly opens an anchored creation popover: branch input, inline From selector, Create. Header close dismisses it.
- No first message, path, Cancel button, extra workspace mode, or automatic naming. Header-plus creation opens an empty session immediately.
- Move opens the same compact form anchored to the branch control: branch + flexible-width base selector + icon-only submit (accessible name: Create worktree and move session). No explanatory paragraph. Default base is the current branch; moving from main defaults to main.
- Moving retains the current conversation, title, sent mock messages, and composer draft; only the execution checkout changes. The new worktree contains the moved session, not a second empty conversation. Source checkout files are unchanged; uncommitted source edits are not implicitly transferred.
- Moving is blocked while the simulated session is working. Setup failure keeps the conversation in its original checkout; retry continues the move.
- Compact branch menu: New session, New in main, Move, Merge, Remove. Both session actions use the same chat-plus icon. Merge target stays explicit in its confirmation; shorter labels do not change actions.
- Merge confirmation: plain source → target row, small commit/file summary, optional removal, conditional warnings, one action. No redundant Cancel or checkout path.
- Removal confirmation: branch, conditional warnings, one consequence summary, one action. No session-closing toggle.
- Removal always closes referencing idle sessions and returns to main checkout; branch and saved conversations are kept.
- Multiple sessions per worktree remain valid. New worktrees start with one session.
- Working sessions block merge/removal. Dirty state blocks merge and requires explicit discard consent for removal. Both checkouts must be clean to merge.
- Conflict simulation aborts the merge, reports target unchanged, and keeps the worktree. Setup failure keeps the worktree without opening a session; retry simulates recovery.
- Narrow viewports retain compact popovers and overlay side panels. Mantine default motion only.

## Review links and controls

- Shared single-window review: open `/`, then use the [shared dev toolbar](../dev-toolbar/DESIGN.md) to switch page, variant, state, Git risk, and toggles. Embedded mode hides the older per-page controls; this is review infrastructure, not an approved application-layout change.

- `state=main`: discussion on main; branch menu → Move → arrow submit. `state=move` opens that form; `state=move-error` shows recoverable setup failure. These states are registered in the shared dev toolbar.
- `?concept=menu`: preferred header design. `&state=create`, `&state=merge`, `&state=remove`: open its respective control.
- `state=dirty`, `state=conflict`, `state=running`: merge with the selected safety condition.
- `state=setup-error`: creation popover in recoverable setup-error state. `state=merged`: ready for removal.
- Lower-left Mockup control reveals the Git-state selector and earlier action-bar/side-panel alternatives; not proposed application UI.
- After simulating a conflict, change Git state to Clean to simulate resolution before retrying.
- Earlier alternatives remain accessible with `?concept=bar` and `?concept=panel`; neither is approved.
- Agentation is local/copy-and-paste only. Paste the collected annotation batch into chat.

## Limitations

- Fake React state only; no filesystem, Git, agent, editor, setup, persistence, or network operations.
- New bootstrap/session release is proposed behavior. The extension currently refuses removing its own cwd; safe navigation/session release needs technical design and executable scenario approval.
- Real merge targets must reflect the primary checkout's actual branch, not blindly reuse creation base. Both are consistently main/develop in this fake environment.
- Commit/file summaries are fixed illustrative data. Session sidebar/history and checkout switching are abbreviated, not complete session management.
- Branch deletion, push, PR workflow, automatic commit/cleanup, and production persistence remain out of scope.
- Existing archive/Later and other app capabilities are omitted, not removed. Retaining saved conversations does not guarantee execution without a valid checkout.
- HTTP/module serving checks do not prove browser rendering or interactions. Browser automation and screenshots are not requested.
- Variant 01 revision 6 design approved; revision 8 move-session addition not yet approved. No executable scenario approval received. Earlier organization-focused concepts are superseded, not implementation requirements.
