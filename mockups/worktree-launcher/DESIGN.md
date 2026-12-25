# Shared worktree launcher

- Revision 2, in review. No approval yet.
- **Home / Quick Switcher:** Create without an open session. Home uses the most recently used repo; the launcher shows it and allows switching. Show the default base as a secondary control. Enter creates a fresh session in the new checkout.
- **Large lists:** Repository and base branch open search views inside the same launcher, not dropdowns. Show recent repos and group the rest by project area; group branches by default, local, and remote. Results scroll independently and support arrow keys and Enter. Returning preserves the branch draft; changing repository resets only the base to the new repo’s default.
- **Kaneo:** Start work uses the mapped repo and suggests a branch from the task ID and title. Create links the task to the mock worktree and opens a fresh chat with an editable, unsent draft. The task status does not change. Returning to the task offers Open worktree, preserving the draft; Copy suggested branch remains available.
- **Review:** Use the shared toolbar to start on Home, a Kaneo task, or an already linked task. Selection changes reload the iframe and reset local interactions.
- **Limits:** Fake repositories, task data, branch collisions, and worktrees. No API, Git changes, session execution, or persistence. Only the touched paths are interactive; surrounding session chrome is illustrative.
