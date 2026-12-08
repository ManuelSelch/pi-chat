# Optional Worktrees plugin: create and move

- Status: scenarios approved; package, core and thin browser E2E implemented and verified.
- Visual baseline: [approved revision 8](../../mockups/worktree-lifecycle/DESIGN.md), source `bf51a18`, variant 01 header menu.
- First slice: optional `plugins/worktrees` package supplies header-plus creation and Move. Merge/removal remain a later slice, requiring separate scenarios and acceptance.
- Architecture revision: optional-plugin ownership and package-first test placement agreed by the user.

## Implementation status

- Implemented: package `plugins/worktrees` (contract, real Git, host orchestration, Mantine forms), generic SDK header placements, generic Server session context/create/relocate/archive, and composer-draft handover on `session.replaced`. Chat catalog wiring and expected plugin counts updated (8→9 host count 6→7).
- Package scenarios are executable and green: 7 host (real Git + managed runtime) and 6 UI (real Mantine with controlled host replies).
- Thin browser E2E scenarios are executable and green, including header composition, saved/unwritten draft handover, phone-width focus, retained title and a real bash probe in the moved worktree. TestWorld now adopts worktree checkouts inside its owned root.

## Agreed decisions

- Archive the original saved conversation after successful Move; retain its file as a recoverable copy without a duplicate active entry. Do not archive on cancellation/failure. An unwritten empty session has no original saved file to archive.
- Creation/setup means Git checkout plus session/runtime initialization; no dependency-install scripts or new setup-hook configuration.
- Preserve moved transcript, title and unsent composer draft. Do not transfer source checkout edits. Keep the primary checkout's branch, HEAD, files and dirty state unchanged.
- Worktree base is explicit for creation and defaults to the current branch for Move. A branch already checked out elsewhere must fail safely.
- Busy Move must not interrupt the active turn. Retry after target initialization failure reuses the already-created worktree; no hidden second checkout or conversation.

## Executable draft and mechanics

- [Approval handover and boundary map](SCENARIOS.md) lists each original outcome with the package, integration, or E2E boundary that verifies it; no intended outcome is deleted.
- [Package host scenarios](../../plugins/worktrees/src/host/__tests__/lifecycle.scenarios.test.ts) own real Git/history policy, busy/failure/retry matrices, archival ordering, source checkout invariants and disabled-provider effects.
- [Package UI scenarios](../../plugins/worktrees/src/web/__tests__/worktree-ui.scenarios.dom.test.ts) own form structure/defaults, request distinction, disabled submit, inline errors/retained fields, retry-only behavior and cancellation without lifecycle/navigation calls.
- New package-local drivers are necessary because no Worktrees host/UI driver exists. Reuse public Pi/test-harness facilities and generic host ports; never import private Chat drivers/stores or construct a second runtime/session engine.
- [Thin browser scenarios](../../packages/pi-chat/testing/e2e/worktree-session-lifecycle.spec.ts) retain actual header composition, saved and runtime-keyed draft handover, responsive focus, title/transcript rendering and one real-tool context/isolation probe. Existing Settings/Focus/Inbox/Chat drivers stay in their owners.
- Create/Move actions and test assertions must not repair focus or navigate before the caller's focus check. Tool-directory probes must invoke actual runtime tools; projected cwd and host spies are insufficient. Keep the existing TestWorld boundary isolated and repair remaining-script/tool-call support there before the E2E drivers can run.
- Package host/UI drivers and the thin browser drivers are real; all three suites are green.
- The Worktrees package has manifest, catalog entries and compiled artifacts; workspace scripts discover and run its suites.

## Optional-plugin ownership

- Package: `plugins/worktrees`, plugin ID `worktrees`, Settings name **Worktrees**. Follow existing host/web/catalog entries and managed enable/disable behavior; bundled default enabled matches the reviewed UI but remains optional.
- Plugin owns its typed worktree RPC contract, forms/state, branch-menu actions, Git/controller integration, operation progress/errors, and create/move workflow coordination. Later merge/remove logic belongs here too, not in Chat or core SDK methods.
- Core owns generic session creation/replacement/archival, runtime idle admission/lifecycle, selected-session navigation, and explicit draft handover. Generic lifecycle APIs accept session IDs/project paths, not Git policy, branch names, worktree forms, or the Worktrees plugin ID.
- Add only generic `session.header-context` and `session.header-actions` UI placements. Context contributions can replace the existing contextual fragment, with the original fragment as fallback when no contribution is available. Action contributions append in the existing action group. Placement validation, provider-bound rendering, focus ownership, and withdrawal stay generic.
- Header contributions resolve against the explicit active session and captured project context; no active session means no contextual worktree action. Do not select an arbitrary last-used repository from Home.
- The plugin provides the approved branch dropdown/context and plus action. Keep existing core archive/Later/close and side-panel actions. Disabling it restores the ordinary branch/title context and removes only plugin controls/overlays/commands, not native extension commands or sessions.
- No special Worktrees import/conditional in HeaderContainer, InboxHeader, Settings, catalog generation, or core protocol. SDK adds generic UI/service capabilities only; worktree operations use the existing typed plugin RPC channel.
- Existing repository/worktree discovery and branch-first labels stay in their present owners for this slice. Extracting those is separate scope, not a prerequisite for making the new management feature optional.

