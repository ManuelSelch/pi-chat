# Kaneo browser UI

- `index.ts` declares the transcript-only `kaneo.tasks` side-panel contribution and shell header actions; no shell/chat changes.
- `stores/KaneoProvider.tsx` owns state above panel mounts. Session keys replace context immediately; independent versioned request lanes ignore stale list/detail, selector and save completions. No polling or automatic retries.
- `containers/` binds provider operations to pure `components/`. Automatic session loads may reuse recent host reads; manual Refresh requests fresh context and tasks. Successful mapping saves clear tasks/details before reloading. Failed saves retain the existing mapping and dialog selections. While a save is pending, dialog dismissal is blocked; success reconciles the committed mapping before closing. Navigating to another session still replaces the provider and ignores old completions.
- All calls use `host.request(client => client.plugin(kaneoContract).method(input))`. Host owns repository/worktree inheritance, persistence and server-only credentials. No browser storage or agent APIs.
- The board offers one-step advancement when the next stage is unambiguous. Other supported statuses are selectable in details. On confirmation, the provider updates the list and any open details without resetting the search or tabs; on failure, it keeps the last confirmed state and shows an inline error.
- Task details can copy a suggested worktree name made from the ticket ID and title. This writes only to the browser clipboard; it does not create a worktree or contact Kaneo.
- Descriptions and comments use the existing `@manuelselch/pi-code-review/markdown` renderer: raw HTML skipped, unsafe links rejected, images rendered as alt text. The package declares this existing shared workspace dependency explicitly.
- Focused dependency-free check: `node --test plugins/kaneo/src/web/stores/__tests__/request-scope.node.mjs` (Node 26). DOM/provider tests use the repository's existing Vitest/jsdom setup.
- Integration verification uses Pi pipeline suites and approved `packages/pi-chat/testing/e2e/kaneo.spec.ts`; a deployed Kaneo instance is not covered by these browser tests.
