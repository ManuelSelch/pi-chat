# Previews

- Each preview has a tab beside **Changes** and **Files**. Use **×** to hide it and **+** to reopen it. Closing the last active preview closes the sidebar, not its server. Reopening the sidebar returns to the default panel.
- Ask Pi to start a named preview, or choose **+ → Open URL…** for an existing HTTP(S) server. Manual URL tabs can be removed but have no managed process to stop. Explicit widget links can still open a manual tab; managed previews do not generate a chat widget.
- **⋯ → Stop preview** stops the managed process and removes its tabs. If it exits on its own, the next successful snapshot removes the tabs and menu entries.

## Project Widgets

- Save a named **Managed App** such as Dashboard once for a repository. It appears beside **Files** and **Changes** throughout that repository’s worktrees. Select it to start or reuse the app in the current worktree without asking the agent.
- The tab embeds the ready app without an address bar. Its **⋯** menu has launch setup, logs, and stop. Hiding or switching tabs does not stop the app. **Stop** affects only the running instance in your current worktree.
- [Configure a project widget](docs/project-widgets.md) on the Pi Make host. This is separate from ordinary session previews.

## Ownership and limits

- The browser stores open tab state per session for the page lifetime and keeps open iframes mounted when switching views. The host owns session-scoped managed processes and does not replay launch commands after a backend restart.
- Agent tools: `previews_start`, `previews_list`, `previews_open`, and `previews_stop`. The allowlisted browser RPC only lists the session’s previews and stops one by ID; it cannot start commands. Session end and plugin teardown release owned processes. Starts with the same command, directory and origin share one process, so different mockup routes can live in separate tabs without starting another server. The browser refreshes snapshots once per second while connected to a session.
- Managed starts use a trusted foreground command in the session directory and a loopback URL. Process management requires POSIX; stop targets only the owned process group. A running process is not proof of HTTP readiness. When the connected backend has a different host/port than the workspace, its loopback previews and Managed Apps are not listed or embedded. Use an explicitly reachable URL through **Open URL…** instead.
- Iframes support ordinary trusted preview apps, subject to the site’s embedding policy. Pi Make does not force a frame background, proxy previews, inspect page contents, inject scripts, or automate page actions.
