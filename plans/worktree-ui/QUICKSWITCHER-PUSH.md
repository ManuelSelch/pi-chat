# Quickswitcher actions and branch Push

- Status: executable scenario draft; approval required before production changes.
- Visual baseline: [approved revision 3](../../mockups/worktree-menu-push/DESIGN.md), variant `quickswitcher`. User explicitly approved after separator feedback.
- Scope: replace the plugin's plus/dropdown entry points with quickswitcher actions; add explicit branch Push. Existing widget/git-status extensions, commits, fetch/pull/rebase, force push and branch deletion are excluded.

## Proposed behavior

- Cmd/Ctrl+O remains the normal quickswitcher, with all existing scopes/entities/core actions. Worktree actions are searchable by name in All and Actions; `/ worktree` includes Push as well as creation, Move, Merge and Remove.
- Branch click opens that filtered search; remove only the Worktrees header plus/dropdown. Preserve native header controls and native extension commands. Retain New session/New in main as actions; do not duplicate core New session.
- Rows identify the active repository and branch with spacing and a branch icon. Push count/state is separate, never slash-delimited. Keep actual branch-name slashes.
- Create/Move/Push open inside the shared workspace modal, not a second stacked dialog. Back restores search/selection; Escape/Close restores composer focus/draft. Merge/Remove still require their existing confirmations and retain their actual lifecycle semantics.
- Existing upstream: push only the displayed branch to that upstream's remote/ref, even if its remote branch name differs. No implicit push of other branches/tags.
- First push: list configured remote names; prefer origin, otherwise the only remote, otherwise require selection. Explicit confirmation sets upstream to the same-name branch on the chosen remote; failed push must not set it.
- No remote, detached HEAD, disconnected, busy checkout or known up-to-date state disables Push with a reason. Counts use local tracking refs, not a background fetch; remote divergence can still reject the push.
- Dirty files do not block publishing existing commits; never stage, commit, discard or transfer them. Primary-checkout branches may be pushed too.
- Revalidate captured session/path, branch/HEAD and destination config at mutation time. Changed context is rejected, never silently redirected. Reuse scoped idle admission for every session in the source checkout.
- Show progress; prevent duplicate submissions. Rejection/network/authentication errors are actionable and sanitized, never force-push or auto-retry. Explicit Retry reinspects first; stale/deactivated session replies never reopen a result in another session.
- Use existing Git credentials noninteractively, preserve normal hooks, bound subprocess lifetime, redact secrets/remote credentials in errors. No credential-entry UI in this slice.

## Ownership and technical direction

- Reuse SDK plugin commands (`menus`) and the existing SessionActionsProvider → QuickOpen path. Plugin owns action hooks, availability, forms and typed Push RPC; Chat must not hard-code Worktrees actions or import its stores.
- Add only generic shell navigation/content capabilities needed to open filtered search and host plugin action content inside the shared WorkspaceModal. Preserve Settings/Back and the ordinary generic command path; add focused synthetic-plugin contract tests for these generic capabilities during implementation.
- Reuse existing overlay focus ownership, provider activation guards and captured-session request handling. Disabling Worktrees withdraws its commands/content/RPC without altering sessions or checkouts.
- Extend the existing plugin Git port and scoped host orchestration. Use explicit single-branch refspecs and no force/mirror/all/tags switches; do not run shell-built commands or a model-driven push.

## Executable draft and boundary

- [Scenario-by-scenario review](QUICKSWITCHER-PUSH-SCENARIOS.md) links each executable example with Given/When/Then and its verification boundary.

- [Host scenarios](../../plugins/worktrees/src/host/__tests__/push.scenarios.test.ts): real managed RPC + Git/local bare remotes, including custom upstream, chosen first remote, primary branch, invalid/stale contexts, divergence/retry, unavailable remote, busy sibling and plugin withdrawal.
- [UI scenarios](../../plugins/worktrees/src/web/__tests__/push.scenarios.dom.test.ts): plugin command hooks and real Mantine with controlled replies; progress/duplicates, first-push consent, explicit retry, availability reasons and stale reply suppression. This does not prove shell navigation or real Git.
- [Browser scenarios](../../packages/pi-chat/testing/e2e/worktree-quickswitcher.spec.ts): actual keyboard/branch entry, one workspace dialog, Back/search restoration, source draft/focus at desktop/phone widths, first push through a local bare remote, and disable/re-enable.
- Reuse WorktreeHostDriver, WorktreeUiDriver, BrowserSessionsDriver, QuickOpenFolderPathDriver, BrowserProjectsDriver and existing focus/settings drivers. No new harness or new driver owners.
- New methods are typed, explicitly throwing scaffolds. Remote fixtures/assertions belong to host/project drivers; search/keyboard/Back belongs to quick-open; session/form operations belong to sessions. No selector mechanics in scenarios.
- `shouldKeepPushSourceUnchanged` must assert local HEAD/files, transcript, selected session, archive/close events and worktree inventory; successful push may update tracking refs/upstream config only. Rejection assertions additionally prove remote refs/upstream remain unchanged; busy assertions preserve the running session.
- Browser actions/assertions never repair composer focus before an explicit focus check. A successful RPC or a success banner alone is not proof of a real remote push; inspect the bare remote ref.

## Existing coverage migration requiring approval

- Preserve all creation/Move/merge/removal and optional-plugin outcomes. Migrate their entry mechanics to commands and replace obsolete exact menu/plus assertions with equivalent command availability, single-instance and withdrawal assertions; do not delete behavior coverage.
- Header-menu dismissal/failure/focus regressions become search/Back/Close regressions, retaining no-extra-session/no-unexpected-request guarantees. Primary Merge/Remove remain disabled; existing confirmation summaries, discard consent, archival and Home results remain unchanged.
- Approved mockup reuses older mock confirmation dialogs for context; it does not override the production merge/removal contract (including Home after archival).
- Update header/create scenario titles to match the new entry point while preserving transcript/title/draft/tool-context assertions. Native slash-command coverage stays unchanged.

## Review and verification

- Mockup preview stopped; approved files preserved. No production changes made.
- Scenarios: scaffolded, not run; no behavioral red/green claim. Pipeline not run during drafting. `git diff --check` passes.
- Approve these scenario files, throwing-driver additions, behavior/coverage migration and technical direction before test mechanics/production implementation.