## Technical direction for approval

- Reuse the native extension's Git/controller and session-entry behavior; do not duplicate Git policy in the browser or ask a model to perform lifecycle operations.
- Plugin host orchestration uses a captured session/repository and generic core admission/transition services. Generic services must recheck idle state at mutation time, not trust a stale UI status. Plugin browser owns forms; the shell owns navigation and composer-draft handover through narrow capabilities.
- Current slash-command entry forks persisted history and switches runtime; it does not archive the original or transfer Chat drafts. Header-plus must use create-only semantics before opening a fresh session, not accidentally fork the source conversation.
- Existing `session.replaced` transfers selection, but saved-path changes need explicit composer-draft handover. Archive the source only after the continuation is usable; do not delete history.
- Extend the smallest generic server session-service/extension-command bridge needed by the host plugin. Existing PluginUIHost has creation/focus but lacks generic replacement/draft handover; existing header placements also lack main-header outlets. Do not compensate by giving the plugin private Chat stores or raw runtime adapters.
- Raw slash-command admission/notifications do not prove completion, and current command paths bypass the required busy guard. Any external extension API change must be surfaced before changing another repository.
- Keep current standalone slash commands and existing session/archive/Later flows. Expose optional worktree controls only when available; no silent fallback to running in main.
- Follow-up lower-boundary coverage must assert backend busy admission, typed plugin RPC withdrawal on disable, stale-generation rejection, and uncertain-outcome reconciliation without automatic mutation replay. Browser scenarios do not by themselves prove these guarantees.
- Reuse generic plugin activation/deactivation and draft guards. Disabling management must never stop an agent session or remove a checkout; active transition teardown must fail safely/reconcile rather than pretend to roll back side effects.

## Optionality scenarios and missing mechanics

- [Plugin scenarios](../../packages/pi-chat/testing/e2e/worktree-plugin.spec.ts) cover disabling/re-enabling on main, disabling while working in a feature checkout, and native slash-command entry while the UI plugin is disabled.
- Reuse `BrowserSettingsDriver.setPluginEnabled`/`shouldHavePluginEnabled` unchanged. The only new UI assertion is Sessions-owned `shouldHaveWorktreeControls`; enabled means exactly one contributed create action and a branch menu with Move, disabled means no contributed action/overlay/command remains.
- The existing worktree-command fixture covers real Git plus runtime replacement, not the complete installed extension. Do not claim that its success verifies fork/history semantics or all external-extension integrations.
- Create/move outcomes are retained but test boundaries are intentionally revised as requested. Deep worktree checks now live in package host/UI suites; browser tests prove composition only. See the traceability map before approving this revision.
- On implementation, extend generic contribution-validator/outlet tests with synthetic non-worktree header contributions and fallback restoration. Implement the drafted package host test for inactive RPC exposure; no new worktree-specific core operation.
- Existing plugin management expects exactly eight bundled plugins. Adding Worktrees will require explicitly updating that expected catalog count to nine, not removing the assertion. Do not change it during scenario drafting while no plugin has been added.

## Approval scope and limits

- Source-history and setup-scope decisions were explicitly selected by the user before drafting; scenarios were approved before implementation.
- Implementation verification on this worktree: `plugins/worktrees` host scenarios 7/7 green against real Git and the managed runtime; UI scenarios 6/6 green against real Mantine with controlled host replies; full Chat unit suite 1090/1090; Server suites pass; `lint`, `tooling`, `build:packages`, `typecheck:packages`, `test:packages`, `verify:packages`, `verify:protocol` and the Chat `build` pass.
- E2E: the full Playwright suite passes (135 tests), including the eight Worktrees journeys. The harness adopts worktree checkouts inside its owned root and excludes test-infrastructure files from primary-checkout comparisons.
- No branch deletion, merge/removal, new project setup scripts, automatic commits, pushes, PRs, or feature-sidebar redesign in this slice.
- Architecture decisions requiring unrelated API/package work, or changes weakening these outcomes, require renewed approval.
