# Kaneo browser UI

- `index.ts` declares the transcript-only `kaneo.tasks` side-panel contribution and shell header actions; no shell/chat changes.
- `stores/KaneoProvider.tsx` owns state above panel mounts. Session keys replace context immediately; independent versioned request lanes ignore stale list/detail, selector and save completions. No polling, automatic retries or task writes.
- `containers/` binds provider operations to pure `components/`. Refresh rereads host context; successful mapping saves clear tasks/details before reloading. Failed saves retain the existing mapping and dialog selections.
- All calls use `host.request(client => client.plugin(kaneoContract).method(input))`. Host owns repository/worktree inheritance, persistence and server-only credentials. No browser storage or agent APIs.
- Descriptions and comments use the existing `@manuelselch/pi-code-review/markdown` renderer: raw HTML skipped, unsafe links rejected, images rendered as alt text. The package worker must expose this existing shared workspace dependency to the web build.
- Focused dependency-free check: `node --test plugins/kaneo/src/web/stores/__tests__/request-scope.node.mjs` (Node 26). DOM/provider tests use the repository's existing Vitest/jsdom setup after package/contract integration.
- Integration verification remains the parent’s Pi pipeline suites and approved `packages/pi-chat/testing/e2e/kaneo.spec.ts`; a deployed Kaneo instance is not covered by these browser tests.
