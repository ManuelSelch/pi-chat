# Kaneo

- Optional Pi Chat plugin for read-only project tasks; upstream requests are GET-only.
- Configure server-only `KANEO_API_URL` and `KANEO_API_KEY`; never put the key in browser configuration or repository files.
- One repository mapping is shared by the primary checkout and linked worktrees, and survives host restart.
- [Host configuration, API and persistence](docs/host.md).
- [Approved browser scenarios](../../packages/pi-chat/testing/e2e/kaneo.spec.ts).
- Open a session, select **Tasks** in the shared side panel, then use the gear icon to select a workspace/project and **Save**. All worktrees inherit that repository mapping.
- Browse Todo, In progress, In review and collapsed Backlog; search ticket/title, inspect descriptions/comments, and refresh explicitly. Tasks and comments are read-only; there is no session/task linking or agent workflow automation.
- Tests use an isolated fake upstream; an authenticated deployed Kaneo instance requires separate verification.
