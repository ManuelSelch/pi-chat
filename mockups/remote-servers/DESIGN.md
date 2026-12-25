# Remote servers

- **Revision:** 3 / host-switcher / in review.
- **Goal:** Pick an always-on server, work in a folder there, and return to the same agent after closing the client.
- **Layout:** One server per workspace. The sidebar switcher shows saved hosts and lets the user add one by URL. The session header keeps its execution host visible even when the sidebar is hidden. Match Pi Chat’s system-aware app theme and 288 px sidebar at desktop widths below 1400 px; omit the sidebar brand and standalone folder button.
- **Preserve Pi Chat’s project model:** The sidebar groups the selected server’s sessions by their folder. It isn’t a separate project inventory. Use Quick Open (Cmd/Ctrl+O), then **Open folder…** to start a session in a folder on that host. For example, StudioPilot already exists on the sample Linux filesystem but only appears under Projects after you open a session there. Existing repository/worktree grouping is unchanged in intent and not simulated here. No project registration or clone flow in this revision.
- **Review:** Use **Simulate laptop sleep** in the server menu. Reconnect and check the same session's activity. **Server unreachable** is a distinct starting state: show the last known session without asserting that it's still running, and never fall back to another server automatically.
- **Prototype only:** Sample hosts, folder browsing, agent progress, sleep, and connections are simulated. No servers, credentials, Git, files, or persistence. Saved history, local host lifecycle and existing navigation behavior outside this slice are not redesigned.
- **Question:** Is the execution host clear without changing how Pi Chat discovers projects?
