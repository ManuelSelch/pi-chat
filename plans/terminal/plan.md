# Terminal — slice 1

- **Goal:** real interactive CLI work inside Pi Chat, following [approved mockup revision 4](../../mockups/terminal/DESIGN.md).
- **Status:** scenario draft revision 1 and its technical/lifecycle scope approved by the user: “approved”. Implementation and review fixes complete; feature acceptance pending. Verification results are reported by the Pi pipeline. Review the [browser scenarios](../../packages/pi-chat/testing/e2e/terminal.spec.ts), [browser driver](../../packages/pi-chat/testing/infra/e2e/browser-terminal-driver.ts), [host scenarios](../../packages/pi-server/test/integration/terminal-plugin.test.ts) and [host driver](../../packages/pi-server/test/infra/terminal-plugin-driver.ts) together.

## Included outcomes

- Optional Terminal plugin, initially disabled in Settings; opening its tab lazily opens one shell per live public session, in that session’s project/worktree directory. Opening it repeatedly never spawns duplicate shells.
- Real host shell input/output, foreground/background services, Ctrl+C, clipboard copy/paste, resize and installed nano. A missing nano executable is a failed prerequisite, never skipped or simulated acceptance coverage.
- Bare `$` prompt; no plugin-added path banner, shell label or path metadata. Explicit `pwd` and normal command output remain visible. Shell startup configuration must not overwrite users’ files.
- Panel tabs, hiding, expanding/restoring, session navigation and temporary disconnection/browser reload preserve the same host shell and processes. Browser reload retains existing Home navigation behavior; selecting the still-live session reattaches its terminal.
- Confirmed Stop/Restart ends the previous shell and ordinary shell-owned descendants, including background jobs and children ignoring graceful termination. Restart creates one fresh shell; Stop/normal shell exit stays stopped until explicit Start. Reopening the tab cannot silently restart it.
- Restart confirmation contains only its question and Cancel/Restart actions; no X or paragraph. Outside click/Escape/Cancel dismiss without changing processes. Stop retains its approved warning, with no X.
- Actual runtime closure/replacement releases its terminal. Merely returning Home/hiding a saved session view does not close its runtime and does not stop its shell. Plugin disable/restart and orderly server shutdown release all affected shells and pending reads.
- Input belongs only to its terminal generation. Reconnect does not replay uncertain keystrokes or destructive operations; stale-generation requests cannot affect a restarted shell. Failed startup is actionable and retryable without leaking resources.

## Technical approach for approval

- New vertical `plugins/terminal` workspace with manifest-discovered host/web entries, typed contract and side-panel contribution. No terminal-specific shell/core imports; preserve existing Files, Changes, Browser and chat behavior.
- xterm.js in the browser, node-pty on the host. Initial platform boundary: macOS/Linux POSIX shells; Windows/ConPTY support is not part of this slice. Resolve the host shell and cwd server-side, inherit the host environment, set a compact prompt for the supported shell, and do not accept caller-selected executables or cwd overrides.
- Use existing allowlisted, initialized plugin RPC for open/status/input/resize/stop/restart and bounded long-poll reads. No new port, separate terminal daemon, generic push-subscription API or public HTTP route.
- Host owns PTYs, terminal generations and a bounded output history; browser provider owns attachment/read cursors, emulator state and lifecycle-independent UI. Cursor reads are non-destructive for multiple attached clients. Cap retained output at 512 KiB per terminal and each read at 64 KiB; return an explicit history-gap indication instead of silently pretending complete history survived. Preserve UTF-8/ANSI across chunks. Full history and exact full-screen restoration after a history overrun are not promised; show a concise truncation notice.
- Long-polls wait at most one second, return promptly on output/exit, and never serialize or block other RPC calls. Input/resize mutations are serialized and generation-checked; pending reads are released during teardown. No remote cancellation extension is needed.
- Add only a generic runtime-ended/replaced host-service notification if needed for immediate cleanup; the Server owns session lifecycle, the plugin owns terminal processes. Browser disappearance is not reliable proof of runtime closure.
- Commands have the Pi host user’s full permissions, not a project sandbox. Keep existing private-endpoint/origin checks; the plugin is for a trusted developer, not multi-user authorization or tenant isolation. No automatic OSC clipboard writes or automatic URL opening from terminal output.
- Multiple browser attachments share a session terminal; this is not separate private terminals per browser. Multi-user collaboration and conflicting concurrent input/resize coordination are excluded.

## Verification boundaries

- Browser acceptance uses the existing PiChatBrowserDriver plus a new terminal-owned driver. Reuse sessions, files, panel, chat, settings and browser drivers; keep their operations with their current owners. Use the actual emulator/PTY, real temporary files and HTTP services; no fake terminal renderer.
- Host acceptance follows existing plugin-RPC/file-opening driver conventions: real server/SDK/socket/PTY/process tree, isolated projects, a fake Pi runtime only, and one narrowly injected spawn failure. Reuse existing primitives rather than replacing the RPC harness.
- Add focused plugin unit/DOM tests during implementation for rendering errors/stopped/reconnect/history-gap states, input generation guards, parser limits and cleanup races. Preserve exact existing regression assertions; update the plugin-count expectation only to include the new catalog entry.
- **Implementation evidence:** terminal mechanics are implemented, with real PTY/browser scenarios rather than throwing scaffolds. Focused browser, host and unit/DOM checks have run; integrated results and source fingerprints are retained by the Pi pipeline and reported in the handover. Never treat earlier draft checks or pre-fix failures as current success.
- **Review refinements:** attachment reconciles resizes before accepting input; Stop freezes the session before force termination. A small POSIX supervisor holds a stable SID through shell exit, avoiding recycled PGID/TTY ownership and releasing reparented jobs. Its native build requires `/usr/bin/cc`; see the maintained [Terminal documentation](../../plugins/terminal/README.md).
- **Reconnect review fix:** real-emulator regression reproduces historical device-status replies being resent during attachment. Reads now expose their output-end cursor; an immediate, non-waiting initial read captures even an empty snapshot. Replay suppresses input/parser replies through that snapshot, including mixed historical/live chunks; subsequent reads long-poll normally. Focused fake-clock host tests verify pending reads wake on session end, Stop/Restart and disposal without timeout or socket closure.
- **Scenario mechanics:** the phone-width editor test explicitly closes the existing session drawer through the session driver before typing; no navigation behavior was changed. Additional host coverage checks a HUP-ignoring child whose parent and interactive shell exit immediately.

## Excluded

- Multiple terminals per session, terminal tabs, server-restart persistence, detached daemon/process-manager guarantees, a new IDE/editor, automatic service preview navigation, and sandboxing or new authentication.
- No existing user journey is intentionally removed. Production implementation begins only after explicit approval of scenario draft revision 1 and this technical/lifecycle scope.
