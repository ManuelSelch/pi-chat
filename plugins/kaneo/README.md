# Kaneo

- Optional Pi Make plugin for browsing and changing the status of project tasks.
- In the macOS app, use **Settings → Plugins → Configure Kaneo** and restart the server. For other servers, configure `KANEO_API_URL` and `KANEO_API_KEY`. Never put the key in browser configuration or repository files.
- One repository mapping is shared by the primary checkout and linked worktrees, and survives host restart.
- [Host configuration, API and persistence](docs/host.md).
- [Approved browser scenarios](../../packages/pi-chat/testing/e2e/kaneo.spec.ts).
- Open a session, select **Tasks** in the shared side panel, then use the gear icon to select a workspace/project and **Save**. All worktrees inherit that repository mapping.
- With Worktrees enabled, **Start work** opens the worktree launcher for the selected task. Pi Make stores the task-to-checkout link on the server next to the repository mappings, seeds an unsent draft, and leaves task status unchanged. **Open worktree** reuses a live or saved conversation when available.
- Advance a task from the board: **Todo → In progress → In review → Done**. Use the status menu in task details to choose another supported stage or reopen a task. Backlog and Done start collapsed.
- Search by ticket/title, read descriptions and comments, and refresh explicitly. Status is the only editable task field; no session/task linking or agent automation.
- Tests use an isolated fake upstream; an authenticated deployed Kaneo instance requires separate verification.
