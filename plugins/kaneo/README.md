# Kaneo

- Optional Pi Chat plugin for read-only project tasks; upstream requests are GET-only.
- Configure server-only `KANEO_API_URL` and `KANEO_API_KEY`; never put the key in browser configuration or repository files.
- One repository mapping is shared by the primary checkout and linked worktrees, and survives host restart.
- [Host configuration, API and persistence](docs/host.md).
- [Approved browser scenarios](../../packages/pi-chat/testing/e2e/kaneo.spec.ts).
- Integration is pending: the current SDK rejects the required `saveMapping` RPC identifier; the browser entry is implemented separately. Host adapter tests do not establish end-to-end availability or real-instance compatibility.
