# Remote servers

- **Revision:** 1 / host-switcher / in review.
- **Goal:** Pick an always-on server, work in a checkout there, and return to the same agent after closing the client.
- **Layout:** One server per workspace. The sidebar switcher shows saved hosts and lets the user add one by URL. The session header keeps its execution host visible even when the sidebar is hidden.
- **Projects:** Show projects on the selected server. Add Project chooses an existing server folder or clones a Git URL into a managed folder there. A project on the Mac is not automatically on another machine.
- **Review:** Use **Simulate laptop sleep** in the server menu. Reconnect and check the same session's activity. **Server unreachable** is a distinct starting state: show the last known session without asserting that it's still running, and never fall back to another server automatically.
- **Prototype only:** Sample hosts, projects, agent progress, sleep, discovery, cloning, and connections are simulated. No servers, credentials, Git, files, or persistence. Saved history, local host lifecycle and existing navigation behavior outside this slice are not redesigned.
- **Question:** Is the execution host clear enough when switching servers, setting up a project, and returning to a running session?
