# Header menu restoration

- Scope: restore revision 8's branch menu; implement New session, New in main and existing Move entry. Merge/Remove remain visible and disabled until separately approved lifecycle slices.
- Scenario approval: user explicitly said “approved all scenarios. continue” after reviewing the menu UI/host drafts and naming revisions.
- Approved source: nine scenario bodies in [UI](../../plugins/worktrees/src/web/__tests__/header-menu.scenarios.dom.test.ts) and [host](../../plugins/worktrees/src/host/__tests__/header-menu.scenarios.test.ts), drafted on base `5c793acd`; working branch `feat/worktree-lifecycle-menu`.
- Host resolves current/primary directories from the captured session and Git worktree inventory. Typed plugin RPC creates a fresh session through existing generic services without relocating/archiving the source.
- UI owns the menu, anchored Move form and recoverable error popover. Existing browser session driver now selects Move explicitly and asserts the exact five menu actions.
- Review regressions: background Git lookup errors must not open unsolicited dialogs; late fresh-session replies must not override newer navigation; switching from creation to the menu cancels pending composer-focus restoration. Supporting regression tests preserve the nine approved scenario outcomes.
- Verification: full Pi pipeline passed on base `5c793acd` plus this slice's dirty implementation: lint, tooling, build, 1,106 Chat unit tests, package build/typechecks/tests/coverage/artifacts, protocol, 144 browser tests and production smoke. All 26 Worktrees package tests passed. No source changes during the final run; only this evidence note updated afterward.
- Review: background-error, late-reply and focus-handover findings resolved; follow-up source review found no unresolved actionable defects in those fixes. Slice acceptance pending.
- Later slices: safe merge, removal and optional post-merge cleanup. Preserve the approved [mockup](../../mockups/worktree-lifecycle/DESIGN.md); no branch deletion, automatic commits, pushes or PR workflow.
