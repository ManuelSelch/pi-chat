# Worktrees plugin

- Optional plugin (ID `worktrees`, Settings name **Worktrees**) that owns header-plus worktree creation and Move; merge/removal are a later slice.
- Owns its typed worktree RPC contract, real Git integration, host orchestration and Mantine forms. Generic header outlets and session context/create/relocate/archive transitions remain in SDK/Server/Chat.
- [Host scenarios](src/host/__tests__/lifecycle.scenarios.test.ts) cover real Git/history policy and failure recovery against the managed plugin runtime; [UI scenarios](src/web/__tests__/worktree-ui.scenarios.dom.test.ts) cover form and provider behavior against real Mantine with controlled host replies. Both suites are green.
- Run the package suites: `npm test -w @manuelselch/pi-plugin-worktrees` (13 scenarios: 7 host, 6 UI).
- The thin Pi Chat browser E2E journeys for header composition and real-tool isolation are implemented and green in the full Playwright suite.
- Scope and coverage mapping: [slice](../../plans/worktree-ui/SLICE.md), [approval handover and boundary map](../../plans/worktree-ui/SCENARIOS.md).
