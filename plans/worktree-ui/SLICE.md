# Worktree UI: create and move

- Status: scenario draft, not approved for implementation. No production changes.
- Visual baseline: [approved revision 8](../../mockups/worktree-lifecycle/DESIGN.md), source `bf51a18`, variant 01 header menu.
- First slice: header-plus creates an empty conversation in a new worktree; Move continues the current idle conversation in a new worktree. Merge/removal remain a later slice, requiring separate scenarios and acceptance.

## Agreed decisions

- Archive the original saved conversation after successful Move; retain its file as a recoverable copy without a duplicate active entry. Do not archive on cancellation/failure. An unwritten empty session has no original saved file to archive.
- Creation/setup means Git checkout plus session/runtime initialization; no dependency-install scripts or new setup-hook configuration.
- Preserve moved transcript, title and unsent composer draft. Do not transfer source checkout edits. Keep the primary checkout's branch, HEAD, files and dirty state unchanged.
- Worktree base is explicit for creation and defaults to the current branch for Move. A branch already checked out elsewhere must fail safely.
- Busy Move must not interrupt the active turn. Retry after target initialization failure reuses the already-created worktree; no hidden second checkout or conversation.

## Executable draft and mechanics

- [Browser scenarios](../../packages/pi-chat/testing/e2e/worktree-session-lifecycle.spec.ts) reuse coverage fixtures, `PiChatBrowserDriver`, and existing Sessions/Projects/Chat/Focus/Inbox drivers.
- New driver methods explicitly throw. Existing assertions/driver semantics remain unchanged. Test state: scaffolded/not run, not behavioral red or green.
- Sessions owns header actions, navigation, opaque-handle replacement, title/history assertions, runtime fault injection, retry, and real-tool probes. Projects owns disposable Git setup/checks. Chat owns exact transcript counts; Focus retains its existing no-refocus assertions. Create/Move/retry actions must not open navigation, click the composer, or repair focus; scenarios assert composer focus before any session-selection assertions.
- Existing Git-root setup is reused. Add only isolated branch/checkouts and a one-shot target-runtime failure to existing TestWorld mechanics after approval. Runtime replacements currently require child paths; fixture worktrees must stay within the test-owned root and be excluded from primary user-file assertions explicitly, never by ignoring arbitrary changes.
- Tool-directory evidence must invoke real runtime tools against worktree-only probes and verify writes do not reach the primary checkout; labels or snapshot cwd alone are insufficient. Add scripted tool-call support to the existing harness, not a second fake runtime.
- Existing held-response control and Inbox completion are reused for busy-state recovery. Replacement harness scripts currently restart and omit held/tool-call behavior; reconcile remaining script consumption and tool support before treating those cases as executable evidence.
- Initialization failure must occur after Git creation but before the source is replaced/archived. Retry assertions count real registered worktrees. Never substitute a fake success notification.

## Technical direction for approval

- Reuse the native extension's Git/controller and session-entry behavior; do not implement Git in browser components or make model prompts perform lifecycle work.
- Server admits operations against a captured session/repository and owns idle checks and authoritative results. SDK owns request/response transport; Chat owns form state, selection, and draft handover.
- Current slash-command entry forks persisted history and switches runtime; it does not archive the original or transfer Chat drafts. Header-plus must use create-only semantics before opening a fresh session, not accidentally fork the source conversation.
- Existing `session.replaced` transfers selection, but saved-path changes need explicit composer-draft handover. Archive the source only after the continuation is usable; do not delete history.
- Inspect/extend the smallest structured extension/server bridge. Raw slash-command admission/notifications do not prove completion, and current command paths bypass the required busy guard. Any external extension API change must be surfaced before changing another repository.
- Keep current standalone slash commands and existing session/archive/Later flows. Expose optional worktree controls only when available; no silent fallback to running in main.
- Follow-up lower-boundary coverage must assert backend busy admission and uncertain-outcome reconciliation, including no automatic mutation replay. Browser scenarios do not by themselves prove these concurrency guarantees.

## Approval scope and limits

- Source-history and setup-scope decisions were explicitly selected by the user before drafting.
- Scenario approval remains outstanding; technical investigation and mockup approval do not authorize production changes.
- Draft verification: Pi pipeline `lint` and `build` passed against this worktree's dirty scenario/scaffold changes. Build reports its existing large-chunk warning. Behavioral scenarios have not run; new methods remain explicit throwing scaffolds, not behavioral red or green.
- No branch deletion, merge/removal, new project setup scripts, automatic commits, pushes, PRs, or feature-sidebar redesign in this slice.
- Architecture decisions requiring unrelated API/package work, or changes weakening these outcomes, require renewed approval.
