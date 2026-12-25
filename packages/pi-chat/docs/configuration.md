# Configuration and troubleshooting

## Server lifecycle

From the monorepo root, run `npm ci --ignore-scripts`, then register the local
package with `pi install ./packages/pi-chat`. This registers these Pi commands:

- `/pi-chat start [--port N] [--cwd PATH] [--no-open]`: start the server.
- `/pi-chat stop`: stop the managed server.
- `/pi-chat restart`: install locked dependencies (`npm ci`), rebuild and restart, or recover a stopped/crashed server, without taking browser control.
- `/pi-chat`: show status.

- Commands manage one production server across checkouts. Restart keeps its registered checkout, Node executable, port and project; the helper inherits the requesting process environment. It never opens another browser tab.
- A short-lived detached helper owns replacement, so restarting from a hosted Pi session continues after that session disconnects. Active tools/sessions terminate; browser reconnection does not resume running tools.
- Private state lives in `~/.pi/agent/pi-chat` (override with `PI_CHAT_STATE_DIR`). `config.json` retains launch intent after stop/crash; `running.json` identifies the child; `operation.json` records progress/outcome. `/pi-chat` shows the latest failure or progress.
- `operation.log` captures the latest install/build; `server.log` captures child startup output. Inspect these when restart fails. Structured runtime logs retain their separate rotation policy below.
- Installation/build failure leaves the old server running. `npm ci` uses the lockfile and replaces shared dependencies in place; there is no dependency rollback or automatic startup rollback.
- Start, stop and restart share a lifecycle lock. A dead helper's lock is recoverable on the next command; an unknown/live owner is not overridden. Unknown-owner locks require manual inspection before removal.
- Commands observe operation status for up to ten minutes; a timeout does not cancel the helper or prove success. Child readiness has a separate 60-second deadline. No slow build is automatically retried or killed.
- Manually started servers and development watchers are not adopted. Stop an existing server from the old PID-file implementation with its original launcher before starting this implementation; temporary PID files are not migrated.
- With no launch intent, restart installs/builds the extension's configured package and starts it. To select a different checkout/port/project, stop the managed server and explicitly start from the desired checkout/options.
- Settings and session action menus do not offer restart; the shared lifecycle module is available for a later plugin contribution.

`/pi-chat start` builds the production web UI and backend on each new start, then
runs the compiled backend with Node. Generated `dist/` artifacts are local and
are not committed. See [Development](../../../docs/development.md) for the watch-mode workflow.

## Pi Chat version

- Settings shows a small Pi Chat build identifier at its bottom-left edge: the exact Git tag for a clean tagged frontend build, otherwise **dev** (no commit hash).
- Tag detection uses system Git at `/usr/bin/git` on macOS/Linux, never `PATH`; unavailable Git also yields **dev**.
- Server and SDK package versions remain internal packaging metadata. Settings does not display or fetch them; Chat’s former `/api/pi-chat/version` route is removed.

## npm-backed operations

Managed rebuilds, README capture and SDK package verification use the
npm CLI installed alongside the running Node executable on macOS/Linux. Standard
Homebrew and Node/npm distributions may use a sibling `npm` symlink. Missing or
unsupported layouts fail clearly rather than searching `PATH` or trusting
`npm_execpath`; a failed restart build leaves the current server running. Install
npm alongside the Node installation used to launch Pi Chat to resolve this error.
The installation, repository and downstream build-tool environment must remain trusted.

## Environment variables

| Variable | Meaning |
| --- | --- |
| `PI_CHAT_HOST` | Address to bind to (default `127.0.0.1`; opt in to `0.0.0.0` for all IPv4 interfaces) |
| `PI_CHAT_PORT` | Port to listen on (default `8788`) |
| `PI_CHAT_CWD` | Pi project directory for new sessions |
| `PI_CHAT_MODEL` | Model override for this server |
| `PI_CHAT_HOME` | Path to `packages/pi-chat`, when overriding the extension's package location |
| `PI_CHAT_STATE_DIR` | Managed lifecycle state directory (default `~/.pi/agent/pi-chat`) |
| `PI_CHAT_LOG_DIR` | Server log directory (default `~/.pi/agent/logs`) |
| `PI_CHAT_LOG_MAX_BYTES` | Maximum size of the active log (default 5 MiB) |
| `PI_CHAT_LOG_RETAINED_FILES` | Number of rotated log files to retain (default `3`) |

## Saved servers

