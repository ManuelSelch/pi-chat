# Worktrees plugin — scenario draft

- This directory currently contains test drafts only; no production implementation, package manifest, activation, or catalog entry exists.
- Proposed plugin owns worktree forms, contract and orchestration. Generic header outlets and session/draft transitions remain in SDK/Server/Chat.
- [Host scenarios](src/host/__tests__/lifecycle.scenarios.test.ts) cover real Git/history policy and failure recovery; [UI scenarios](src/web/__tests__/worktree-ui.scenarios.dom.test.ts) cover form and provider behavior.
- Driver mechanics deliberately throw until scenario approval. These tests are scaffolded, not behavioral red/green.
- Collect drafts explicitly from this directory: `../../node_modules/.bin/vitest list --config vitest.config.ts` (13 scenarios: 7 host, 6 UI).
- Type-check the drafts explicitly from the repository root: `node_modules/.bin/tsc --noEmit --strict --skipLibCheck --module NodeNext --moduleResolution NodeNext --target ES2023 --lib ES2023,DOM,DOM.Iterable --types node plugins/worktrees/src/host/__tests__/lifecycle.scenarios.test.ts plugins/worktrees/src/host/__tests__/support/worktree-host-driver.ts plugins/worktrees/src/web/__tests__/worktree-ui.scenarios.dom.test.ts plugins/worktrees/src/web/__tests__/support/worktree-ui-driver.ts`.
- Workspace package scripts will not discover this directory until the implementation slice adds its manifest. This is a declared missing check, not a hidden skip.
- Scope and coverage mapping: [slice](../../plans/worktree-ui/SLICE.md), [approval handover and boundary map](../../plans/worktree-ui/SCENARIOS.md).
