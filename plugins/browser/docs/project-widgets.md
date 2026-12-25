# Project Widgets

## Configure a Managed App

- On the Pi Chat host, create `~/.pi/pi-chat/plugins/browser/project-widgets.json`. A host can override the file with `PI_CHAT_PROJECT_WIDGETS_FILE`.
- From the repository, run `git rev-parse --path-format=absolute --git-common-dir`. Use the canonical path (resolve symlinks) as the key. Linked worktrees print the same Git common directory; separate clones have different keys.
- Add one entry per widget. Example for a Vite app whose package has a `dev` script:

```json
{
  "/path/to/repository/.git": [
    {
      "id": "dashboard",
      "name": "Dashboard",
      "cwd": "frontend",
      "command": "npm run dev -- --host \"$HOST\" --port \"$PORT\" --strictPort",
      "port": "auto",
      "path": "/dashboard"
    }
  ]
}
```

- Use a unique lowercase ID per repository. `cwd` defaults to `.` and must resolve inside the current worktree. Commands must stay in the foreground and bind to the supplied IPv4 loopback `HOST` and `PORT`. `path` defaults to `/` and must respond with HTTP success without redirects. Use the actual path and command for your app.
- `port` defaults to `auto`; use it for simultaneous worktrees. A fixed port from 1024 to 65535 is also supported, but a second widget cannot take an occupied port.
- Open a session for the repo and show the side panel. Click the named tab to start the app. **⋯ → View launch setup** shows its configuration; the widget itself shows no address bar. Stop the instance before editing or removing its definition.

## Ownership and limits

- Definitions are trusted host-local configuration. No repository file or browser RPC can register a command. Only configure repos and commands you trust: they run with the Pi Chat host user's permissions. Logs are bounded, held in memory, and available to clients of that host.
- The tab is shared at the repository level; the process and status are keyed by canonical worktree and widget ID. Sessions in one checkout reuse an instance, and stopping it in one session stops it for that checkout only. Host/plugin shutdown stops owned processes; the host does not replay starts on restart.
- For the only live session in a worktree with active Managed Apps, **Archive Session** offers **Also stop Managed Apps in this worktree**. It is unchecked by default. The browser plugin rechecks for other live sessions, archives the selected session, then stops the apps in that worktree. Normal archive and close do not stop them.
- Managed Apps require a POSIX host with `lsof` and `ps` to verify that the expected process group owns the responding port. The browser must be able to reach the host's loopback app and the app must allow iframe embedding. Managed App tabs are hidden when the workspace connects to a different backend host/port. No proxy or remote port forwarding is provided.