- Run Pi Chat on each always-on host you want to use. Check out repositories and configure Pi, Git access and project dependencies on that host. Projects still come from that server's live and saved sessions; **Quick Open → Open folder…** starts a session in an existing folder on the selected server.
- On the remote host, set `PI_SERVER_ALLOWED_BROWSER_ORIGINS` for the service and restart it once to apply. Use the exact origin of the workspace you open on your laptop, including its port when non-default. Example: `PI_SERVER_ALLOWED_BROWSER_ORIGINS=http://127.0.0.1:8788`. Multiple origins are comma-separated; omit paths, slashes at the end and wildcards. Unset means the existing same-host policy. Only add workspace origins you control and trust.
- Enable the browser-only **Saved Servers** plugin (on by default). In **Quick Open → Switch server…**, choose **Add server…** and enter a name and the remote service's HTTP(S) origin. An HTTPS workspace requires an HTTPS remote; credentials and URL query strings are not accepted. The remote URL must be reachable over your VPN and the proxy must forward WebSocket upgrades.
- The plugin saves names and origins in this workspace's browser/app storage. Pi Chat separately owns the active endpoint. Switching reloads the UI without stopping agents or moving sessions and asks before discarding unsent drafts. Sessions, terminals and files use the selected server; reopening the client at Home lets you select the running session again.
- An unreachable server does not trigger automatic fallback. **Back to This Mac** (or the original server's label) is available on the connection error screen, in Quick Open, and in Server settings even without the plugin. Returning leaves the original endpoint configuration intact.
- Keep the remote listener behind a trusted VPN firewall or authenticated proxy. An origin allowlist is not authentication. Desktop server lifecycle and native plugin controls refer to the local backend, not a named remote.
- Managed preview URLs are local to the execution host, so the client doesn't embed them across hosts. Use **Previews → Open URL…** with an address you made reachable, for example through a separate SSH port forward.

## Backend endpoint

Settings → **Backend server** lets you enter a complete WebSocket URL, such as
`wss://pi.home.example/ws`. The field is prefilled with the current endpoint, so
editing it is only needed for a different server. Leave the field blank to use
this page's server. **Save and reload** persists the selection and reloads the
page; **Reset to default** removes the override and reloads. Both ask for
confirmation: unsent drafts in all application tabs are discarded, but server
sessions keep running. Commands are not replayed.

The override is stored under `pi-chat:serverEndpoint` in localStorage for this
browser profile and UI origin. It survives browser restarts, but is not shared
with another device, browser profile or site. If browser storage cannot be
written, Settings reports the failure without changing the connection. Invalid
saved URLs are ignored at startup with a warning in Settings; reset clears them.

Without an override, the URL is derived from the page's host/port, `/ws`, and page
query string, using `ws` for HTTP or `wss` for HTTPS. An explicit override is used
as entered (trimmed); the page query is not appended. HTTPS pages require `wss`.
URL credentials and fragments are rejected. Avoid putting secrets in the URL:
storage is not a credential vault. The editable field is the only endpoint
display and contains the full saved URL, including its query string.

This setting does **not** bypass pi-server's browser-origin protection. Use the
same browser-facing host/port, configure the destination as described under
[Saved servers](#saved-servers), or open the other server's own web page. Proxy
WebSocket upgrades correctly, retain VPN/proxy authentication, and keep the
backend private.

An unreachable or rejected saved endpoint does not automatically fall back to
another server. Open Settings even while disconnected and correct the address or
use **Reset to default**.

## Server-side Pi resources and MCP

Models, credentials, skills, extensions and MCP connections belong to the Pi
runtime on the server. The server registers upstream codemode, tool-search and
MCP extensions; Pi's existing settings, project trust, exposure and activation
rules still apply. The browser neither scans resource directories nor manages
MCP credentials/subprocesses. A missing authenticated tool must be diagnosed in
the server's Pi environment, not by adding secrets to the endpoint URL.

## Pi themes

- The interface follows system light/dark appearance, including Home and dialogs,
  and updates live when the OS setting changes. There is no manual theme selector.
- Session selection and saved appearance overrides (`pi-chat:lastTheme` and
  Mantine's color-scheme storage) do not change interface appearance.
- Colours live in `src/web/lib/theme/pi-chat-theme.ts`. Session states are
  blocked red, ready green, working orange and Later gray.
- Runtime Pi themes only affect extension-generated ANSI output. Literal RGB/ANSI
  colours are preserved; syntax highlighting follows the interface's GitHub light/dark palettes.

### Runtime themes

- Save a complete Pi theme with concrete colours under `~/.pi/agent/themes/`,
  then select it using `"theme": "my-theme"` in Pi settings. Project theme
  resources follow Pi's existing trust rules. See the [bundled Classic themes](../themes/README.md).
- Recreate the runtime to apply theme edits; `/reload` does not refresh its palette.
  Invalid or terminal-dependent themes use Pi's dark fallback with a diagnostic;
  automatic light/dark pairs use their dark member.
- Open/create responses still require valid theme metadata. SDK cache lifetime
  is documented in the [protocol guide](../../../docs/protocol.md#recovery-cancellation-and-uncertainty).

## Private network access

After building, opt in to listening on all IPv4 interfaces:

```sh
PI_CHAT_HOST=0.0.0.0 PI_CHAT_PORT=8788 npm start
```

Open `http://<VM-private-IP>:8788` from a VPN-connected device. The same port
serves the web UI and WebSocket. The server has no application authentication;
restrict access with a firewall to trusted VPN clients and never expose it
publicly. For authenticated HTTPS/WSS, use a reverse proxy and keep the backend
loopback/private so clients cannot bypass proxy authentication.

## Troubleshooting WebSocket connections

Pi Chat writes structured server logs to `~/.pi/agent/logs/pi-chat.log`. The active
file is limited to 5 MiB, with three rotated files retained alongside it.

Follow new events with:

```sh
tail -f ~/.pi/agent/logs/pi-chat.log
```

Browser WebSocket close codes, reasons, and clean/unclean status are also printed
in the browser Developer Console with the `[pi-chat] websocket.close` prefix.

## Troubleshooting slowness

Performance entries in the same log show whether the server or the page was slow:

- `request.slow`: a request took at least 2 s to answer; includes method, plugin contract/method and duration.
- `eventloop.stall`: the server was blocked for at least 500 ms.
- `client.request_timeout`: the browser stopped waiting ("Stopped waiting for the server").
- `client.main_thread_stall`: the page was busy for at least 1 s; includes tab visibility.

Compare a `client.request_timeout` with `request.slow` entries for the same `requestId`. No server entry means the server answered quickly and the page was the bottleneck.

Logs include connection lifecycle metadata and redacted runtime error messages,
not chat frames, prompts, model output, or tool content. Use the logging
environment variables above to change the log location, size, and retention.
